import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { isMarketOpen } from "../lib/market-time.js";
import { demoSession } from "./demo-session.js";
import type { Session } from "./session.js";

const CACHE_MS = 15_000;
let cached: { session: Session; expiresAt: number } | undefined;

/**
 * 5-minute snapshots for option chain, futures, Greeks and global sections.
 * Live snapshots need the market-data worker (not built yet); until then only demo data is available.
 */
export function getSession(): Session {
  if (cached && cached.expiresAt > Date.now()) return cached.session;
  if (!config.MARKET_DEMO_DATA) {
    throw new HttpError(
      503,
      "Live option chain, futures and Greeks need the 5-minute snapshot worker, which is not set up yet",
      "LIVE_SNAPSHOTS_NOT_READY",
    );
  }
  const session = demoSession();
  cached = { session, expiresAt: Date.now() + CACHE_MS };
  return session;
}

export function sessionMeta(session: Session) {
  return {
    source: session.source,
    date: session.date,
    asOf: session.snapshots.at(-1)?.time ?? null,
    marketOpen: isMarketOpen(),
  };
}
