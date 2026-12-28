import type { RawQuote } from "../analytics/constituents.js";
import { NIFTY50 } from "./nifty50.js";

const DEMO_INDEX_PREV_CLOSE = 24_300;

function seedOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0) / 2 ** 32;
}

/** Synthetic quotes that drift smoothly over time. Only used when MARKET_DEMO_DATA=true and Upstox is not connected. */
export function demoQuotes(now = Date.now()): { index: RawQuote; stocks: Map<string, RawQuote> } {
  const t = now / 1000;
  const marketMood = Math.sin(t / 1800) * 0.6;
  const stocks = new Map<string, RawQuote>();
  let indexMove = 0;

  for (const { symbol, weight } of NIFTY50) {
    const seed = seedOf(symbol);
    const prevClose = Math.round(150 + seed * 4850);
    const changePct = marketMood + Math.sin(t / 900 + seed * 40) * 1.6 + Math.sin(t / 137 + seed * 90) * 0.25;
    stocks.set(symbol, {
      prevClose,
      ltp: prevClose * (1 + changePct / 100),
      volume: Math.round((0.5 + seed) * 2_000_000),
    });
    indexMove += (weight / 100) * (changePct / 100);
  }

  return {
    index: {
      prevClose: DEMO_INDEX_PREV_CLOSE,
      ltp: DEMO_INDEX_PREV_CLOSE * (1 + indexMove),
      volume: 0,
    },
    stocks,
  };
}
