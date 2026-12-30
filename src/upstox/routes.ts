import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { isAdmin, requireAdmin } from "../auth/admin.js";
import { requireAuth } from "../auth/guard.js";
import { config } from "../config.js";
import { db } from "../db/client.js";
import { HttpError } from "../lib/errors.js";
import { clearConstituentsCache } from "../market/constituents-service.js";
import { clearSessionCache } from "../market/session-service.js";
import * as upstox from "./client.js";

const stateKey = new TextEncoder().encode(config.JWT_SECRET);
const STATE_AUDIENCE = "upstox-oauth";
const STATE_TTL_SECONDS = 10 * 60;
/** jti → expiry (ms); makes each state single-use within this process. */
const usedStates = new Map<string, number>();

const callbackQuery = z.object({ code: z.string().min(1).max(512), state: z.string().min(1).max(2048) });

function signState(userId: string, origin: string) {
  return new SignJWT({ origin })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setAudience(STATE_AUDIENCE)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${STATE_TTL_SECONDS}s`)
    .sign(stateKey);
}

async function consumeState(state: string): Promise<{ userId: string; origin: string }> {
  const { payload } = await jwtVerify(state, stateKey, { audience: STATE_AUDIENCE, algorithms: ["HS256"] });
  if (typeof payload.sub !== "string" || typeof payload.jti !== "string" || typeof payload.origin !== "string") throw new Error("Malformed state");

  const now = Date.now();
  for (const [jti, expiresAt] of usedStates) if (expiresAt <= now) usedStates.delete(jti);
  if (usedStates.has(payload.jti)) throw new Error("State already used");
  usedStates.set(payload.jti, now + STATE_TTL_SECONDS * 1000);
  return { userId: payload.sub, origin: payload.origin };
}

const settingsUrl = (result: "connected" | "error") => {
  // Always redirect to admin settings page for Upstox connection
  const adminOrigin = config.WEB_ORIGIN.find((o) => o.includes("admin")) || config.WEB_ORIGIN[0];
  return `${adminOrigin}/settings?upstox=${result}`;
};

const limit = (max: number) => ({ rateLimit: { max, timeWindow: "1 minute" } });

export async function upstoxRoutes(app: FastifyInstance) {
  app.get("/status", { preHandler: requireAuth }, () => upstox.getStatus());

  app.post("/connect", { preHandler: [requireAuth, requireAdmin], config: limit(10) }, async (request) => {
    if (!upstox.isOAuthConfigured()) {
      throw new HttpError(
        400,
        "Set UPSTOX_API_KEY, UPSTOX_API_SECRET and UPSTOX_REDIRECT_URI in the backend .env first",
        "UPSTOX_NOT_CONFIGURED",
      );
    }
    const origin = request.headers.origin || config.WEB_ORIGIN[0]!;
    return { url: upstox.authorizationUrl(await signState(request.auth!.user.id, origin)) };
  });

  // Upstox redirects the admin's browser here after login; no bearer token is available.
  app.get("/callback", { config: limit(20) }, async (request, reply) => {
    try {
      const { code, state } = callbackQuery.parse(request.query);
      const { userId, origin } = await consumeState(state);
      const user = await db.query.users.findFirst({ where: (u, { eq }) => eq(u.id, userId) });
      if (!user || user.status !== "active" || !isAdmin(user)) throw new Error("Not an admin");
      await upstox.connectWithCode(code, user.id);
      clearConstituentsCache();
      clearSessionCache();
      request.log.info({ userId }, "Upstox connected");
      return reply.redirect(settingsUrl("connected"));
    } catch (err) {
      request.log.warn({ err }, "Upstox OAuth callback failed");
      return reply.redirect(settingsUrl("error"));
    }
  });

  app.delete("/connection", { preHandler: [requireAuth, requireAdmin] }, async (request, reply) => {
    await upstox.disconnect();
    clearConstituentsCache();
    clearSessionCache();
    request.log.info({ userId: request.auth!.user.id }, "Upstox disconnected");
    return reply.code(204).send();
  });
}
