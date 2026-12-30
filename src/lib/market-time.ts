const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 86_400_000;
const OPEN_MINUTE = 9 * 60 + 15;
const CLOSE_MINUTE = 15 * 60 + 30;
/** NSE derivatives trade 15 minutes past the cash close. */
const FNO_CLOSE_MINUTE = 15 * 60 + 45;

/** A Date whose UTC fields read as IST wall-clock time. */
const toIst = (date: Date) => new Date(date.getTime() + IST_OFFSET_MS);

export const istDateKey = (date = new Date()) => toIst(date).toISOString().slice(0, 10);

export type TradingHours = { start: number; end: number };
export type MarketSegment = "NSE" | "NFO";

/** Exchange hours per IST date, as reported by Upstox. An empty object means a holiday. */
const knownHours = new Map<string, Partial<Record<MarketSegment, TradingHours>>>();

export function setTradingHours(date: string, hours: Partial<Record<MarketSegment, TradingHours>>) {
  knownHours.set(date, hours);
}

export const hasTradingHours = (date: string) => knownHours.has(date);

export const istMidnight = (date: string) => Date.parse(`${date}T00:00:00+05:30`);

export const addDays = (date: string, days: number) => istDateKey(new Date(istMidnight(date) + days * DAY_MS));

export const daysBetween = (from: string, to: string) => Math.round((istMidnight(to) - istMidnight(from)) / DAY_MS);

/** Trading hours for an IST date, or null when the market is shut. Falls back to Mon–Fri hours. */
export function tradingHours(date: string, segment: MarketSegment = "NSE"): TradingHours | null {
  const known = knownHours.get(date);
  if (known) return known[segment] ?? null;
  const midnight = istMidnight(date);
  const day = toIst(new Date(midnight)).getUTCDay();
  if (day === 0 || day === 6) return null;
  const close = segment === "NFO" ? FNO_CLOSE_MINUTE : CLOSE_MINUTE;
  return { start: midnight + OPEN_MINUTE * 60_000, end: midnight + close * 60_000 };
}

export function isMarketOpen(date = new Date(), segment: MarketSegment = "NSE"): boolean {
  const hours = tradingHours(istDateKey(date), segment);
  const now = date.getTime();
  return hours !== null && now >= hours.start && now < hours.end;
}

/** Upstox access tokens expire at 03:30 IST (22:00 UTC) following their issue. */
export function nextUpstoxExpiry(from = new Date()): Date {
  const expiry = new Date(from);
  expiry.setUTCHours(22, 0, 0, 0);
  if (expiry.getTime() <= from.getTime()) expiry.setUTCDate(expiry.getUTCDate() + 1);
  return expiry;
}
