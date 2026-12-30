import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { addDays, istDateKey, istMidnight } from "../lib/market-time.js";
import { getFullQuotes, getHistoricalCandles, getIntradayCandles, type Candle } from "../upstox/client.js";
import { GLOBAL_SYMBOLS, type GlobalSource, type GlobalSymbol } from "./session.js";

const STEP_MS = 5 * 60_000;
const LOOKBACK_DAYS = 7;

/** `time` is when the price was observed (candle close), epoch ms. */
type Point = { time: number; value: number };
type DailyClose = { date: string; close: number };

export type GlobalSeries = GlobalSource & { prev: number; valueAt: (time: number) => number };

type Feed = { points: Point[]; daily: DailyClose[]; /** Live previous close, valid only for the current session. */ livePrev?: number };

type Candidate = GlobalSource & {
  provider: "Upstox" | "Yahoo Finance";
  key: string;
  /** US cash indices close overnight IST, so their latest session is the previous US day. */
  usCash?: boolean;
};

// US futures trade through Indian hours; the cash indices are shut then and would read flat all day.
const CANDIDATES: Record<GlobalSymbol, Candidate[]> = {
  DJI: [
    { name: "Dow futures", provider: "Upstox", key: "GLOBAL_INDEX|DOW FUTURES" },
    { name: "Dow futures", provider: "Yahoo Finance", key: "YM=F" },
  ],
  IXIC: [
    { name: "Nasdaq 100 futures", provider: "Yahoo Finance", key: "NQ=F" },
    { name: "Nasdaq 100", provider: "Upstox", key: "GLOBAL_INDEX|IXIX", usCash: true },
  ],
  VIX: [{ name: "CBOE VIX", provider: "Yahoo Finance", key: "^VIX", usCash: true }],
  CRUDE: [
    { name: "Crude Oil (WTI)", provider: "Upstox", key: "GLOBAL_INDICATOR|CLUSD" },
    { name: "Crude Oil (WTI)", provider: "Yahoo Finance", key: "CL=F" },
  ],
  DXY: [{ name: "US Dollar Index", provider: "Yahoo Finance", key: "DX-Y.NYB" }],
};

type UpstoxHistory = { date: string; intraday: Candle[]; daily: DailyClose[] };
const historyCache = new Map<string, UpstoxHistory>();

async function upstoxFeed(key: string, date: string, token: string): Promise<Feed> {
  const today = istDateKey();
  let history = historyCache.get(key);
  if (history?.date !== date) {
    const from = addDays(date, -LOOKBACK_DAYS);
    const to = date < today ? date : addDays(today, -1);
    const intraday = await getHistoricalCandles(key, "minutes/5", from, to, token);
    // Derive daily closes from the same candles; Upstox tightly limits candle requests.
    const closes = new Map<string, number>();
    for (const c of intraday) {
      // Shift back 4 hours so a US session running past midnight IST counts as one day.
      const weekday = new Date(c.time + 90 * 60_000).getUTCDay();
      if (weekday !== 0 && weekday !== 6) closes.set(istDateKey(new Date(c.time - 4 * 3_600_000)), c.close);
    }
    history = { date, intraday, daily: [...closes].map(([d, close]) => ({ date: d, close })) };
    historyCache.set(key, history);
  }
  const candles = date === today ? [...history.intraday, ...(await getIntradayCandles(key, token))] : history.intraday;
  const points = candles.map((c) => ({ time: c.time + STEP_MS, value: c.close }));

  let livePrev: number | undefined;
  // Upstox rejects quote requests for GLOBAL_INDICATOR instruments; those rely on candles alone.
  if (date === today && key.startsWith("GLOBAL_INDEX|")) {
    const quote = (await getFullQuotes([key], token)).get(key);
    if (quote && quote.last_price > 0 && typeof quote.net_change === "number") {
      livePrev = quote.last_price - quote.net_change;
      const traded = Number(quote.last_trade_time);
      if (traded > (points.at(-1)?.time ?? 0) - STEP_MS) {
        if ((points.at(-1)?.time ?? 0) > traded) points.pop();
        points.push({ time: traded, value: quote.last_price });
      }
    }
  }
  return { points, daily: history.daily, livePrev };
}

type YahooChart = {
  chart?: {
    result?: {
      meta: { gmtoffset?: number; previousClose?: number };
      timestamp?: number[];
      indicators: { quote: { close?: (number | null)[] }[] };
    }[];
  };
};

