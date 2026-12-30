import { analyzeGlobal } from "./global.js";
import { classifyFutures, latestOf, must, nearestStrike, round, rowAt } from "./helpers.js";
/** 30 minutes of 5-minute snapshots. */
const LOOKBACK = 6;
const BUY_SCORE = 7;
const OPPOSITE_BLOCK = 5;
const MIN_REWARD_RISK = 1.5;
const MAX_SL_PCT = 0.3;
const SIDEWAYS_PCT = 1;
const tick = (v) => Math.max(0.05, Math.round(v * 20) / 20);
const signed = (v, digits = 2) => `${v > 0 ? "+" : ""}${round(v, digits)}`;
const lakh = (v) => (Math.abs(v) >= 1e5 ? `${signed(v / 1e5, 1)} L` : `${signed(v / 1e3, 1)} K`);
function scoreSide(session, bias, globalScore) {
    const { snapshots, strikeStep } = session;
    const latest = latestOf(session);
    const past = must(snapshots[Math.max(0, snapshots.length - 1 - LOOKBACK)]);
    const dir = bias === "bull" ? 1 : -1;
    const own = bias === "bull" ? "ce" : "pe";
    const opposite = bias === "bull" ? "pe" : "ce";
    const atm = nearestStrike(latest.spot, strikeStep);
    const spotMove = latest.spot - past.spot;
    const futMove = latest.futures.price - past.futures.price;
    const futOiMove = latest.futures.oi - past.futures.oi;
    const buildup = classifyFutures(futMove, futOiMove);
    // Writing on the opposite side, at and just beyond ATM (support for bulls, resistance for bears).
    const writingStrikes = [atm, atm - dir * strikeStep, atm - dir * 2 * strikeStep];
    const writingOi = writingStrikes.reduce((sum, k) => sum + rowAt(latest, k)[opposite].oi - rowAt(past, k)[opposite].oi, 0);
    const oppPremiumMove = rowAt(latest, atm)[opposite].ltp - rowAt(past, atm)[opposite].ltp;
    const writingPoints = writingOi > 0 && oppPremiumMove < 0 ? 2 : writingOi > 0 ? 1 : 0;
    // Barrier on our own side: CE resistance above spot for bulls, PE support below spot for bears.
    const barrierRows = latest.chain.filter((row) => (bias === "bull" ? row.strike >= atm : row.strike <= atm));
    const barrier = barrierRows.reduce((best, row) => (row[own].oi > best[own].oi ? row : best)).strike;
    const barrierOiMove = rowAt(latest, barrier)[own].oi - rowAt(past, barrier)[own].oi;
    const crossed = bias === "bull" ? latest.spot > barrier : latest.spot < barrier;
    const ownNow = rowAt(latest, atm)[own];
    const ownPast = rowAt(past, atm)[own];
    const ownPremiumMove = ownNow.ltp - ownPast.ltp;
    const recentVolume = ownNow.volume - ownPast.volume;
    const deltaMove = Math.abs(ownNow.delta) - Math.abs(ownPast.delta);
    const momentumMet = Math.sign(spotMove) === dir && Math.sign(futMove) === dir;
    const wantedBuildup = bias === "bull" ? "long_buildup" : "short_buildup";
    const partialBuildup = bias === "bull" ? "short_covering" : "long_unwinding";
    const buildupPoints = buildup === wantedBuildup ? 2 : buildup === partialBuildup ? 1 : 0;
    const globalMet = bias === "bull" ? globalScore >= 0 : globalScore <= 0;
    const word = bias === "bull" ? "upward" : "downward";
    const oppName = opposite.toUpperCase();
    const ownName = own.toUpperCase();
    const conditions = [
        {
            id: "momentum",
            label: `NIFTY spot and futures show ${word} momentum`,
            max: 2,
            points: momentumMet ? 2 : 0,
            met: momentumMet,
            required: true,
            detail: `Spot ${signed(spotMove)} and futures ${signed(futMove)} pts in 30 min`,
        },
        {
            id: "futures",
            label: `Futures price and OI show ${bias === "bull" ? "long" : "short"} buildup`,
            max: 2,
            points: buildupPoints,
            met: buildupPoints === 2,
            required: true,
            detail: `Futures: ${buildup.replace("_", " ")} (price ${signed(futMove)}, OI ${lakh(futOiMove)})`,
        },
        {
            id: "writing",
            label: `Strong ${oppName} writing around ${bias === "bull" ? "support" : "resistance"}`,
            max: 2,
            points: writingPoints,
            met: writingPoints === 2,
            required: false,
            detail: `${oppName} OI ${lakh(writingOi)} near ${atm}, ATM ${oppName} premium ${signed(oppPremiumMove)}`,
        },
        {
            id: "barrier",
            label: `${ownName} ${bias === "bull" ? "resistance" : "support"} is being unwound or overcome`,
            max: 1,
            points: barrierOiMove < 0 || crossed ? 1 : 0,
            met: barrierOiMove < 0 || crossed,
            required: false,
            detail: `${ownName} ${barrier} OI ${lakh(barrierOiMove)}${crossed ? ", level crossed" : ""}`,
        },
        {
            id: "premium",
            label: `Selected ${ownName} premium is rising with volume`,
            max: 1,
            points: ownPremiumMove > 0 && recentVolume > 0 ? 1 : 0,
            met: ownPremiumMove > 0 && recentVolume > 0,
            required: false,
            detail: `${atm} ${ownName} ${signed(ownPremiumMove)} on ${round(recentVolume / 1e5, 1)} L volume`,
        },
        {
            id: "greeks",
            label: "Delta is strengthening and gamma supports the move",
            max: 1,
            points: deltaMove > 0 ? 1 : 0,
            met: deltaMove > 0,
            required: false,
            detail: `${ownName} delta ${round(Math.abs(ownNow.delta), 3)} (${signed(deltaMove, 3)}), gamma ${ownNow.gamma}`,
        },
        {
            id: "global",
            label: `Global indicators do not contradict the ${bias === "bull" ? "bullish" : "bearish"} setup`,
            max: 1,
            points: globalMet ? 1 : 0,
            met: globalMet,
            required: false,
            detail: `Global sentiment score ${signed(globalScore, 0)}`,
        },
    ];
    return {
        conditions,
        score: conditions.reduce((sum, c) => sum + c.points, 0),
        requiredMet: conditions.filter((c) => c.required).every((c) => c.met),
        writingStrong: writingPoints === 2,
        spotMove,
        futMove,
        ownPremiumMovePct: (ownPremiumMove / Math.max(0.05, ownPast.ltp)) * 100,
    };
}
const STRONG_LEVELS = 4;
/** The strongest OI strikes on one side of spot, nearest first. */
function oiLevels(snapshot, side, above, spot, gap) {
    return snapshot.chain
        .filter((row) => (above ? row.strike >= spot + gap : row.strike <= spot - gap))
        .sort((a, b) => b[side].oi - a[side].oi)
        .slice(0, STRONG_LEVELS)
        .map((row) => row.strike)
        .sort((a, b) => Math.abs(a - spot) - Math.abs(b - spot));
}
function buildPlan(session, side) {
    const { snapshots, strikeStep } = session;
    const latest = latestOf(session);
    const spot = latest.spot;
    const bull = side === "ce";
    const atm = nearestStrike(spot, strikeStep);
    const strike = Math.abs(rowAt(latest, atm)[side].delta) < 0.45 ? atm + (bull ? -strikeStep : strikeStep) : atm;
    const quote = rowAt(latest, strike)[side];
    const delta = Math.abs(quote.delta);
    const recent = snapshots.slice(-3).map((s) => rowAt(s, strike)[side].ltp);
    const entry = tick(Math.max(...recent) + 0.5);
    // Bulls are invalidated below the biggest PE wall under spot; bears above the biggest CE wall.
    const invalidation = oiLevels(latest, bull ? "pe" : "ce", !bull, spot, strikeStep / 2)[0] ?? spot + (bull ? -2 : 2) * strikeStep;
    const targets = oiLevels(latest, bull ? "ce" : "pe", bull, spot, strikeStep);
    const level1 = targets[0] ?? spot + (bull ? 2 : -2) * strikeStep;
    const level2 = targets[1] ?? level1 + (bull ? 2 : -2) * strikeStep;
    const premiumAt = (level) => {
        const move = Math.abs(level - spot);
        return entry + move * Math.min(1, delta + 0.5 * quote.gamma * move);
    };
    const rawSl = entry - delta * Math.abs(spot - invalidation);
    const stopLoss = tick(Math.min(Math.max(rawSl, entry * (1 - MAX_SL_PCT)), entry * 0.9));
    const target1 = tick(premiumAt(level1));
    const target2 = tick(Math.max(premiumAt(level2), target1 + 1));
    const trailLow = tick(Math.min(...snapshots.slice(-2).map((s) => rowAt(s, strike)[side].ltp)));
    const name = side.toUpperCase();
    return {
        side,
        strike,
        instrument: `NIFTY ${strike} ${name}`,
        premium: quote.ltp,
        delta: round(delta, 3),
        entry,
        stopLoss,
        target1,
        target2,
        rewardRisk: round((target1 - entry) / Math.max(0.05, entry - stopLoss)),
        invalidation,
        trailing: `After Target 1, trail the stop to the previous 5-minute candle low of the premium (now ₹${trailLow}).`,
        exits: [
            `Book profit at Target 1 (NIFTY near ${level1}) and Target 2 (NIFTY near ${level2}).`,
            `Exit if the premium closes below the ₹${stopLoss} stop loss.`,
            `Exit if NIFTY closes a 5-minute candle ${bull ? "below" : "above"} ${invalidation} (setup invalidated).`,
            `Exit on reversal: futures flip to ${bull ? "short buildup" : "long buildup"} or ${bull ? "CE" : "PE"} writing builds at the money.`,
        ],
    };
}
function decideNow(session) {
    const globalScore = analyzeGlobal(session, "open").score;
    const bull = scoreSide(session, "bull", globalScore);
    const bear = scoreSide(session, "bear", globalScore);
    const blockers = [];
    if (Math.sign(bull.spotMove) !== Math.sign(bull.futMove))
        blockers.push("Spot and futures are moving in different directions.");
    if (bull.writingStrong && bear.writingStrong)
        blockers.push("Both CE and PE are seeing strong writing; the market is range-bound.");
    if (Math.abs(bull.ownPremiumMovePct) < SIDEWAYS_PCT && Math.abs(bear.ownPremiumMovePct) < SIDEWAYS_PCT) {
        blockers.push("ATM premiums are moving sideways with no clear participation.");
    }
    let decision = "NO_TRADE";
    let plan = null;
    if (bull.score >= BUY_SCORE && bull.requiredMet && bear.score < OPPOSITE_BLOCK && blockers.length === 0)
        decision = "BUY_CE";
    else if (bear.score >= BUY_SCORE && bear.requiredMet && bull.score < OPPOSITE_BLOCK && blockers.length === 0)
        decision = "BUY_PE";
    if (decision !== "NO_TRADE") {
        plan = buildPlan(session, decision === "BUY_CE" ? "ce" : "pe");
        if (plan.rewardRisk < MIN_REWARD_RISK) {
            blockers.push(`Reward to risk is ${plan.rewardRisk}, below the ${MIN_REWARD_RISK} minimum.`);
            decision = "NO_TRADE";
            plan = null;
        }
    }
    if (decision === "NO_TRADE") {
        const best = Math.max(bull.score, bear.score);
        if (best < BUY_SCORE)
            blockers.push(`Neither side reaches ${BUY_SCORE}/10 (bullish ${bull.score}, bearish ${bear.score}); OI positioning is unclear.`);
        else if (!(bull.score >= BUY_SCORE ? bull.requiredMet : bear.requiredMet)) {
            blockers.push("Momentum or futures buildup, both required, is not confirmed.");
        }
        else if (Math.min(bull.score, bear.score) >= OPPOSITE_BLOCK) {
            blockers.push("The opposite side is also strong; signals conflict.");
        }
    }
    const winning = decision === "BUY_PE" ? bear : bull;
    const reasons = decision === "NO_TRADE" ? blockers : winning.conditions.filter((c) => c.met).map((c) => `${c.label}: ${c.detail}.`);
    return { decision, bull, bear, plan, reasons };
}
const TIMELINE_EVERY = 3;
export function analyzeDecision(full) {
    // Signals are judged on closed 5-minute intervals only, so they do not flicker between ticks.
    const session = full.partial && full.snapshots.length > 1 ? { ...full, snapshots: full.snapshots.slice(0, -1) } : full;
    const latest = latestOf(session);
    const now = decideNow(session);
    const last = session.snapshots.length - 1;
    const points = [];
    for (let i = LOOKBACK; i < last; i += TIMELINE_EVERY)
        points.push(i);
    points.push(last);
    const timeline = points.map((i) => {
        const d = i === last ? now : decideNow({ ...session, snapshots: session.snapshots.slice(0, i + 1) });
        return { time: must(session.snapshots[i]).time, decision: d.decision, bullScore: d.bull.score, bearScore: d.bear.score };
    });
    return {
        asOfTime: latest.time,
        spot: latest.spot,
        futures: latest.futures.price,
        expiry: session.expiry,
        decision: now.decision,
        scores: { bull: now.bull.score, bear: now.bear.score, max: 10, buyAt: BUY_SCORE },
        conditions: { bull: now.bull.conditions, bear: now.bear.conditions },
        plan: now.plan,
        reasons: now.reasons,
        timeline,
    };
}
//# sourceMappingURL=decision.js.map