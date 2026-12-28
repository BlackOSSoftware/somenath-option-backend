import { classifyOption, latestOf, must, pct, round, rowAt, windowStart } from "./helpers.js";
const highestStrike = (snapshot, side) => snapshot.chain.reduce((best, row) => (row[side].oi > best[side].oi ? row : best)).strike;
export function analyzeHighestOi(session, window) {
    const { snapshots } = session;
    const start = windowStart(snapshots.length, window);
    const latest = latestOf(session);
    const first = must(snapshots[0]);
    const previous = snapshots.at(-2) ?? latest;
    const inWindow = snapshots.slice(start);
    const side = (type) => {
        const strike = highestStrike(latest, type);
        const quote = rowAt(latest, strike)[type];
        const oiChange = quote.oi - must(session.prev.oi[strike])[type];
        const priceChange = quote.ltp - rowAt(first, strike)[type].ltp;
        const last = rowAt(previous, strike)[type];
        const shifts = [];
        for (const s of inWindow) {
            const top = highestStrike(s, type);
            if (shifts.at(-1)?.strike !== top)
                shifts.push({ time: s.time, strike: top });
        }
        return {
            strike,
            premium: quote.ltp,
            premiumChange: round(priceChange),
            oi: quote.oi,
            oiChange,
            oiChangePct: round(pct(oiChange, quote.oi - oiChange)),
            delta: quote.delta,
            gamma: quote.gamma,
            volume: quote.volume,
            interpretation: classifyOption(oiChange, priceChange),
            lastInterval: classifyOption(quote.oi - last.oi, quote.ltp - last.ltp),
            shifts,
            series: inWindow.map((s, k) => {
                const q = rowAt(s, strike)[type];
                const before = snapshots[start + k - 1];
                const b = before ? rowAt(before, strike)[type] : undefined;
                const oiStep = b ? q.oi - b.oi : 0;
                return {
                    time: s.time,
                    premium: q.ltp,
                    oi: q.oi,
                    oiChange: oiStep,
                    delta: q.delta,
                    gamma: q.gamma,
                    volume: q.volume - (b?.volume ?? 0),
                    interpretation: b ? classifyOption(oiStep, q.ltp - b.ltp) : "neutral",
                };
            }),
        };
    };
    return { window, spot: latest.spot, expiry: session.expiry, ce: side("ce"), pe: side("pe") };
}
//# sourceMappingURL=highest-oi.js.map