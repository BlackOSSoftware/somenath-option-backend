import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { config } from "../config.js";

const key = new TextEncoder().encode(config.JWT_SECRET);
const ISSUER = "nifty-api";
const AUDIENCE = "nifty-web";

export const accessTokenTtlSeconds = config.ACCESS_TOKEN_TTL_MINUTES * 60;

export function signAccessToken(userId: string, sessionId: string): Promise<string> {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${accessTokenTtlSeconds}s`)
    .sign(key);
}

export async function verifyAccessToken(token: string): Promise<{ userId: string; sessionId: string }> {
  const { payload } = await jwtVerify(token, key, {
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithms: ["HS256"],
  });
  if (typeof payload.sub !== "string" || typeof payload.sid !== "string") {
    throw new Error("Malformed access token");
  }
  return { userId: payload.sub, sessionId: payload.sid };
}

export const generateRefreshToken = () => randomBytes(32).toString("base64url");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
