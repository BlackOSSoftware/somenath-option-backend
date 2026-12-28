import { analyzeConstituents } from "../analytics/constituents.js";
import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { isMarketOpen } from "../lib/market-time.js";
import { getAccessToken, getFullQuotes, getStatus, NIFTY_INDEX_KEY, resolveEquityKeys, upstoxTokenExpired, } from "../upstox/client.js";
import { demoQuotes } from "./demo.js";
import { NIFTY50, WEIGHTS_AS_OF } from "./nifty50.js";
/** One upstream fetch serves every user; open-market data refreshes faster. */
const CACHE_MS_OPEN = 15_000;
const CACHE_MS_CLOSED = 120_000;
let cached;
let inFlight;
function toRaw(quote) {
    const ltp = quote.last_price;
    const prevClose = typeof quote.net_change === "number" ? ltp - quote.net_change : (quote.ohlc?.close ?? ltp);
    return { ltp, prevClose, volume: quote.volume ?? 0 };
}
async function loadLive(token) {
    const keys = await resolveEquityKeys(NIFTY50.map((c) => c.symbol));
    const quotes = await getFullQuotes([NIFTY_INDEX_KEY, ...keys.values()], token);
    const index = quotes.get(NIFTY_INDEX_KEY);
    if (!index)
        throw new HttpError(502, "Upstox did not return the NIFTY 50 quote", "UPSTOX_ERROR");
    const stocks = new Map();
    for (const [symbol, key] of keys) {
        const quote = quotes.get(key);
        if (quote)
            stocks.set(symbol, toRaw(quote));
    }
    return { index: toRaw(index), stocks };
}
async function load() {
    const token = await getAccessToken();
    let source;
    let quotes;
    if (token) {
        source = "live";
        quotes = await loadLive(token);
    }
    else if (config.MARKET_DEMO_DATA) {
        source = "demo";
        quotes = demoQuotes();
    }
    else {
        const status = await getStatus();
        throw status.expired
            ? upstoxTokenExpired()
            : new HttpError(503, "Upstox is not connected yet", "UPSTOX_NOT_CONNECTED");
    }
    const marketOpen = isMarketOpen();
    const data = {
        source,
        asOf: new Date().toISOString(),
        marketOpen,
        weightsAsOf: WEIGHTS_AS_OF,
        ...analyzeConstituents(quotes.index, NIFTY50, quotes.stocks),
    };
    cached = { data, expiresAt: Date.now() + (marketOpen ? CACHE_MS_OPEN : CACHE_MS_CLOSED) };
    return data;
}
export function getConstituentsSnapshot() {
    if (cached && cached.expiresAt > Date.now())
        return Promise.resolve(cached.data);
    inFlight ??= load().finally(() => {
        inFlight = undefined;
    });
    return inFlight;
}
/** Drop cached data, e.g. after the Upstox connection changes. */
export function clearConstituentsCache() {
    cached = undefined;
}
//# sourceMappingURL=constituents-service.js.map