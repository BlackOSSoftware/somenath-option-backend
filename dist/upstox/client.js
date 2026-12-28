import { gunzipSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { config } from "../config.js";
import { db } from "../db/client.js";
import { brokerTokens } from "../db/schema.js";
import { decrypt, encrypt } from "../lib/crypto.js";
import { HttpError } from "../lib/errors.js";
import { istDateKey, nextUpstoxExpiry } from "../lib/market-time.js";
const API_BASE = "https://api.upstox.com";
const INSTRUMENTS_URL = "https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz";
const MAX_KEYS_PER_QUOTE = 500;
export const NIFTY_INDEX_KEY = "NSE_INDEX|Nifty 50";
const upstoxUnavailable = () => new HttpError(502, "Could not reach Upstox, please retry", "UPSTOX_UNAVAILABLE");
export const upstoxTokenExpired = () => new HttpError(503, "Upstox session expired. Reconnect Upstox from Settings.", "UPSTOX_TOKEN_EXPIRED");
export const isOAuthConfigured = () => Boolean(config.UPSTOX_API_KEY && config.UPSTOX_API_SECRET && config.UPSTOX_REDIRECT_URI);
const getStoredToken = () => db.query.brokerTokens.findFirst({ where: eq(brokerTokens.provider, "upstox") });
export async function getStatus() {
    const base = { oauthConfigured: isOAuthConfigured(), demoData: config.MARKET_DEMO_DATA };
    if (config.UPSTOX_ANALYTICS_TOKEN) {
        return { ...base, connected: true, source: "analytics_token", accountName: null, expiresAt: null, expired: false };
    }
    const row = await getStoredToken();
    if (!row)
        return { ...base, connected: false, source: null, accountName: null, expiresAt: null, expired: false };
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
/** Analytics token (read-only, long-lived) wins over the daily OAuth token. */
export async function getAccessToken() {
    if (config.UPSTOX_ANALYTICS_TOKEN)
        return config.UPSTOX_ANALYTICS_TOKEN;
    const row = await getStoredToken();
    if (!row || row.expiresAt.getTime() <= Date.now())
        return null;
    return decrypt(row.accessTokenEnc);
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
    if (res.status === 401)
        throw upstoxTokenExpired();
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
        const data = await upstoxRequest(`/v2/market-quote/quotes?${query}`, { token });
        // Response keys use `NSE_EQ:SYMBOL`; `instrument_token` carries the key we asked for.
        for (const quote of Object.values(data))
            quotes.set(quote.instrument_token, quote);
    }
    return quotes;
}
let equityKeys;
let equityKeysInFlight;
async function downloadEquityKeys() {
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
    for (const row of rows) {
        if (row.segment !== "NSE_EQ" || !row.trading_symbol || !row.instrument_key)
            continue;
        if (row.instrument_type === "EQ" || !keys.has(row.trading_symbol))
            keys.set(row.trading_symbol, row.instrument_key);
    }
    return keys;
}
/** NSE trading symbol → Upstox instrument key, from the instrument master (refreshed daily). */
export async function resolveEquityKeys(symbols) {
    const day = istDateKey();
    if (equityKeys?.day !== day) {
        equityKeysInFlight ??= downloadEquityKeys().finally(() => {
            equityKeysInFlight = undefined;
        });
        equityKeys = { day, keys: await equityKeysInFlight };
    }
    const resolved = new Map();
    for (const symbol of symbols) {
        const key = equityKeys.keys.get(symbol);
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