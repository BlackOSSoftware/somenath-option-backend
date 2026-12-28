import type { OptionSide, Session, Window } from "../market/session.js";
import {
  classifyOption,
  latestOf,
  must,
  nearestStrike,
  pct,
  round,
  rowAt,
  windowStart,
  type OptionActivity,
} from "./helpers.js";

export type OptionMover = {
  strike: number;
  ltp: number;
  priceChange: number;
  priceChangePct: number;
  oi: number;
  oiChange: number;
  oiChangePct: number;
  interpretation: OptionActivity;
  /** 5-minute price and OI over the window. */
  series: { time: string; ltp: number; oi: number }[];
};

const MOVERS = 3;
const CHART_STRIKES_EACH_SIDE = 8;

export function analyzeOptionChain(session: Session, window: Window) {
  const { snapshots, strikeStep } = session;
  const start = windowStart(snapshots.length, window);
  const base = must(snapshots[start]);
  const latest = latestOf(session);
  const inWindow = snapshots.slice(start);
  const atm = nearestStrike(latest.spot, strikeStep);

  const sideStats = (strike: number, side: OptionSide) => {
    const now = rowAt(latest, strike)[side];
    const priceBase = rowAt(base, strike)[side].ltp;
    const oiBase = window === "open" ? must(session.prev.oi[strike])[side] : rowAt(base, strike)[side].oi;
    const priceChange = now.ltp - priceBase;
    const oiChange = now.oi - oiBase;
    return {
      strike,
      ltp: now.ltp,
      priceChange: round(priceChange),
      priceChangePct: round(pct(priceChange, priceBase)),
      oi: now.oi,
      oiChange,
      oiChangePct: round(pct(oiChange, oiBase)),
      interpretation: classifyOption(oiChange, priceChange),
    };
  };

  const movers = (side: OptionSide) => {
    const rows = latest.chain.map((row) => sideStats(row.strike, side));
    const withSeries = (row: ReturnType<typeof sideStats>): OptionMover => ({
      ...row,
      series: inWindow.map((s) => {
        const quote = rowAt(s, row.strike)[side];
        return { time: s.time, ltp: quote.ltp, oi: quote.oi };
      }),
    });
    return {
      gainers: rows.filter((r) => r.oiChange > 0).sort((a, b) => b.oiChange - a.oiChange).slice(0, MOVERS).map(withSeries),
      losers: rows.filter((r) => r.oiChange < 0).sort((a, b) => a.oiChange - b.oiChange).slice(0, MOVERS).map(withSeries),
    };
  };

  const strikes = latest.chain
    .filter((row) => Math.abs(row.strike - atm) <= CHART_STRIKES_EACH_SIDE * strikeStep)
    .map((row) => {
      const ce = sideStats(row.strike, "ce");
      const pe = sideStats(row.strike, "pe");
      return { strike: row.strike, ceOi: ce.oi, peOi: pe.oi, ceOiChange: ce.oiChange, peOiChange: pe.oiChange };
    });

  const totals = (snapshot: (typeof snapshots)[number]) =>
    snapshot.chain.reduce((sum, row) => ({ ce: sum.ce + row.ce.oi, pe: sum.pe + row.pe.oi }), { ce: 0, pe: 0 });
  const now = totals(latest);

  return {
    window,
    baseTime: base.time,
    spot: latest.spot,
    atm,
    expiry: session.expiry,
    totals: { ceOi: now.ce, peOi: now.pe, pcr: round(now.pe / Math.max(1, now.ce)) },
    ce: movers("ce"),
    pe: movers("pe"),
    strikes,
    trend: inWindow.map((s) => {
      const t = totals(s);
      return { time: s.time, ceOi: t.ce, peOi: t.pe };
    }),
    premiumVsOi: {
      strike: atm,
      series: inWindow.map((s) => {
        const row = rowAt(s, atm);
        return { time: s.time, ceLtp: row.ce.ltp, ceOi: row.ce.oi, peLtp: row.pe.ltp, peOi: row.pe.oi };
      }),
    },
  };
}