async function yahooChart(symbol: string, query: string) {
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${query}`, {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Yahoo Finance HTTP ${res.status}`);
  const result = ((await res.json()) as YahooChart).chart?.result?.[0];
  if (!result) throw new Error("Yahoo Finance returned no data");
  const closes = result.indicators.quote[0]?.close ?? [];
  const bars: Point[] = [];
  (result.timestamp ?? []).forEach((ts, i) => {
    const value = closes[i];
    if (typeof value === "number" && value > 0) bars.push({ time: ts * 1000, value });
  });
  return { meta: result.meta, bars };
}

const yahooDaily = new Map<string, { date: string; daily: DailyClose[] }>();

async function yahooFeed(symbol: string, date: string): Promise<Feed> {
  const period1 = Math.floor(istMidnight(addDays(date, -LOOKBACK_DAYS)) / 1000);
  const period2 = Math.floor(Math.min(Date.now(), istMidnight(addDays(date, 1))) / 1000);
  const intraday = await yahooChart(symbol, `interval=5m&period1=${period1}&period2=${period2}`);
  let cached = yahooDaily.get(symbol);
  if (cached?.date !== date) {
    const { meta, bars } = await yahooChart(symbol, "interval=1d&range=1mo");
    const offset = (meta.gmtoffset ?? 0) * 1000;
    cached = { date, daily: bars.map((b) => ({ date: new Date(b.time + offset).toISOString().slice(0, 10), close: b.value })) };
    yahooDaily.set(symbol, cached);
  }
  const now = Date.now();
  return {
    points: intraday.bars.map((b) => ({ time: Math.min(now, b.time + STEP_MS), value: b.value })),
    daily: cached.daily,
    livePrev: date === istDateKey() ? intraday.meta.previousClose : undefined,
  };
}

function valueAt(points: Point[], time: number): number | undefined {
  let lo = 0;
  let hi = points.length - 1;
  if (hi < 0 || points[0]!.time > time) return undefined;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid]!.time <= time) lo = mid;
    else hi = mid - 1;
  }
  return points[lo]!.value;
}

function toSeries(candidate: Candidate, feed: Feed, date: string, open: number): GlobalSeries | null {
  const { points } = feed;
  const first = valueAt(points, open);
  if (first === undefined) return null;
  const before = feed.daily.filter((d) => d.date < date);
  const historical = candidate.usCash ? before.at(-2)?.close : before.at(-1)?.close;
  const prev = feed.livePrev && feed.livePrev > 0 ? feed.livePrev : (historical ?? first);
  return { name: candidate.name, provider: candidate.provider, prev, valueAt: (time) => valueAt(points, time) ?? first };
}

export type GlobalFeed = Partial<Record<GlobalSymbol, GlobalSeries>>;

/** Loads every global indicator; one failing feed never blocks the others or the domestic data. */
export async function loadGlobalFeed(
  date: string,
  open: number,
  token: string,
  previous: GlobalFeed = {},
  onError: (message: string) => void = () => {},
): Promise<GlobalFeed> {
  const feed: GlobalFeed = {};
  await Promise.all(
    GLOBAL_SYMBOLS.map(async (symbol) => {
      for (const candidate of CANDIDATES[symbol]) {
        const yahoo = candidate.provider === "Yahoo Finance";
        if (yahoo && !config.GLOBAL_YAHOO_FALLBACK) continue;
        // Keep one instrument for the whole session so a fallback cannot splice two price scales.
        const kept = previous[symbol];
        if (kept && kept.provider !== candidate.provider) continue;
        try {
          const raw = yahoo ? await yahooFeed(candidate.key, date) : await upstoxFeed(candidate.key, date, token);
          const series = toSeries(candidate, raw, date, open);
          if (series) {
            feed[symbol] = kept ? { ...series, prev: kept.prev } : series;
            return;
          }
          onError(`${symbol}: no ${candidate.provider} data before the open`);
        } catch (err) {
          if (err instanceof HttpError && err.code === "UPSTOX_TOKEN_EXPIRED") throw err;
          onError(`${symbol}: ${err instanceof Error ? err.message : String(err)}`);
        }
        if (kept) {
          feed[symbol] = kept;
          return;
        }
      }
    }),
  );
  return feed;
}
