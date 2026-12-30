import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { analyzeDecision } from "../analytics/decision.js";
import { analyzeFutures } from "../analytics/futures.js";
import { analyzeGlobal } from "../analytics/global.js";
import { analyzeGreeks } from "../analytics/greeks.js";
import { analyzeHighestOi } from "../analytics/highest-oi.js";
import { analyzeOptionChain } from "../analytics/option-chain.js";
import { requireAuth } from "../auth/guard.js";
import { getConstituentsSnapshot } from "./constituents-service.js";
import type { Session, Window } from "./session.js";
import { getSession, sessionMeta } from "./session-service.js";

const windowQuery = z.object({ window: z.enum(["open", "90m"]).default("open") });

function withSession<T>(analyze: (session: Session, window: Window) => T) {
  return async (request: { query: unknown }) => {
    const { window } = windowQuery.parse(request.query);
    const session = await getSession();
    return { ...sessionMeta(session), ...analyze(session, window) };
  };
}

export async function marketRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireAuth);

  app.get("/constituents", () => getConstituentsSnapshot());
  app.get("/option-chain", withSession(analyzeOptionChain));
  app.get("/futures", withSession(analyzeFutures));
  app.get("/greeks", withSession(analyzeGreeks));
  app.get("/highest-oi", withSession(analyzeHighestOi));
  app.get("/global", withSession(analyzeGlobal));
  app.get("/signals", withSession((session) => analyzeDecision(session)));
}
