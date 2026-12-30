import { impliedVol, modelGreeks } from "../analytics/black-scholes.js";
import { nearestStrike, round } from "../analytics/helpers.js";
import { HttpError } from "../lib/errors.js";
import { addDays, daysBetween, istDateKey, istMidnight, tradingHours } from "../lib/market-time.js";
import { getFullQuotes, getHistoricalCandles, getIntradayCandles, getNiftyFutures, getOptionChain, getOptionExpiries, loadTradingHours, NIFTY_INDEX_KEY, } from "../upstox/client.js";
import { loadGlobalFeed } from "./global-feed.js";
import { saveStoredSession, loadStoredSession } from "./session-store.js";
import { GLOBAL_SYMBOLS, } from "./session.js";
const STEP_MS = 5 * 60_000;
const YEAR_MS = 365 * 86_400_000;
const STRIKE_STEP = 50;
/** Strikes tracked beyond the day's low and high. */
const STRIKES_EACH_SIDE = 10;
/** Fetch more strikes once spot gets this close to the edge of the tracked band. */
const MIN_EDGE_STRIKES = 6;
/** Extra strikes outside that band, so the true highest-OI walls are included. */
const EXTRA_WALLS_PER_SIDE = 3;
const FUTURES_ROLL_DAYS = 2;
const CONCURRENCY = 5;
const GLOBAL_REFRESH_MS = 2 * 60_000;
/** After a longer gap in polling, refill from candles instead of leaving holes. */
const MAX_POLL_GAP_MS = 2 * 60_000;
const DEFAULT_RATE = 0.1;
const DEFAULT_IV = 0.13;
const STORE_VERSION = 1;
const SIDES = ["ce", "pe"];
let state;
let restored = false;
const checkedDays = new Set();
const missing = (what) => new HttpError(502, `Upstox did not return ${what}`, "UPSTOX_ERROR");
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const optionOf = (row, side) => (side === "ce" ? row.call_options : row.put_options);
const prevCloseOf = (q) => (typeof q.net_change === "number" ? q.last_price - q.net_change : q.last_price);
const dayOf = (c) => istDateKey(new Date(c.time));
async function mapLimit(items, fn) {
    const out = new Array(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            try {
                out[i] = await fn(items[i]);
            }
            catch (err) {
                next = items.length;
                throw err;
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
    return out;
}
/** Candles fetched for a build that later failed, so the retry does not spend the quota again. */
const candleCache = new Map();
async function cachedCandles(id, fetchCandles) {
    const hit = candleCache.get(id);
    if (hit && Date.now() - hit.at < 4 * 60_000)
        return hit.candles;
    const candles = await fetchCandles();
    candleCache.set(id, { at: Date.now(), candles });
    return candles;
}
const isToday = (day) => day.date === istDateKey(new Date(day.now));
const inHours = (day, candles) => candles.filter((c) => c.time >= day.hours.start && c.time < day.hours.end);
async function dayCandles(day, key, withPrevDay = false) {
    if (isToday(day))
        return cachedCandles(`${day.date}:${key}`, () => getIntradayCandles(key, day.token));
    const from = withPrevDay ? day.prevDate : day.date;
    return cachedCandles(`${from}:${day.date}:${key}`, () => getHistoricalCandles(key, "minutes/5", from, day.date, day.token));
}
const isLimited = (err) => err instanceof HttpError && err.code === "UPSTOX_RATE_LIMITED";
/** The session to show: today's once it has opened, otherwise the most recent trading day. */
async function resolveDay(now, token) {
    const today = istDateKey(new Date(now));
    const todayHours = tradingHours(today, "NFO");
    // Today's previous close comes from the live quote, which saves a candle request.
    if (todayHours && now >= todayHours.start) {
        return { day: { date: today, prevDate: addDays(today, -1), hours: todayHours, now, token }, prevSpot: null };
    }
    const daily = await getHistoricalCandles(NIFTY_INDEX_KEY, "days/1", addDays(today, -20), today, token);
    const date = daily.map(dayOf).filter((d) => d < today).at(-1);
    if (!date)
        throw missing("recent NIFTY history");
    await loadTradingHours(date).catch(() => { });
    const hours = tradingHours(date, "NFO");
    if (!hours)
        throw missing(`trading hours for ${date}`);
    const before = daily.filter((c) => dayOf(c) < date).at(-1);
    if (!before)
        throw missing("the previous NIFTY close");
    return { day: { date, prevDate: dayOf(before), hours, now, token }, prevSpot: before.close };
}
function pickFutures(contracts, date) {
    const listed = contracts.filter((c) => c.expiry >= date);
    const pick = listed.find((c) => daysBetween(date, c.expiry) > FUTURES_ROLL_DAYS) ?? listed.at(-1);
    if (!pick)
        throw missing("a NIFTY futures contract");
    return pick;
}
function pickStrikes(chain, low, high) {
    const from = nearestStrike(low, STRIKE_STEP) - STRIKES_EACH_SIDE * STRIKE_STEP;
    const to = nearestStrike(high, STRIKE_STEP) + STRIKES_EACH_SIDE * STRIKE_STEP;
    const chosen = new Set(chain.filter((r) => r.strike_price >= from && r.strike_price <= to));
    for (const side of SIDES) {
        const oi = (r) => Math.max(num(optionOf(r, side).market_data?.oi), num(optionOf(r, side).market_data?.prev_oi));
        [...chain].sort((a, b) => oi(b) - oi(a)).slice(0, EXTRA_WALLS_PER_SIDE).forEach((r) => chosen.add(r));
    }
    return [...chosen].sort((a, b) => a.strike_price - b.strike_price);
}
const usableChain = (rows) => rows
    .filter((r) => r.strike_price % STRIKE_STEP === 0 && r.call_options?.instrument_key && r.put_options?.instrument_key)
    .sort((a, b) => a.strike_price - b.strike_price);
const yearsTo = (expiryTime, time) => Math.max(expiryTime - time, 15 * 60_000) / YEAR_MS;
/**
 * Upstox keeps no Greek history, so every snapshot's Greeks come from Black–Scholes on real premiums.
 * The carry rate is fitted to Upstox's own near-ATM deltas so the two agree.
 */
function calibrateRate(chain, expiryTime, now) {
    const spot = chain[0]?.underlying_spot_price ?? 0;
    const t = yearsTo(expiryTime, now);
    const near = [...chain].sort((a, b) => Math.abs(a.strike_price - spot) - Math.abs(b.strike_price - spot)).slice(0, 6);
    const samples = near
        .flatMap((row) => SIDES.map((side) => {
        const g = optionOf(row, side).option_greeks;
        return { side, strike: row.strike_price, iv: num(g?.iv) / 100, delta: num(g?.delta) };
    }))
        .filter((s) => s.iv > 0 && s.delta !== 0);
    if (samples.length < 4)
        return DEFAULT_RATE;
    let best = DEFAULT_RATE;
    let bestError = Infinity;
    for (let rate = -0.05; rate <= 0.25; rate += 0.0025) {
        const error = samples.reduce((sum, s) => sum + (modelGreeks({ side: s.side, spot, strike: s.strike, t, rate }, s.iv).delta - s.delta) ** 2, 0);
        if (error < bestError)
            [best, bestError] = [rate, error];
    }
    return best;
}
function globalAt(feed, time, fallback = {}) {
    const values = { ...fallback };
    for (const symbol of GLOBAL_SYMBOLS) {
        const series = feed[symbol];
        if (series)
            values[symbol] = round(series.valueAt(time), 3);
    }
    return values;
}
async function refreshGlobal(s, now, token, log) {
    const feed = await loadGlobalFeed(s.date, s.hours.start, token, s.global, log);
    for (const symbol of GLOBAL_SYMBOLS) {
        const series = feed[symbol];
        const kept = s.globalMeta[symbol];
        if (!series)
            continue;
        // One instrument per session, so a fallback never splices two price scales together.
        if (kept && kept.provider !== series.provider) {
            delete feed[symbol];
            continue;
        }
        s.globalMeta[symbol] = kept ?? { name: series.name, provider: series.provider, prev: round(series.prev, 3) };
    }
    s.global = feed;
    s.globalAt = now;
    s.frames.forEach((frame, i) => {
        frame.global = globalAt(feed, frame.time, frame.global);
        const built = s.built[i];
        if (built)
            s.built[i] = { ...built, global: frame.global };
    });
}
const sortedStrikes = (s) => [...s.strikes.values()].sort((a, b) => a.strike - b.strike);
function toSnapshot(s, frame) {
    const t = yearsTo(s.expiryTime, frame.time);
    const inputs = (side, strike) => ({ side, spot: frame.spot, strike, t, rate: s.rate });
    const solve = (row, side) => impliedVol(inputs(side, row.strike), frame.legs.get(row[side].key)?.price ?? 0);
    const atmRow = s.strikes.get(nearestStrike(frame.spot, STRIKE_STEP));
    const atmIv = atmRow ? (solve(atmRow, "ce") ?? solve(atmRow, "pe")) : null;
    const chain = sortedStrikes(s).map((row) => {
        const solved = { ce: solve(row, "ce"), pe: solve(row, "pe") };
        const quote = (side) => {
            const { key } = row[side];
            const leg = frame.legs.get(key) ?? { price: 0, oi: 0, volume: 0 };
            // Deep ITM premiums often sit below intrinsic value; borrow the other side's volatility there.
            const iv = solved[side] ?? solved[side === "ce" ? "pe" : "ce"] ?? s.lastIv.get(key) ?? atmIv ?? DEFAULT_IV;
            s.lastIv.set(key, iv);
            const g = modelGreeks(inputs(side, row.strike), iv);
            return { ltp: round(leg.price), oi: leg.oi, volume: leg.volume, delta: round(g.delta, 4), gamma: round(g.gamma, 6), iv: round(iv * 100) };
        };
        return { strike: row.strike, ce: quote("ce"), pe: quote("pe") };
    });
    return { time: new Date(frame.time).toISOString(), spot: round(frame.spot), futures: { ...frame.futures }, chain, global: frame.global };
}
const rebuildSnapshots = (s) => {
    s.lastIv.clear();
    s.built = s.frames.map((frame) => toSnapshot(s, frame));
};
/** Walks one instrument's candles alongside the frame grid, carrying values over empty intervals. */
function legWalker(candles, open, prevOi, fallbackPrice) {
    const first = candles[0];
    let i = 0;
    const leg = { price: first && first.time === open ? first.open : fallbackPrice || first?.open || 0, oi: prevOi, volume: 0 };
    return (until) => {
        while (i < candles.length && candles[i].time < until) {
            const c = candles[i++];
            leg.price = c.close;
            if (c.oi > 0)
                leg.oi = c.oi;
            leg.volume += c.volume;
        }
        return { ...leg };
    };
}
/** `chainIsCurrent`: the chain's prev_oi and close_price describe the day before this session. */
async function loadContracts(day, rows, chainIsCurrent) {
    const options = rows.flatMap((row) => SIDES.map((side) => optionOf(row, side)));
    // Right after the open there is no history yet; live polling records the day from here.
    const nothingClosed = day.now < day.hours.start + STEP_MS;
    return mapLimit(options, async ({ instrument_key: key, market_data: md }) => {
        if (chainIsCurrent) {
            const candles = !nothingClosed && num(md?.volume) > 0 ? inHours(day, await dayCandles(day, key)) : [];
            return { contract: { key, prevOi: num(md?.prev_oi), prevClose: num(md?.close_price) }, candles };
        }
        // One request covering the previous day too supplies that day's closing OI and price.
        const all = await dayCandles(day, key, true);
        const before = all.filter((c) => c.time < day.hours.start).at(-1);
        return { contract: { key, prevOi: before?.oi ?? 0, prevClose: before?.close ?? 0 }, candles: inHours(day, all) };
    });
}
function addContracts(s, rows, loaded) {
    rows.forEach((row, i) => {
        const ce = loaded[2 * i].contract;
        const pe = loaded[2 * i + 1].contract;
        s.strikes.set(row.strike_price, { strike: row.strike_price, ce, pe });
        s.prev.oi[row.strike_price] = { ce: ce.prevOi, pe: pe.prevOi };
    });
    for (const { contract, candles } of loaded) {
        const walk = legWalker(candles, s.hours.start, contract.prevOi, contract.prevClose);
        for (const frame of s.frames)
            frame.legs.set(contract.key, walk(frame.time));
    }
}
const quotesFor = async (futuresKey, token) => {
    const quotes = await getFullQuotes([NIFTY_INDEX_KEY, futuresKey], token);
    const spot = quotes.get(NIFTY_INDEX_KEY);
    const fut = quotes.get(futuresKey);
    if (!spot || !fut)
        throw missing("NIFTY quotes");
    return { spot, fut };
};
async function build(now, token, log) {
    const { day, prevSpot } = await resolveDay(now, token);
    const { date, prevDate, hours } = day;
    const [expiries, futuresList] = await Promise.all([getOptionExpiries(token), getNiftyFutures()]);
    const expiry = expiries.find((e) => e >= date);
    if (!expiry)
        throw missing("a NIFTY option expiry");
    const futures = pickFutures(futuresList, date);
    const nothingClosed = now < hours.start + STEP_MS;
    const [rawChain, spotAll, futAll, futDaily, quotes] = await Promise.all([
        getOptionChain(expiry, token),
        nothingClosed ? [] : dayCandles(day, NIFTY_INDEX_KEY),
        nothingClosed ? [] : dayCandles(day, futures.key),
        getHistoricalCandles(futures.key, "days/1", addDays(date, -20), prevDate, token).catch((err) => {
            if (nothingClosed && isLimited(err))
                return [];
            throw err;
        }),
        quotesFor(futures.key, token),
    ]);
    const chain = usableChain(rawChain);
    if (chain.length < 10)
        throw missing("the NIFTY option chain");
    const spotCandles = inHours(day, spotAll);
    const futCandles = inHours(day, futAll);
    const isLive = now < hours.end;
    if (!isLive && (spotCandles.length === 0 || futCandles.length === 0))
        throw missing(`candles for ${date}`);
    const traded = Number(quotes.fut.last_trade_time);
    const chainIsCurrent = isToday(day) || (traded > 0 && istDateKey(new Date(traded)) === date);
    const prevFutPrice = futDaily.at(-1)?.close ?? prevCloseOf(quotes.fut);
    const prevFutOi = futDaily.at(-1)?.oi || futCandles[0]?.oi || num(quotes.fut.oi);
    const prices = spotCandles.filter((c) => c.time < now).flatMap((c) => [c.low, c.high]);
    if (isLive || prices.length === 0)
        prices.push(quotes.spot.last_price);
    const chosen = pickStrikes(chain, Math.min(...prices), Math.max(...prices));
    const loaded = await loadContracts(day, chosen, chainIsCurrent);
    const expiryTime = istMidnight(expiry) + (hours.end - istMidnight(date));
    const s = {
        date,
        prevDate,
        hours,
        expiry,
        expiryTime,
        futures,
        rate: calibrateRate(chain, expiryTime, now),
        prev: { spot: round(prevSpot ?? prevCloseOf(quotes.spot)), futuresPrice: round(prevFutPrice), futuresOi: prevFutOi, oi: {} },
        strikes: new Map(),
        frames: [],
        built: [],
        lastIv: new Map(),
        live: null,
        liveSnapshot: null,
        global: {},
        globalAt: 0,
        globalMeta: {},
    };
    const spotWalk = legWalker(spotCandles, hours.start, 0, quotes.spot.ohlc?.open || quotes.spot.last_price);
    const futWalk = legWalker(futCandles, hours.start, prevFutOi, quotes.fut.ohlc?.open || quotes.fut.last_price);
    const until = Math.min(now, hours.end);
    for (let time = hours.start; time <= until; time += STEP_MS) {
        s.frames.push({ time, spot: spotWalk(time).price, futures: futWalk(time), legs: new Map(), global: {} });
    }
    addContracts(s, chosen, loaded);
    await refreshGlobal(s, now, token, log);
    rebuildSnapshots(s);
    if (isLive)
        applyLive(s, now, chain, quotes.spot, quotes.fut);
    candleCache.clear();
    await persist(s, log);
    return s;
}
function liveFrame(s, time, chain, spot, fut) {
    const last = s.frames.at(-1);
    const byKey = new Map();
    for (const row of chain)
        for (const side of SIDES)
            byKey.set(optionOf(row, side).instrument_key, optionOf(row, side));
    const legs = new Map();
    for (const [key, before] of last.legs) {
        const md = byKey.get(key)?.market_data;
        legs.set(key, { price: num(md?.ltp) || before.price, oi: num(md?.oi) || before.oi, volume: Math.max(before.volume, num(md?.volume)) });
    }
    return {
        time,
        spot: spot.last_price || last.spot,
        futures: {
            price: fut.last_price || last.futures.price,
            oi: num(fut.oi) || last.futures.oi,
            volume: Math.max(last.futures.volume, num(fut.volume)),
        },
        legs,
        global: globalAt(s.global, time, last.global),
    };
}
/** Returns true when a 5-minute interval was closed. */
function applyLive(s, now, chain, spot, fut) {
    let closed = false;
    for (let boundary = s.frames.at(-1).time + STEP_MS; boundary <= Math.min(now, s.hours.end); boundary += STEP_MS) {
        const frame = liveFrame(s, boundary, chain, spot, fut);
        s.frames.push(frame);
        s.built.push(toSnapshot(s, frame));
        closed = true;
    }
    s.live = now < s.hours.end ? liveFrame(s, now, chain, spot, fut) : null;
    s.liveSnapshot = s.live ? toSnapshot(s, s.live) : null;
    return closed;
}
function needsWiderRange(s, spot, chain) {
    const atm = nearestStrike(spot, STRIKE_STEP);
    return [-1, 1].some((dir) => {
        const edge = atm + dir * MIN_EDGE_STRIKES * STRIKE_STEP;
        return !s.strikes.has(edge) && chain.some((r) => r.strike_price === edge);
    });
}
async function advance(s, now, token, log) {
    const [rawChain, quotes] = await Promise.all([getOptionChain(s.expiry, token), quotesFor(s.futures.key, token)]);
    const chain = usableChain(rawChain);
    if (chain.length === 0)
        throw missing("the NIFTY option chain");
    let changed = false;
    if (now < s.hours.end && needsWiderRange(s, quotes.spot.last_price, chain)) {
        const day = { date: s.date, prevDate: s.prevDate, hours: s.hours, now, token };
        const rows = pickStrikes(chain, quotes.spot.last_price, quotes.spot.last_price).filter((r) => !s.strikes.has(r.strike_price));
        addContracts(s, rows, await loadContracts(day, rows, true));
        rebuildSnapshots(s);
        changed = true;
    }
    if (now - s.globalAt >= GLOBAL_REFRESH_MS)
        await refreshGlobal(s, now, token, log);
    if (applyLive(s, now, chain, quotes.spot, quotes.fut) || changed)
        await persist(s, log);
}
const contractKeys = (strikes) => strikes.flatMap((row) => [row.ce.key, row.pe.key]);
async function persist(s, log) {
    const strikes = sortedStrikes(s);
    const keys = contractKeys(strikes);
    const { date, prevDate, hours, expiry, expiryTime, futures, rate, prev, globalMeta } = s;
    const stored = {
        version: STORE_VERSION,
        date, prevDate, hours, expiry, expiryTime, futures, rate, prev, globalMeta, strikes,
        frames: s.frames.map((f) => ({
            ...f,
            legs: keys.flatMap((key) => {
                const leg = f.legs.get(key);
                return [leg.price, leg.oi, leg.volume];
            }),
        })),
    };
    await saveStoredSession(date, stored, log);
}
async function restore(log) {
    const stored = (await loadStoredSession(log));
    if (!stored || stored.version !== STORE_VERSION || stored.frames.length === 0)
        return undefined;
    const { strikes, frames, date, prevDate, hours, expiry, expiryTime, futures, rate, prev, globalMeta } = stored;
    const keys = contractKeys(strikes);
    const s = {
        date, prevDate, hours, expiry, expiryTime, futures, rate, prev, globalMeta,
        strikes: new Map(strikes.map((row) => [row.strike, row])),
        frames: frames.map((f) => ({
            ...f,
            legs: new Map(keys.map((key, i) => [key, { price: f.legs[3 * i], oi: f.legs[3 * i + 1], volume: f.legs[3 * i + 2] }])),
        })),
        built: [],
        lastIv: new Map(),
        live: null,
        liveSnapshot: null,
        global: {},
        globalAt: 0,
    };
    rebuildSnapshots(s);
    return s;
}
function toSession(s) {
    const global = {};
    const globalSources = {};
    for (const symbol of GLOBAL_SYMBOLS) {
        const meta = s.globalMeta[symbol];
        if (!meta)
            continue;
        global[symbol] = meta.prev;
        globalSources[symbol] = { name: meta.name, provider: meta.provider };
    }
    return {
        source: "live",
        date: s.date,
        expiry: s.expiry,
        futuresExpiry: s.futures.expiry,
        strikeStep: STRIKE_STEP,
        prev: { ...s.prev, global },
        snapshots: s.liveSnapshot ? [...s.built, s.liveSnapshot] : [...s.built],
        partial: s.liveSnapshot !== null,
        globalSources,
    };
}
/** Brings the live session up to date and returns it. Callers must not overlap calls. */
export async function refreshLiveSession(token, log, now = Date.now()) {
    if (!restored) {
        state = await restore(log);
        restored = true;
    }
    const today = istDateKey(new Date(now));
    await loadTradingHours(today).catch(() => { });
    const todayHours = tradingHours(today, "NFO");
    const todayStarted = todayHours !== null && now >= todayHours.start;
    let s = state;
    if (s && todayStarted && s.date !== today)
        s = undefined;
    // A stored session from days ago may have missed a trading day while the server was down.
    if (s && !todayStarted && s.date < today && !checkedDays.has(`${s.date}:${today}`)) {
        try {
            const { day } = await resolveDay(now, token);
            checkedDays.add(`${s.date}:${today}`);
            if (day.date !== s.date)
                s = undefined;
        }
        catch (err) {
            if (!isLimited(err))
                throw err;
        }
    }
    if (s) {
        const lastTime = s.frames.at(-1).time;
        const complete = lastTime + STEP_MS > s.hours.end;
        if (!complete) {
            const seen = s.live?.time ?? lastTime;
            const gap = Math.min(now, s.hours.end) - seen;
            if (gap > MAX_POLL_GAP_MS && (s.live || now - lastTime >= STEP_MS))
                s = undefined;
            else
                await advance(s, now, token, log);
        }
    }
    if (!s) {
        try {
            s = await build(now, token, log);
        }
        catch (err) {
            // Without candles to fill a gap, carry on recording from the stored frames.
            if (!isLimited(err) || !state || state.date !== today)
                throw err;
            log("Candle history is rate limited; resuming from stored snapshots");
            s = state;
            await advance(s, now, token, log);
        }
        checkedDays.add(`${s.date}:${today}`);
    }
    state = s;
    return toSession(s);
}
//# sourceMappingURL=live-session.js.map