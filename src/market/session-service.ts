import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { isMarketOpen } from "../lib/market-time.js";
import { getAccessToken, requireAccessToken } from "../upstox/client.js";
import { demoSession } from "./demo-session.js";
import { refreshLiveSession } from "./live-session.js";
import type { Session } from "./session.js";

const CACHE_MS_OPEN = 15_000;
const CACHE_MS_CLOSED = 120_000;
const RETRY_MS = 15_000;
const WORKER_TICK_MS = 5_000;

type Logger = { warn: (obj: object, msg: string) => void; info: (obj: object, msg: string) => void };

let logger: Logger | undefined;
let cached: { session: Session; expiresAt: number } | undefined;
let failure: { error: unknown; retryAt: number } | undefined;
let inFlight: Promise<Session> | undefined;

async function load(): Promise<Session> {
  let session: Session;
  const token = await getAccessToken();
  if (!token && config.MARKET_DEMO_DATA) {
    session = demoSession();
  } else {
    session = await refreshLiveSession(token ?? (await requireAccessToken()), (message) =>
      logger?.warn({ message }, "Market data warning"),
    );
  }
  if (cached?.session.date !== session.date || cached.session.source !== session.source) {
    logger?.info({ source: session.source, date: session.date, expiry: session.expiry }, "Market session loaded");
  }
  cached = { session, expiresAt: Date.now() + (isMarketOpen(new Date(), "NFO") ? CACHE_MS_OPEN : CACHE_MS_CLOSED) };
  failure = undefined;
  return session;
}

/** 5-minute snapshots for option chain, futures, Greeks and global sections. One fetch serves every user. */
function refresh(): Promise<Session> {
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.session);
  if (failure && failure.retryAt > Date.now()) return Promise.reject(failure.error);
  inFlight ??= load()
    .catch((error: unknown) => {
      const limited = error instanceof HttpError && error.code === "UPSTOX_RATE_LIMITED";
      failure = { error, retryAt: Date.now() + (limited ? 60_000 : RETRY_MS) };
      throw error;
    })
    .finally(() => {
      inFlight = undefined;
    });
  return inFlight;
}

/** Serves the current session; a long first load continues in the background instead of hanging the request. */
export async function getSession(): Promise<Session> {
  const pending = refresh();
  pending.catch(() => {});
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<Session>((resolve, reject) => {
    timer = setTimeout(() => {
      if (cached?.session.source === "live") resolve(cached.session);
      else reject(new HttpError(503, "Loading today's market data from Upstox. This takes under a minute.", "MARKET_DATA_LOADING"));
    }, cached ? 3_000 : 8_000);
  });
  try {
    return await Promise.race([pending, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Drop cached data, e.g. after the Upstox connection changes. */
export function clearSessionCache() {
  cached = undefined;
  failure = undefined;
}

/** Keeps snapshots flowing through market hours even when nobody has the dashboard open. */
export function startSessionWorker(log: Logger): () => void {
  logger = log;
  let lastError = "";
  const tick = () => {
    refresh().then(
      () => {
        lastError = "";
      },
      (err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        if (message !== lastError) log.warn({ message, code: err instanceof HttpError ? err.code : undefined }, "Market session refresh failed");
        lastError = message;
      },
    );
  };
  tick();
  const timer = setInterval(tick, WORKER_TICK_MS);
  timer.unref();
  return () => clearInterval(timer);
}

export function sessionMeta(session: Session) {
  return {
    source: session.source,
    date: session.date,
    asOf: session.snapshots.at(-1)?.time ?? null,
    marketOpen: isMarketOpen(new Date(), "NFO"),
  };
}
