import { gunzipSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { config } from "../config.js";
import { db } from "../db/client.js";
import { brokerTokens } from "../db/schema.js";
import { decrypt, encrypt } from "../lib/crypto.js";
import { HttpError } from "../lib/errors.js";
import { hasTradingHours, istDateKey, nextUpstoxExpiry, setTradingHours, type TradingHours } from "../lib/market-time.js";

const API_BASE = "https://api.upstox.com";
const INSTRUMENTS_URL = "https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz";
const MAX_KEYS_PER_QUOTE = 500;

export const NIFTY_INDEX_KEY = "NSE_INDEX|Nifty 50";

export type UpstoxQuote = {
  instrument_token: string;
  last_price: number;
  net_change?: number | null;
  volume?: number | null;
  oi?: number | null;
  last_trade_time?: string | null;
  ohlc?: { open: number; high: number; low: number; close: number } | null;
};

export type TokenSource = "analytics_token" | "oauth";

export type UpstoxStatus = {
  connected: boolean;
  source: TokenSource | null;
  accountName: string | null;
  expiresAt: string | null;
  expired: boolean;
  oauthConfigured: boolean;
  demoData: boolean;
  /** False while a long-lived token from .env is in use. */
  canReconnect: boolean;
};

const upstoxUnavailable = () => new HttpError(502, "Could not reach Upstox, please retry", "UPSTOX_UNAVAILABLE");
export const upstoxTokenExpired = () =>
  new HttpError(503, "Upstox session expired. Reconnect Upstox from Settings.", "UPSTOX_TOKEN_EXPIRED");

export const isOAuthConfigured = () =>
  Boolean(config.UPSTOX_API_KEY && config.UPSTOX_API_SECRET && config.UPSTOX_REDIRECT_URI);

const getStoredToken = () => db.query.brokerTokens.findFirst({ where: eq(brokerTokens.provider, "upstox") });

/** Expiry claimed by a JWT, read without verification; Upstox still validates the token itself. */
function jwtExpiry(token: string): Date | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { exp?: unknown };
    return typeof payload.exp === "number" ? new Date(payload.exp * 1000) : null;
  } catch {
    return null;
  }
}

const envToken = config.UPSTOX_ANALYTICS_TOKEN;
const envTokenExpiry = envToken ? jwtExpiry(envToken) : null;
/** Tokens Upstox answered 401 to, so a revoked token is not retried forever. */
const rejectedTokens = new Set<string>();

const envTokenUsable = () =>
  Boolean(envToken) && !rejectedTokens.has(envToken!) && (!envTokenExpiry || envTokenExpiry.getTime() > Date.now());

/** A daily access token pasted into .env; long-lived analytics tokens run for about a year. */
const envTokenEndsSoon = () => envTokenExpiry !== null && envTokenExpiry.getTime() - Date.now() < 2 * 86_400_000;

const preferStored = (row: { expiresAt: Date } | undefined) =>
  Boolean(row && envTokenExpiry && envTokenEndsSoon() && row.expiresAt.getTime() > Math.max(Date.now(), envTokenExpiry.getTime()));

export async function getStatus(): Promise<UpstoxStatus> {
  const base = { oauthConfigured: isOAuthConfigured(), demoData: config.MARKET_DEMO_DATA, canReconnect: true };
  const envStatus: UpstoxStatus = {
    ...base,
    connected: envTokenUsable(),
    source: "analytics_token",
    accountName: null,
    expiresAt: envTokenExpiry?.toISOString() ?? null,
    expired: !envTokenUsable(),
  };
  if (envStatus.connected && !envTokenEndsSoon()) return { ...envStatus, canReconnect: false };
  const row = await getStoredToken();
  if (envStatus.connected && !preferStored(row)) return envStatus;
  if (!row) {
    return envToken ? envStatus : { ...base, connected: false, source: null, accountName: null, expiresAt: null, expired: false };
  }
  const expired = row.expiresAt.getTime() <= Date.now();
  return {
    ...base,
    connected: !expired,
    source: "oauth",
    accountName: row.accountName,
    expiresAt: row.expiresAt.toISOString(),
    expired,
  };
}

