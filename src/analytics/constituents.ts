import type { Constituent } from "../market/nifty50.js";

export type RawQuote = { ltp: number; prevClose: number; volume: number };

export type ConstituentRow = Constituent & {
  ltp: number;
  prevClose: number;
  change: number;
  changePct: number;
  volume: number;
  /** Index points added (+) or removed (−) by this stock. */
  contribution: number;
};

export type Bias = "bullish" | "bearish" | "neutral";

export type ConstituentsAnalysis = {
  index: { ltp: number; prevClose: number; change: number; changePct: number };
  breadth: { advances: number; declines: number; unchanged: number; advanceWeight: number; declineWeight: number };
  netContribution: number;
  bias: Bias;
  gainers: ConstituentRow[];
  losers: ConstituentRow[];
  /** Every constituent with a quote, highest contribution first. */
  stocks: ConstituentRow[];
  missing: string[];
};

const TOP_N = 10;
/** Net contribution under 0.05% of the index is treated as flat. */
const NEUTRAL_BAND = 0.0005;

const round = (value: number, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const pct = (change: number, base: number) => (base === 0 ? 0 : (change / base) * 100);

const byWeight = (a: ConstituentRow, b: ConstituentRow) => b.weight - a.weight;

export function analyzeConstituents(
  index: RawQuote,
  constituents: Constituent[],
  quotes: Map<string, RawQuote>,
): ConstituentsAnalysis {
  const stocks: ConstituentRow[] = [];
  const missing: string[] = [];

  for (const constituent of constituents) {
    const quote = quotes.get(constituent.symbol);
    if (!quote) {
      missing.push(constituent.symbol);
      continue;
    }
    const change = quote.ltp - quote.prevClose;
    const changePct = pct(change, quote.prevClose);
    stocks.push({
      ...constituent,
      ltp: round(quote.ltp),
      prevClose: round(quote.prevClose),
      change: round(change),
      changePct: round(changePct),
      volume: quote.volume,
      contribution: round((constituent.weight / 100) * (changePct / 100) * index.prevClose),
    });
  }

  const advancing = stocks.filter((s) => s.change > 0);
  const declining = stocks.filter((s) => s.change < 0);
  const sumWeight = (rows: ConstituentRow[]) => round(rows.reduce((total, s) => total + s.weight, 0), 1);
  const netContribution = round(stocks.reduce((total, s) => total + s.contribution, 0));
  const band = index.prevClose * NEUTRAL_BAND;
  const indexChange = index.ltp - index.prevClose;

  return {
    index: {
      ltp: round(index.ltp),
      prevClose: round(index.prevClose),
      change: round(indexChange),
      changePct: round(pct(indexChange, index.prevClose)),
    },
    breadth: {
      advances: advancing.length,
      declines: declining.length,
      unchanged: stocks.length - advancing.length - declining.length,
      advanceWeight: sumWeight(advancing),
      declineWeight: sumWeight(declining),
    },
    netContribution,
    bias: netContribution > band ? "bullish" : netContribution < -band ? "bearish" : "neutral",
    gainers: advancing.sort(byWeight).slice(0, TOP_N),
    losers: declining.sort(byWeight).slice(0, TOP_N),
    stocks: stocks.sort((a, b) => b.contribution - a.contribution),
    missing,
  };
}
