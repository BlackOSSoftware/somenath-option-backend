import { classifyFutures, latestOf, must, pct, round, windowStart } from "./helpers.js";
export function analyzeFutures(session, window) {
    const { snapshots, prev } = session;
    const start = windowStart(snapshots.length, window);
    const base = must(snapshots[start]);
    const latest = latestOf(session);
    const series = snapshots.slice(start).map((s, k) => {
        const before = snapshots[start + k - 1];
        const priceChange = s.futures.price - (before?.futures.price ?? prev.futuresPrice);
        const oiChange = s.futures.oi - (before?.futures.oi ?? prev.futuresOi);
        return {
            time: s.time,
            price: s.futures.price,
            oi: s.futures.oi,
            volume: s.futures.volume - (before?.futures.volume ?? 0),
            priceChange: round(priceChange),
            oiChange,
            buildup: classifyFutures(priceChange, oiChange),
        };
    });
    const priceBase = base.futures.price;
    const oiBase = window === "open" ? prev.futuresOi : base.futures.oi;
    const priceChange = latest.futures.price - priceBase;
    const oiChange = latest.futures.oi - oiBase;
    const counts = {
        long_buildup: 0,
        short_buildup: 0,
        short_covering: 0,
        long_unwinding: 0,
        neutral: 0,
    };
    for (const row of series)
        counts[row.buildup] += 1;
    return {
        window,
        baseTime: base.time,
        expiry: session.futuresExpiry ?? null,
        spot: latest.spot,
        latest: {
            price: latest.futures.price,
            oi: latest.futures.oi,
            dayVolume: latest.futures.volume,
            basis: round(latest.futures.price - latest.spot),
        },
        change: {
            price: round(priceChange),
            pricePct: round(pct(priceChange, priceBase)),
            oi: oiChange,
            oiPct: round(pct(oiChange, oiBase)),
            volume: series.reduce((sum, row) => sum + row.volume, 0),
            buildup: classifyFutures(priceChange, oiChange),
        },
        counts,
        series,
    };
}
//# sourceMappingURL=futures.js.map