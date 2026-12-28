const IST_OFFSET_MS = 330 * 60 * 1000;
const OPEN_MINUTE = 9 * 60 + 15;
const CLOSE_MINUTE = 15 * 60 + 30;
const STEP_MINUTES = 5;
const STRIKE_STEP = 50;
const STRIKES_EACH_SIDE = 12;
const LOT = 75;
const GLOBAL_PREV = { DJI: 44_150, IXIC: 20_480, VIX: 15.6, CRUDE: 71.4, DXY: 103.8 };
function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++)
        h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
}
const normPdf = (x) => Math.exp(-(x * x) / 2) / Math.sqrt(2 * Math.PI);
function normCdf(x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const p = normPdf(x) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x > 0 ? 1 - p : p;
}
/** Black–Scholes with zero rates; `t` in years. */
function blackScholes(spot, strike, t, iv) {
    const sd = iv * Math.sqrt(t);
    const d1 = (Math.log(spot / strike) + 0.5 * iv * iv * t) / sd;
    const d2 = d1 - sd;
    const nd1 = normCdf(d1);
    return {
        call: spot * nd1 - strike * normCdf(d2),
        put: strike * normCdf(-d2) - spot * normCdf(-d1),
        callDelta: nd1,
        putDelta: nd1 - 1,
        gamma: normPdf(d1) / (spot * sd),
    };
}
const r2 = (v) => Math.round(v * 100) / 100;
const toLot = (v) => Math.max(0, Math.round(v / LOT) * LOT);
/** IST trading day to show and the last snapshot minute in it. */
function sessionClock(now) {
    const ist = new Date(now.getTime() + IST_OFFSET_MS);
    const minute = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    const weekday = ist.getUTCDay() >= 1 && ist.getUTCDay() <= 5;
    const day = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
    if (weekday && minute >= OPEN_MINUTE) {
        const capped = Math.min(minute, CLOSE_MINUTE);
        return { day, lastMinute: OPEN_MINUTE + Math.floor((capped - OPEN_MINUTE) / STEP_MINUTES) * STEP_MINUTES };
    }
    do
        day.setUTCDate(day.getUTCDate() - 1);
    while (day.getUTCDay() === 0 || day.getUTCDay() === 6);
    return { day, lastMinute: CLOSE_MINUTE };
}
/** NIFTY weekly options expire on Tuesday. */
function nextExpiry(day) {
    const expiry = new Date(day);
    expiry.setUTCDate(expiry.getUTCDate() + ((2 - expiry.getUTCDay() + 7) % 7));
    return expiry;
}
const istIso = (day, minute) => new Date(day.getTime() + minute * 60_000 - IST_OFFSET_MS).toISOString();
const fullDays = new Map();
function generateDay(day) {
    const date = day.toISOString().slice(0, 10);
    const rand = mulberry32(hash(date));
    const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
    const mood = rand() * 2 - 1;
    const prevSpot = r2(23_900 + rand() * 900);
    const center = Math.round(prevSpot / STRIKE_STEP) * STRIKE_STEP;
    const strikes = Array.from({ length: STRIKES_EACH_SIDE * 2 + 1 }, (_, i) => center + (i - STRIKES_EACH_SIDE) * STRIKE_STEP);
    const expiry = nextExpiry(day);
    const daysToExpiry = (expiry.getTime() - day.getTime()) / 86_400_000;
    const baseIv = 0.11 + rand() * 0.04;
    const roundness = (k) => (k % 500 === 0 ? 1.8 : k % 100 === 0 ? 1.3 : 1);
    const prevOi = {};
    for (const k of strikes) {
        prevOi[k] = {
            ce: toLot(9e5 * Math.exp(-(((k - (center + 200)) / 450) ** 2)) * roundness(k) * (0.75 + rand() * 0.5)),
            pe: toLot(9e5 * Math.exp(-(((k - (center - 200)) / 450) ** 2)) * roundness(k) * (0.75 + rand() * 0.5)),
        };
    }
    const prevFutOi = Math.round(1.25e7 + rand() * 2e6);
    let spot = prevSpot * (1 + mood * 0.0025 + gauss() * 0.0015);
    let premium = 45 + rand() * 20;
    let futOi = prevFutOi;
    let futVolume = 0;
    const oi = new Map(strikes.map((k) => [k, { ...must(prevOi[k]) }]));
    const volume = new Map(strikes.map((k) => [k, { ce: 0, pe: 0 }]));
    const global = { ...GLOBAL_PREV };
    for (const symbol of Object.keys(global))
        global[symbol] *= 1 + gauss() * 0.002;
    const snapshots = [];
    for (let minute = OPEN_MINUTE; minute <= CLOSE_MINUTE; minute += STEP_MINUTES) {
        const first = minute === OPEN_MINUTE;
        const ret = first ? 0 : mood * 0.00012 + gauss() * 0.0007;
        spot *= 1 + ret;
        premium = Math.max(10, premium - 0.08 + gauss() * 0.6);
        const aligned = Math.sign(ret) === Math.sign(mood) ? 1 : -1;
        futOi = Math.round(futOi * (1 + (first ? 0 : aligned * Math.abs(ret) * 2.5 + gauss() * 0.0006)));
        futVolume += Math.round(1.2e5 + Math.abs(ret) * 6e7 * (0.5 + rand()));
        const t = Math.max(0.05, daysToExpiry + (CLOSE_MINUTE - minute) / 375) / 365;
        const chain = strikes.map((k) => {
            const moneyness = (k - spot) / spot;
            const iv = baseIv + 0.9 * moneyness * moneyness + (k < spot ? 0.01 : 0);
            const bs = blackScholes(spot, k, t, iv);
            const prox = Math.exp(-(((k - spot) / 300) ** 2));
            const state = must(oi.get(k));
            const vol = must(volume.get(k));
            if (!first) {
                // Writers add OTM calls when the tape is weak and OTM puts when it is strong.
                state.ce = toLot(state.ce * (1 + prox * ((k > spot ? 0.006 : -0.004) * -Math.sign(mood) + 0.002 + gauss() * 0.004)));
                state.pe = toLot(state.pe * (1 + prox * ((k < spot ? 0.006 : -0.004) * Math.sign(mood) + 0.002 + gauss() * 0.004)));
                vol.ce += toLot(4e4 * prox * (0.5 + rand()));
                vol.pe += toLot(4e4 * prox * (0.5 + rand()));
            }
            return {
                strike: k,
                ce: { ltp: r2(Math.max(0.05, bs.call)), oi: state.ce, volume: vol.ce, delta: round3(bs.callDelta), gamma: round6(bs.gamma), iv: r2(iv * 100) },
                pe: { ltp: r2(Math.max(0.05, bs.put)), oi: state.pe, volume: vol.pe, delta: round3(bs.putDelta), gamma: round6(bs.gamma), iv: r2(iv * 100) },
            };
        });
        if (!first) {
            global.DJI *= 1 + mood * 0.0001 + gauss() * 0.0004;
            global.IXIC *= 1 + mood * 0.00014 + gauss() * 0.0006;
            global.VIX *= 1 - mood * 0.0006 + gauss() * 0.003;
            global.CRUDE *= 1 + gauss() * 0.0008;
            global.DXY *= 1 - mood * 0.00005 + gauss() * 0.0002;
        }
        snapshots.push({
            time: istIso(day, minute),
            spot: r2(spot),
            futures: { price: r2(spot + premium), oi: futOi, volume: futVolume },
            chain,
            global: {
                DJI: r2(global.DJI),
                IXIC: r2(global.IXIC),
                VIX: r2(global.VIX),
                CRUDE: r2(global.CRUDE),
                DXY: r2(global.DXY),
            },
        });
    }
    return {
        source: "demo",
        date,
        expiry: expiry.toISOString().slice(0, 10),
        strikeStep: STRIKE_STEP,
        prev: { spot: prevSpot, futuresPrice: r2(prevSpot + 55), futuresOi: prevFutOi, oi: prevOi, global: { ...GLOBAL_PREV } },
        snapshots,
    };
}
function round3(v) {
    return Math.round(v * 1000) / 1000;
}
function round6(v) {
    return Math.round(v * 1e6) / 1e6;
}
function must(value) {
    if (value === undefined)
        throw new Error("Demo session generation failed");
    return value;
}
/** Deterministic synthetic trading session up to the current 5-minute bucket. */
export function demoSession(now = new Date()) {
    const { day, lastMinute } = sessionClock(now);
    const key = day.toISOString().slice(0, 10);
    let full = fullDays.get(key);
    if (!full) {
        full = generateDay(day);
        fullDays.clear();
        fullDays.set(key, full);
    }
    const count = (lastMinute - OPEN_MINUTE) / STEP_MINUTES + 1;
    return { ...full, snapshots: full.snapshots.slice(0, count) };
}
//# sourceMappingURL=demo-session.js.map