/** The token from .env wins while it is valid; after that the daily OAuth token is used. */
export async function getAccessToken(): Promise<string | null> {
  if (envToken && envTokenUsable()) {
    if (!envTokenEndsSoon()) return envToken;
    const stored = await getStoredToken();
    return stored && preferStored(stored) ? decrypt(stored.accessTokenEnc) : envToken;
  }
  const row = await getStoredToken();
  if (!row || row.expiresAt.getTime() <= Date.now()) return null;
  return decrypt(row.accessTokenEnc);
}

export async function requireAccessToken(): Promise<string> {
  const token = await getAccessToken();
  if (token) return token;
  const status = await getStatus();
  throw status.expired ? upstoxTokenExpired() : new HttpError(503, "Upstox is not connected yet", "UPSTOX_NOT_CONNECTED");
}

type UpstoxEnvelope<T> = { status?: string; data?: T; errors?: { message?: string; errorCode?: string }[] };

async function upstoxRequest<T>(path: string, init: RequestInit & { token?: string }): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.token) headers.set("Authorization", `Bearer ${init.token}`);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw upstoxUnavailable();
  }
  const body = (await res.json().catch(() => null)) as UpstoxEnvelope<T> | null;
  if (res.status === 401) {
    if (init.token && init.token === envToken) rejectedTokens.add(init.token);
    throw upstoxTokenExpired();
  }
  if (res.status === 429) {
    const wait = Number(res.headers.get("retry-after")) * 1000 || COOLDOWN_MS;
    cooldowns.set(laneOf(path), Date.now() + Math.min(Math.max(wait, 10_000), 30 * 60_000));
    throw rateLimited();
  }
  if (!res.ok || body?.status !== "success" || body.data === undefined) {
    const reason = body?.errors?.[0]?.message ?? `HTTP ${res.status}`;
    throw new HttpError(502, `Upstox request failed: ${reason}`, "UPSTOX_ERROR");
  }
  return body.data;
}

/** Full market quotes keyed by instrument key (e.g. `NSE_EQ|INE002A01018`). */
export async function getFullQuotes(instrumentKeys: string[], token: string): Promise<Map<string, UpstoxQuote>> {
  const quotes = new Map<string, UpstoxQuote>();
  for (let i = 0; i < instrumentKeys.length; i += MAX_KEYS_PER_QUOTE) {
    const batch = instrumentKeys.slice(i, i + MAX_KEYS_PER_QUOTE);
    const query = new URLSearchParams({ instrument_key: batch.join(",") });
    const data = await upstoxGet<Record<string, UpstoxQuote>>(`/v2/market-quote/quotes?${query}`, token);
    // Response keys use `NSE_EQ:SYMBOL`; `instrument_token` carries the key we asked for.
    for (const quote of Object.values(data)) quotes.set(quote.instrument_token, quote);
  }
  return quotes;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Upstox documents 50 requests/s, but its CDN blocks bursts on the candle endpoints for about
 * ten minutes, so those are paced far more slowly and get their own cooldown.
 */
const COOLDOWN_MS = 60_000;
const GAP_MS = { candles: 400, other: 50 };
type Lane = keyof typeof GAP_MS;
const laneOf = (path: string): Lane => (path.includes("/historical-candle/") ? "candles" : "other");
const nextSlot: Record<Lane, number> = { candles: 0, other: 0 };
const cooldowns = new Map<Lane, number>();

const rateLimited = () => new HttpError(503, "Upstox rate limit reached, retrying shortly", "UPSTOX_RATE_LIMITED");
const coolingDown = (lane: Lane) => Date.now() < (cooldowns.get(lane) ?? 0);

/** Paced GET. A 429 pauses that lane for as long as Upstox asks; network blips are retried. */
async function upstoxGet<T>(path: string, token?: string): Promise<T> {
  const lane = laneOf(path);
  for (let attempt = 0; ; attempt++) {
    if (coolingDown(lane)) throw rateLimited();
    const slot = Math.max(Date.now(), nextSlot[lane]);
    nextSlot[lane] = slot + GAP_MS[lane];
    if (slot > Date.now()) await sleep(slot - Date.now());
    if (coolingDown(lane)) throw rateLimited();
    try {
      return await upstoxRequest<T>(path, { token });
    } catch (err) {
      const code = err instanceof HttpError ? err.code : "";
      if (code !== "UPSTOX_UNAVAILABLE" || attempt >= 2) throw err;
      await sleep(1000 * 2 ** attempt);
    }
  }
}

/** `time` is the candle's start in epoch ms. */
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number; oi: number };
type RawCandle = [string, number, number, number, number, number, number];

