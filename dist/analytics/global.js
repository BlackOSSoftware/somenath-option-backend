import { GLOBAL_SYMBOLS } from "../market/session.js";
import { latestOf, must, pct, round, windowStart } from "./helpers.js";
const META = {
    DJI: { name: "Dow Jones", kind: "price", bias: 1 },
    IXIC: { name: "Nasdaq", kind: "price", bias: 1 },
    VIX: { name: "CBOE VIX", kind: "value", bias: -1 },
    CRUDE: { name: "Crude Oil", kind: "price", bias: -1 },
    DXY: { name: "US Dollar Index", kind: "value", bias: -1 },
};
/** Moves smaller than this (in %) since India's open are treated as flat. */
const FLAT_PCT = 0.1;
const TREND_STEPS = 6;
export function analyzeGlobal(session, window) {
    const { snapshots, prev } = session;
    const start = windowStart(snapshots.length, window);
    const latest = latestOf(session);
    const indiaOpen = must(snapshots[0]);
    const trendBase = snapshots[Math.max(0, snapshots.length - 1 - TREND_STEPS)] ?? indiaOpen;
    let score = 0;
    const unavailable = [];
    const indicators = GLOBAL_SYMBOLS.flatMap((symbol) => {
        const value = latest.global[symbol];
        const open = indiaOpen.global[symbol];
        const prevClose = prev.global[symbol];
        if (value === undefined || open === undefined || prevClose === undefined) {
            unavailable.push(META[symbol].name);
            return [];
        }
        const sinceOpen = value - open;
        const sinceOpenPct = pct(sinceOpen, open);
        const trendMove = value - (trendBase.global[symbol] ?? open);
        const effect = Math.abs(sinceOpenPct) < FLAT_PCT ? 0 : Math.sign(sinceOpenPct) * META[symbol].bias;
        score += effect;
        const source = session.globalSources?.[symbol];
        return [
            {
                symbol,
                ...META[symbol],
                name: source?.name ?? META[symbol].name,
                provider: source?.provider ?? null,
                value,
                change: round(value - prevClose),
                changePct: round(pct(value - prevClose, prevClose)),
                indiaOpen: { value: open, change: round(sinceOpen), changePct: round(sinceOpenPct) },
                trend: trendMove > 0 ? "up" : trendMove < 0 ? "down" : "flat",
                effect: effect > 0 ? "supportive" : effect < 0 ? "negative" : "neutral",
                series: snapshots.slice(start).map((s) => ({ time: s.time, value: s.global[symbol] ?? open })),
            },
        ];
    });
    const sentiment = score >= 2 ? "positive" : score <= -2 ? "negative" : "mixed";
    const impact = indicators.length === 0
        ? "Global market data is unavailable right now; rely on domestic data."
        : sentiment === "positive"
            ? "Global cues are supportive. They favour long setups on NIFTY and do not contradict a bullish signal."
            : sentiment === "negative"
                ? "Global cues are weak. They add pressure on NIFTY and argue against fresh long calls."
                : "Global cues are mixed. They neither confirm nor block a NIFTY trade; rely on domestic data.";
    return {
        window,
        indiaOpenTime: indiaOpen.time,
        asOfTime: latest.time,
        score,
        sentiment,
        impact,
        indicators,
        unavailable,
    };
}
//# sourceMappingURL=global.js.map