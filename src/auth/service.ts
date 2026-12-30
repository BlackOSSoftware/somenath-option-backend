import { randomUUID } from "node:crypto";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { config } from "../config.js";
import { db, type Db } from "../db/client.js";
import { refreshTokens, users, type User } from "../db/schema.js";
import { HttpError, unauthorized } from "../lib/errors.js";
import { generatePublicId } from "../lib/public-id.js";
import { isAdmin } from "./admin.js";
import type { ChangePasswordInput, LoginInput, RegisterInput, UpdateProfileInput } from "./schemas.js";
import { accessTokenTtlSeconds, generateRefreshToken, hashToken, signAccessToken } from "./tokens.js";

const ARGON_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_RACE_GRACE_MS = 15_000;

let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= argonHash("timing-equalizer-password", ARGON_OPTIONS));

type Executor = Pick<Db, "insert" | "update">;

export type ClientInfo = { userAgent?: string; ip?: string };

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isAdmin: boolean;
  createdAt: string;
};

export type AuthResult = {
  user: PublicUser;
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
};

export const toPublicUser = (user: User): PublicUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  isAdmin: isAdmin(user),
  createdAt: user.createdAt.toISOString(),
});

const invalidCredentials = () => unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
const sessionExpired = () => unauthorized("Session expired, please log in again", "SESSION_EXPIRED");
const refreshRace = () => unauthorized("Session is being refreshed, retry", "REFRESH_RACE");

function isUniqueViolation(err: unknown): boolean {
  const code = (e: unknown) => (e as { code?: unknown } | null)?.code;
  return code(err) === "23505" || code((err as { cause?: unknown } | null)?.cause) === "23505";
}

async function issueSession(
  executor: Executor,
  user: User,
  remember: boolean,
  client: ClientInfo,
  family?: { id: string; createdAt: Date },
): Promise<AuthResult> {
  const now = Date.now();
  const familyId = family?.id ?? randomUUID();
  const familyCreatedAt = family?.createdAt ?? new Date(now);
  const ttlDays = remember ? config.REFRESH_TOKEN_REMEMBER_DAYS : config.REFRESH_TOKEN_TTL_DAYS;
  const sessionEnd = familyCreatedAt.getTime() + config.SESSION_MAX_DAYS * DAY_MS;
  const expiresAt = new Date(Math.min(now + ttlDays * DAY_MS, sessionEnd));
  if (expiresAt.getTime() <= now) throw sessionExpired();

  const refreshToken = generateRefreshToken();
  await executor.insert(refreshTokens).values({
    userId: user.id,
    familyId,
    tokenHash: hashToken(refreshToken),
    remember,
    userAgent: client.userAgent,
    ip: client.ip,
    familyCreatedAt,
    expiresAt,
  });

  return {
    user: toPublicUser(user),
    accessToken: await signAccessToken(user.id, familyId),
    expiresIn: accessTokenTtlSeconds,
    refreshToken,
    refreshExpiresAt: expiresAt,
  };
}

async function revokeFamily(familyId: string) {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
}

async function recordFailedLogin(userId: string) {
  const next = sql`${users.failedLoginCount} + 1`;
  const max = config.MAX_FAILED_LOGINS;
  await db
    .update(users)
    .set({
      failedLoginCount: sql`case when ${next} >= ${max} then 0 else ${next} end`,
      lockedUntil: sql`case when ${next} >= ${max} then now() + make_interval(mins => ${config.LOCKOUT_MINUTES}) else ${users.lockedUntil} end`,
    })
    .where(eq(users.id, userId));
}

export async function register(input: RegisterInput, client: ClientInfo): Promise<AuthResult> {
  const passwordHash = await argonHash(input.password, ARGON_OPTIONS);
  let user: User | undefined;
  try {
    [user] = await db
      .insert(users)
      .values({ publicId: generatePublicId(), name: input.name, email: input.email, passwordHash })
      .returning();
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new HttpError(409, "An account with this email already exists", "EMAIL_TAKEN");
    }
    throw err;
  }
  if (!user) throw new Error("User insert returned no row");
  return issueSession(db, user, false, client);
}

