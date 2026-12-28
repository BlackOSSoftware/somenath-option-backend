import type { ChainRow, Session, Snapshot, Window } from "../market/session.js";

export const SNAPSHOT_MINUTES = 5;
const WINDOW_90M_STEPS = 90 / SNAPSHOT_MINUTES;

export type OptionActivity = "writing" | "buying" | "short_covering" | "long_unwinding" | "neutral";
export type FuturesBuildup = "long_buildup" | "short_buildup" | "short_covering" | "long_unwinding" | "neutral";

export function must<T>(value: T | undefined, what = "value"): T {
  if (value === undefined) throw new Error(`Missing ${what}`);
  return value;
}

export const round = (value: number, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export const pct = (change: number, base: number) => (base === 0 ? 0 : (change / base) * 100);

/** OI ↑ premium ↓ writing · OI ↑ premium ↑ buying · OI ↓ premium ↑ short covering · OI ↓ premium ↓ long unwinding. */
export function classifyOption(oiChange: number, priceChange: number): OptionActivity {
  if (oiChange === 0 || priceChange === 0) return "neutral";
  if (oiChange > 0) return priceChange < 0 ? "writing" : "buying";
  return priceChange > 0 ? "short_covering" : "long_unwinding";
}

/** Price ↑ OI ↑ long buildup · price ↓ OI ↑ short buildup · price ↑ OI ↓ short covering · price ↓ OI ↓ long unwinding. */
export function classifyFutures(priceChange: number, oiChange: number): FuturesBuildup {
  if (priceChange === 0 || oiChange === 0) return "neutral";
  if (oiChange > 0) return priceChange > 0 ? "long_buildup" : "short_buildup";
  return priceChange > 0 ? "short_covering" : "long_unwinding";
}

export function windowStart(length: number, window: Window): number {
  return window === "open" ? 0 : Math.max(0, length - 1 - WINDOW_90M_STEPS);
}

export const latestOf = (session: Session) => must(session.snapshots.at(-1), "latest snapshot");

export const nearestStrike = (spot: number, step: number) => Math.round(spot / step) * step;

export function rowAt(snapshot: Snapshot, strike: number): ChainRow {
  return must(snapshot.chain.find((row) => row.strike === strike), `strike ${strike}`);
}
