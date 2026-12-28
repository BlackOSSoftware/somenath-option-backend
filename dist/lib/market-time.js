const IST_OFFSET_MS = 330 * 60 * 1000;
const OPEN_MINUTE = 9 * 60 + 15;
const CLOSE_MINUTE = 15 * 60 + 30;
/** A Date whose UTC fields read as IST wall-clock time. */
const toIst = (date) => new Date(date.getTime() + IST_OFFSET_MS);
export const istDateKey = (date = new Date()) => toIst(date).toISOString().slice(0, 10);
/** NSE cash session, Mon–Fri 09:15–15:30 IST. Exchange holidays are not considered yet. */
export function isMarketOpen(date = new Date()) {
    const ist = toIst(date);
    const day = ist.getUTCDay();
    if (day === 0 || day === 6)
        return false;
    const minute = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    return minute >= OPEN_MINUTE && minute < CLOSE_MINUTE;
}
/** Upstox access tokens expire at 03:30 IST (22:00 UTC) following their issue. */
export function nextUpstoxExpiry(from = new Date()) {
    const expiry = new Date(from);
    expiry.setUTCHours(22, 0, 0, 0);
    if (expiry.getTime() <= from.getTime())
        expiry.setUTCDate(expiry.getUTCDate() + 1);
    return expiry;
}
//# sourceMappingURL=market-time.js.map