const toCandles = (data: { candles?: RawCandle[] }): Candle[] =>
  (data.candles ?? [])
    .map(([ts, open, high, low, close, volume, oi]) => ({ time: Date.parse(ts), open, high, low, close, volume: volume ?? 0, oi: oi ?? 0 }))
    .sort((a, b) => a.time - b.time);

/** Today's 5-minute candles, oldest first. */
export async function getIntradayCandles(key: string, token: string): Promise<Candle[]> {
  return toCandles(await upstoxGet(`/v3/historical-candle/intraday/${encodeURIComponent(key)}/minutes/5`, token));
}

/** Candles for completed days in [from, to], oldest first. */
export async function getHistoricalCandles(
  key: string,
  interval: "minutes/5" | "days/1",
  from: string,
  to: string,
  token: string,
): Promise<Candle[]> {
  return toCandles(await upstoxGet(`/v3/historical-candle/${encodeURIComponent(key)}/${interval}/${to}/${from}`, token));
}

export type UpstoxOption = {
  instrument_key: string;
  market_data?: { ltp?: number | null; volume?: number | null; oi?: number | null; close_price?: number | null; prev_oi?: number | null } | null;
  option_greeks?: { delta?: number | null; gamma?: number | null; iv?: number | null } | null;
};

export type UpstoxChainRow = {
  expiry: string;
  strike_price: number;
  underlying_spot_price: number;
  call_options?: UpstoxOption | null;
  put_options?: UpstoxOption | null;
};

export async function getOptionExpiries(token: string): Promise<string[]> {
  const query = new URLSearchParams({ instrument_key: NIFTY_INDEX_KEY });
  const rows = await upstoxGet<{ expiry: string }[]>(`/v2/option/contract?${query}`, token);
  return [...new Set(rows.map((row) => row.expiry))].sort();
}

export function getOptionChain(expiry: string, token: string): Promise<UpstoxChainRow[]> {
  const query = new URLSearchParams({ instrument_key: NIFTY_INDEX_KEY, expiry_date: expiry });
  return upstoxGet<UpstoxChainRow[]>(`/v2/option/chain?${query}`, token);
}

/** Loads exchange hours (and holidays) for a date once, so `isMarketOpen` reflects the real calendar. */
export async function loadTradingHours(date: string): Promise<void> {
  if (hasTradingHours(date)) return;
  const rows = await upstoxGet<{ exchange: string; start_time: number; end_time: number }[]>(`/v2/market/timings/${date}`);
  const hours: Partial<Record<"NSE" | "NFO", TradingHours>> = {};
  for (const row of rows) {
    if (row.exchange === "NSE" || row.exchange === "NFO") hours[row.exchange] = { start: row.start_time, end: row.end_time };
  }
  setTradingHours(date, hours);
}

type InstrumentRow = {
  segment?: string;
  instrument_type?: string;
  trading_symbol?: string;
  instrument_key?: string;
  underlying_key?: string;
  expiry?: number;
};

export type FuturesContract = { key: string; expiry: string };
type Instruments = { keys: Map<string, string>; futures: FuturesContract[] };

let instruments: ({ day: string } & Instruments) | undefined;
let instrumentsInFlight: Promise<Instruments> | undefined;

