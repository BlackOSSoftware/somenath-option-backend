import { gunzipSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { config } from "../config.js";
import { db } from "../db/client.js";
import { brokerTokens } from "../db/schema.js";
import { decrypt, encrypt } from "../lib/crypto.js";
import { HttpError } from "../lib/errors.js";
import { hasTradingHours, istDateKey, nextUpstoxExpiry, setTradingHours } from "../lib/market-time.js";
const API_BASE = "https://api.upstox.com";
const INSTRUMENTS_URL = "https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz";
const MAX_KEYS_PER_QUOTE = 500;
export const NIFTY_INDEX_KEY = "NSE_INDEX|Nifty 50";
const upstoxUnavailable = () => new HttpError(502, "Could not reach Upstox, please retry", "UPSTOX_UNAVAILABLE");
export const upstoxTokenExpired = () => new HttpError(503, "Upstox session expired. Reconnect Upstox from Settings.", "UPSTOX_TOKEN_EXPIRED");
export const isOAuthConfigured = () => Boolean(config.UPSTOX_API_KEY && config.UPSTOX_API_SECRET && config.UPSTOX_REDIRECT_URI);
const getStoredToken = () => db.query.brokerTokens.findFirst({ where: eq(brokerTokens.provider, "upstox") });
/** Expiry claimed by a JWT, read without verification; Upstox still validates the token itself. */
function jwtExpiry(token) {
    try {
        const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
        return typeof payload.exp === "number" ? new Date(payload.exp * 1000) : null;
    }
    catch {
        return null;
    }
}
const envToken = config.UPSTOX_ANALYTICS_TOKEN;
const envTokenExpiry = envToken ? jwtExpiry(envToken) : null;
/** Tokens Upstox answered 401 to, so a revoked token is not retried forever. */
const rejectedTokens = new Set();
const envTokenUsable = () => Boolean(envToken) && !rejectedTokens.has(envToken) && (!envTokenExpiry || envTokenExpiry.getTime() > Date.now());
/** A daily access token pasted into .env; long-lived analytics tokens run for about a year. */
const envTokenEndsSoon = () => envTokenExpiry !== null && envTokenExpiry.getTime() - Date.now() < 2 * 86_400_000;
const preferStored = (row) => Boolean(row && envTokenExpiry && envTokenEndsSoon() && row.expiresAt.getTime() > Math.max(Date.now(), envTokenExpiry.getTime()));
export async function getStatus() {
    const base = { oauthConfigured: isOAuthConfigured(), demoData: config.MARKET_DEMO_DATA, canReconnect: true };
    const envStatus = {
        ...base,
        connected: envTokenUsable(),
        source: "analytics_token",
        accountName: null,
        expiresAt: envTokenExpiry?.toISOString() ?? null,
        expired: !envTokenUsable(),
    };
    if (envStatus.connected && !envTokenEndsSoon())
        return { ...envStatus, canReconnect: false };
    const row = await getStoredToken();
    if (envStatus.connected && !preferStored(row))
        return envStatus;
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
export async function getAccessToken() {
    if (envToken && envTokenUsable()) {
        if (!envTokenEndsSoon())
            return envToken;
        const stored = await getStoredToken();
        return stored && preferStored(stored) ? decrypt(stored.accessTokenEnc) : envToken;
    }
    const row = await getStoredToken();
    if (!row || row.expiresAt.getTime() <= Date.now())
        return null;
    return decrypt(row.accessTokenEnc);
}
export async function requireAccessToken() {
    const token = await getAccessToken();
    if (token)
        return token;
    const status = await getStatus();
    throw status.expired ? upstoxTokenExpired() : new HttpError(503, "Upstox is not connected yet", "UPSTOX_NOT_CONNECTED");
}
async function upstoxRequest(path, init) {
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    if (init.token)
        headers.set("Authorization", `Bearer ${init.token}`);
    let res;
    try {
        res = await fetch(`${API_BASE}${path}`, { ...init, headers, signal: AbortSignal.timeout(10_000) });
    }
    catch {
        throw upstoxUnavailable();
    }
    const body = (await res.json().catch(() => null));
    if (res.status === 401) {
        if (init.token && init.token === envToken)
            rejectedTokens.add(init.token);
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
export async function getFullQuotes(instrumentKeys, token) {
    const quotes = new Map();
    for (let i = 0; i < instrumentKeys.length; i += MAX_KEYS_PER_QUOTE) {
        const batch = instrumentKeys.slice(i, i + MAX_KEYS_PER_QUOTE);
        const query = new URLSearchParams({ instrument_key: batch.join(",") });
        const data = await upstoxGet(`/v2/market-quote/quotes?${query}`, token);
        // Response keys use `NSE_EQ:SYMBOL`; `instrument_token` carries the key we asked for.
        for (const quote of Object.values(data))
            quotes.set(quote.instrument_token, quote);
    }
    return quotes;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/**
 * Upstox documents 50 requests/s, but its CDN blocks bursts on the candle endpoints for about
 * ten minutes, so those are paced far more slowly and get their own cooldown.
 */
const COOLDOWN_MS = 60_000;
const GAP_MS = { candles: 400, other: 50 };
const laneOf = (path) => (path.includes("/historical-candle/") ? "candles" : "other");
const nextSlot = { candles: 0, other: 0 };
const cooldowns = new Map();
const rateLimited = () => new HttpError(503, "Upstox rate limit reached, retrying shortly", "UPSTOX_RATE_LIMITED");
const coolingDown = (lane) => Date.now() < (cooldowns.get(lane) ?? 0);
/** Paced GET. A 429 pauses that lane for as long as Upstox asks; network blips are retried. */
async function upstoxGet(path, token) {
    const lane = laneOf(path);
    for (let attempt = 0;; attempt++) {
        if (coolingDown(lane))
            throw rateLimited();
        const slot = Math.max(Date.now(), nextSlot[lane]);
        nextSlot[lane] = slot + GAP_MS[lane];
        if (slot > Date.now())
            await sleep(slot - Date.now());
        if (coolingDown(lane))
            throw rateLimited();
        try {
            return await upstoxRequest(path, { token });
        }
        catch (err) {
            const code = err instanceof HttpError ? err.code : "";
            if (code !== "UPSTOX_UNAVAILABLE" || attempt >= 2)
                throw err;
            await sleep(1000 * 2 ** attempt);
        }
    }
}
const toCandles = (data) => (data.candles ?? [])
    .map(([ts, open, high, low, close, volume, oi]) => ({ time: Date.parse(ts), open, high, low, close, volume: volume ?? 0, oi: oi ?? 0 }))
    .sort((a, b) => a.time - b.time);
/** Today's 5-minute candles, oldest first. */
export async function getIntradayCandles(key, token) {
    return toCandles(await upstoxGet(`/v3/historical-candle/intraday/${encodeURIComponent(key)}/minutes/5`, token));
}
/** Candles for completed days in [from, to], oldest first. */
export async function getHistoricalCandles(key, interval, from, to, token) {
    return toCandles(await upstoxGet(`/v3/historical-candle/${encodeURIComponent(key)}/${interval}/${to}/${from}`, token));
}
export async function getOptionExpiries(token) {
    const query = new URLSearchParams({ instrument_key: NIFTY_INDEX_KEY });
    const rows = await upstoxGet(`/v2/option/contract?${query}`, token);
    return [...new Set(rows.map((row) => row.expiry))].sort();
}
export function getOptionChain(expiry, token) {
    const query = new URLSearchParams({ instrument_key: NIFTY_INDEX_KEY, expiry_date: expiry });
    return upstoxGet(`/v2/option/chain?${query}`, token);
}
/** Loads exchange hours (and holidays) for a date once, so `isMarketOpen` reflects the real calendar. */
export async function loadTradingHours(date) {
    if (hasTradingHours(date))
        return;
    const rows = await upstoxGet(`/v2/market/timings/${date}`);
    const hours = {};
    for (const row of rows) {
        if (row.exchange === "NSE" || row.exchange === "NFO")
            hours[row.exchange] = { start: row.start_time, end: row.end_time };
    }
    setTradingHours(date, hours);
}
let instruments;
let instrumentsInFlight;
async function downloadInstruments() {
    let buffer;
    try {
        const res = await fetch(INSTRUMENTS_URL, { signal: AbortSignal.timeout(60_000) });
        if (!res.ok)
            throw new Error(`HTTP ${res.status}`);
        buffer = Buffer.from(await res.arrayBuffer());
    }
    catch {
        throw new HttpError(502, "Could not download the Upstox instrument list", "UPSTOX_INSTRUMENTS_FAILED");
    }
    const isGzip = buffer[0] === 0x1f && buffer[1] === 0x8b;
    const rows = JSON.parse((isGzip ? gunzipSync(buffer) : buffer).toString("utf8"));
    const keys = new Map();
    const futures = [];
    for (const row of rows) {
        if (row.segment === "NSE_FO" && row.instrument_type === "FUT" && row.underlying_key === NIFTY_INDEX_KEY) {
            if (row.instrument_key && row.expiry)
                futures.push({ key: row.instrument_key, expiry: istDateKey(new Date(row.expiry)) });
            continue;
        }
        if (row.segment !== "NSE_EQ" || !row.trading_symbol || !row.instrument_key)
            continue;
        if (row.instrument_type === "EQ" || !keys.has(row.trading_symbol))
            keys.set(row.trading_symbol, row.instrument_key);
    }
    futures.sort((a, b) => a.expiry.localeCompare(b.expiry));
    return { keys, futures };
}
async function getInstruments() {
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
export async function resolveEquityKeys(symbols) {
    const { keys } = await getInstruments();
    const resolved = new Map();
    for (const symbol of symbols) {
        const key = keys.get(symbol);
        if (key)
            resolved.set(symbol, key);
    }
    return resolved;
}
export function authorizationUrl(state) {
    if (!config.UPSTOX_API_KEY || !config.UPSTOX_REDIRECT_URI)
        throw new Error("Upstox OAuth is not configured");
    const params = new URLSearchParams({
        response_type: "code",
        client_id: config.UPSTOX_API_KEY,
        redirect_uri: config.UPSTOX_REDIRECT_URI,
        state,
    });
    return `${API_BASE}/v2/login/authorization/dialog?${params}`;
}
export async function connectWithCode(code, connectedBy) {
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
    let res;
    try {
        res = await fetch(`${API_BASE}/v2/login/authorization/token`, {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
            body,
            signal: AbortSignal.timeout(10_000),
        });
    }
    catch {
        throw upstoxUnavailable();
    }
    const data = (await res.json().catch(() => null));
    if (!res.ok || !data?.access_token)
        throw new HttpError(502, "Upstox did not issue an access token", "UPSTOX_ERROR");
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
export async function disconnect() {
    await db.delete(brokerTokens).where(eq(brokerTokens.provider, "upstox"));
}
//# sourceMappingURL=client.js.map