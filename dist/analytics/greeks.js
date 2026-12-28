import { latestOf, must, nearestStrike, rowAt, windowStart } from "./helpers.js";
export function analyzeGreeks(session, window) {
    const { snapshots, strikeStep } = session;
    const start = windowStart(snapshots.length, window);
    const latest = latestOf(session);
    const atm = nearestStrike(latest.spot, strikeStep);
    const picks = [
        { side: "ce", strike: atm - strikeStep, moneyness: "ITM" },
        { side: "ce", strike: atm, moneyness: "ATM" },
        { side: "ce", strike: atm + strikeStep, moneyness: "OTM" },
        { side: "pe", strike: atm + strikeStep, moneyness: "ITM" },
        { side: "pe", strike: atm, moneyness: "ATM" },
        { side: "pe", strike: atm - strikeStep, moneyness: "OTM" },
    ];
    const strikes = picks.map(({ side, strike, moneyness }) => {
        const quote = rowAt(latest, strike)[side];
        const first = rowAt(must(snapshots[0]), strike)[side];
        return {
            side,
            strike,
            moneyness,
            premium: quote.ltp,
            premiumChange: Math.round((quote.ltp - first.ltp) * 100) / 100,
            delta: quote.delta,
            gamma: quote.gamma,
            iv: quote.iv,
            oi: quote.oi,
            oiChange: quote.oi - must(session.prev.oi[strike])[side],
            volume: quote.volume,
            series: snapshots.slice(start).map((s, k) => {
                const q = rowAt(s, strike)[side];
                const before = snapshots[start + k - 1];
                return {
                    time: s.time,
                    premium: q.ltp,
                    delta: q.delta,
                    gamma: q.gamma,
                    oi: q.oi,
                    volume: q.volume - (before ? rowAt(before, strike)[side].volume : 0),
                };
            }),
        };
    });
    return { window, spot: latest.spot, atm, expiry: session.expiry, strikes };
}
//# sourceMappingURL=greeks.js.map