async function downloadInstruments(): Promise<Instruments> {
  let buffer: Buffer;
  try {
    const res = await fetch(INSTRUMENTS_URL, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    buffer = Buffer.from(await res.arrayBuffer());
  } catch {
    throw new HttpError(502, "Could not download the Upstox instrument list", "UPSTOX_INSTRUMENTS_FAILED");
  }
  const isGzip = buffer[0] === 0x1f && buffer[1] === 0x8b;
  const rows = JSON.parse((isGzip ? gunzipSync(buffer) : buffer).toString("utf8")) as InstrumentRow[];

  const keys = new Map<string, string>();
  const futures: FuturesContract[] = [];
  for (const row of rows) {
    if (row.segment === "NSE_FO" && row.instrument_type === "FUT" && row.underlying_key === NIFTY_INDEX_KEY) {
      if (row.instrument_key && row.expiry) futures.push({ key: row.instrument_key, expiry: istDateKey(new Date(row.expiry)) });
      continue;
    }
    if (row.segment !== "NSE_EQ" || !row.trading_symbol || !row.instrument_key) continue;
    if (row.instrument_type === "EQ" || !keys.has(row.trading_symbol)) keys.set(row.trading_symbol, row.instrument_key);
  }
  futures.sort((a, b) => a.expiry.localeCompare(b.expiry));
  return { keys, futures };
}

async function getInstruments(): Promise<Instruments> {
  const day = istDateKey();
  if (instruments?.day !== day) {
    instrumentsInFlight ??= downloadInstruments().finally(() => {
      instrumentsInFlight = undefined;
    });
    instruments = { day, ...(await instrumentsInFlight) };
  }
  return instruments;
}

/** Listed NIFTY futures, nearest expiry first. */
export const getNiftyFutures = async () => (await getInstruments()).futures;

/** NSE trading symbol → Upstox instrument key, from the instrument master (refreshed daily). */
export async function resolveEquityKeys(symbols: string[]): Promise<Map<string, string>> {
  const { keys } = await getInstruments();
  const resolved = new Map<string, string>();
  for (const symbol of symbols) {
    const key = keys.get(symbol);
    if (key) resolved.set(symbol, key);
  }
  return resolved;
}

export function authorizationUrl(state: string): string {
  if (!config.UPSTOX_API_KEY || !config.UPSTOX_REDIRECT_URI) throw new Error("Upstox OAuth is not configured");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.UPSTOX_API_KEY,
    redirect_uri: config.UPSTOX_REDIRECT_URI,
    state,
  });
  return `${API_BASE}/v2/login/authorization/dialog?${params}`;
}

type TokenResponse = { access_token?: string; user_id?: string; user_name?: string };

export async function connectWithCode(code: string, connectedBy: string): Promise<void> {
  if (!config.UPSTOX_API_KEY || !config.UPSTOX_API_SECRET || !config.UPSTOX_REDIRECT_URI) {
    throw new Error("Upstox OAuth is not configured");
  }
  const body = new URLSearchParams({
    code,
    client_id: config.UPSTOX_API_KEY,
    client_secret: config.UPSTOX_API_SECRET,
    redirect_uri: config.UPSTOX_REDIRECT_URI,
    grant_type: "authorization_code",
  });

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/v2/login/authorization/token`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw upstoxUnavailable();
  }
  const data = (await res.json().catch(() => null)) as TokenResponse | null;
  if (!res.ok || !data?.access_token) throw new HttpError(502, "Upstox did not issue an access token", "UPSTOX_ERROR");

  const values = {
    accessTokenEnc: encrypt(data.access_token),
    accountId: data.user_id ?? null,
    accountName: data.user_name ?? null,
    expiresAt: nextUpstoxExpiry(),
    connectedBy,
  };
  await db
    .insert(brokerTokens)
    .values({ provider: "upstox", ...values })
    .onConflictDoUpdate({ target: brokerTokens.provider, set: values });
}

export async function disconnect(): Promise<void> {
  await db.delete(brokerTokens).where(eq(brokerTokens.provider, "upstox"));
}