export async function login(input: LoginInput, client: ClientInfo): Promise<AuthResult> {
  const user = await db.query.users.findFirst({ where: eq(users.email, input.email) });
  if (!user) {
    await argonVerify(await getDummyHash(), input.password);
    throw invalidCredentials();
  }

  const passwordOk = await argonVerify(user.passwordHash, input.password);
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) throw invalidCredentials();
  if (!passwordOk) {
    await recordFailedLogin(user.id);
    throw invalidCredentials();
  }
  if (user.status !== "active") {
    throw new HttpError(403, "Your account has been suspended", "ACCOUNT_SUSPENDED");
  }

  await db
    .update(users)
    .set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(users.id, user.id));

  return issueSession(db, user, input.rememberMe, client);
}

export async function refresh(rawToken: string | undefined, client: ClientInfo): Promise<AuthResult> {
  if (!rawToken) throw sessionExpired();

  const token = await db.query.refreshTokens.findFirst({
    where: eq(refreshTokens.tokenHash, hashToken(rawToken)),
  });
  const now = Date.now();
  if (!token || token.revokedAt || token.expiresAt.getTime() <= now) throw sessionExpired();

  if (token.usedAt) {
    if (now - token.usedAt.getTime() < REFRESH_RACE_GRACE_MS) throw refreshRace();
    await revokeFamily(token.familyId);
    throw sessionExpired();
  }

  const user = await db.query.users.findFirst({ where: eq(users.id, token.userId) });
  if (!user || user.status !== "active") {
    await revokeFamily(token.familyId);
    throw sessionExpired();
  }

  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(refreshTokens)
      .set({ usedAt: new Date(now) })
      .where(
        and(eq(refreshTokens.id, token.id), isNull(refreshTokens.usedAt), isNull(refreshTokens.revokedAt)),
      )
      .returning({ id: refreshTokens.id });
    if (!claimed) throw refreshRace();
    return issueSession(tx, user, token.remember, client, {
      id: token.familyId,
      createdAt: token.familyCreatedAt,
    });
  });
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const token = await db.query.refreshTokens.findFirst({
    where: eq(refreshTokens.tokenHash, hashToken(rawToken)),
    columns: { familyId: true },
  });
  if (token) await revokeFamily(token.familyId);
}

export async function updateProfile(userId: string, input: UpdateProfileInput): Promise<PublicUser> {
  const [user] = await db
    .update(users)
    .set({ name: input.name, phone: input.phone })
    .where(eq(users.id, userId))
    .returning();
  if (!user) throw sessionExpired();
  return toPublicUser(user);
}

/** Changes the password and signs out every session except the current one. */
export async function changePassword(user: User, sessionId: string, input: ChangePasswordInput): Promise<void> {
  // 400 rather than 401: the client treats 401 as an expired session.
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    throw new HttpError(429, "Too many failed attempts, please try again later", "ACCOUNT_LOCKED");
  }
  if (!(await argonVerify(user.passwordHash, input.currentPassword))) {
    await recordFailedLogin(user.id);
    throw new HttpError(400, "Current password is incorrect", "INVALID_CURRENT_PASSWORD");
  }

  const passwordHash = await argonHash(input.newPassword, ARGON_OPTIONS);
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(users)
      .set({ passwordHash, failedLoginCount: 0, lockedUntil: null })
      .where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)))
      .returning({ id: users.id });
    if (!updated) throw new HttpError(409, "Password was just changed, please try again", "PASSWORD_CONFLICT");
    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(refreshTokens.userId, user.id), ne(refreshTokens.familyId, sessionId), isNull(refreshTokens.revokedAt)),
      );
  });
}

export async function getSessionUser(userId: string, sessionId: string): Promise<User | null> {
  const [row] = await db
    .select({ user: users })
    .from(refreshTokens)
    .innerJoin(users, eq(users.id, refreshTokens.userId))
    .where(
      and(
        eq(refreshTokens.familyId, sessionId),
        eq(refreshTokens.userId, userId),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, new Date()),
        eq(users.status, "active"),
      ),
    )
    .limit(1);
  return row?.user ?? null;
}
