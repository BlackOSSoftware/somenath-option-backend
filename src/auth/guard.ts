import type { FastifyRequest } from "fastify";
import type { User } from "../db/schema.js";
import { unauthorized } from "../lib/errors.js";
import { getSessionUser } from "./service.js";
import { verifyAccessToken } from "./tokens.js";

declare module "fastify" {
  interface FastifyRequest {
    auth?: { user: User; sessionId: string };
  }
}

export async function requireAuth(request: FastifyRequest): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw unauthorized();

  let claims: { userId: string; sessionId: string };
  try {
    claims = await verifyAccessToken(header.slice("Bearer ".length));
  } catch {
    throw unauthorized("Access token expired or invalid", "TOKEN_INVALID");
  }

  const user = await getSessionUser(claims.userId, claims.sessionId);
  if (!user) throw unauthorized("Session expired, please log in again", "SESSION_EXPIRED");

  request.auth = { user, sessionId: claims.sessionId };
}
