import { hash as argonHash } from "@node-rs/argon2";
import { and, count, desc, eq, gte, ilike, or, sql } from "drizzle-orm";
import { isAdmin } from "../auth/admin.js";
import { db } from "../db/client.js";
import { coupons, plans, refreshTokens, users, type User } from "../db/schema.js";
import { HttpError } from "../lib/errors.js";
import { generatePublicId } from "../lib/public-id.js";
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from "./schemas.js";

const ARGON_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export type AdminUser = {
  id: string;
  publicId: string | null;
  name: string;
  email: string;
  phone: string | null;
  status: User["status"];
  isAdmin: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

const toAdminUser = (u: User): AdminUser => ({
  id: u.id,
  publicId: u.publicId,
  name: u.name,
  email: u.email,
  phone: u.phone,
  status: u.status,
  isAdmin: isAdmin(u),
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  createdAt: u.createdAt.toISOString(),
});

const notFound = () => new HttpError(404, "User not found", "USER_NOT_FOUND");

function isUniqueViolation(err: unknown): boolean {
  const code = (e: unknown) => (e as { code?: unknown } | null)?.code;
  return code(err) === "23505" || code((err as { cause?: unknown } | null)?.cause) === "23505";
}

export async function listUsers(query: ListUsersQuery) {
  const { q, status, page, pageSize } = query;
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (status !== "all") conditions.push(eq(users.status, status));
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern), ilike(users.phone, pattern)));
  }
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, [totalRow], statusRows] = await Promise.all([
    db
      .select()
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(pageSize)
      .offset(offset),
    db.select({ total: count() }).from(users).where(where),
    db.select({ status: users.status, total: count() }).from(users).groupBy(users.status),
  ]);

  const counts = { all: 0, active: 0, suspended: 0, inactive: 0 };
  for (const row of statusRows) {
    counts[row.status] = row.total;
    counts.all += row.total;
  }

  return {
    users: rows.map(toAdminUser),
    total: totalRow?.total ?? 0,
    page,
    pageSize,
    counts,
  };
}

export async function getUserDetail(id: string) {
  const user = await db.query.users.findFirst({ where: eq(users.id, id) });
  if (!user) throw notFound();

  const [sessionStats] = await db
    .select({
      sessions: count(),
      lastActive: sql<Date | null>`max(${refreshTokens.createdAt})`,
    })
    .from(refreshTokens)
    .where(and(eq(refreshTokens.userId, id), sql`${refreshTokens.revokedAt} is null`));

  return {
    user: toAdminUser(user),
    stats: {
      activeSessions: sessionStats?.sessions ?? 0,
      lastSessionAt: sessionStats?.lastActive ? new Date(sessionStats.lastActive).toISOString() : null,
    },
  };
}

export async function createUser(input: CreateUserInput): Promise<AdminUser> {
  const passwordHash = await argonHash(input.password, ARGON_OPTIONS);
  try {
    const [user] = await db
      .insert(users)
      .values({ publicId: generatePublicId(), name: input.name, email: input.email, phone: input.phone, passwordHash })
      .returning();
    if (!user) throw new Error("User insert returned no row");
    return toAdminUser(user);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new HttpError(409, "An account with this email already exists", "EMAIL_TAKEN");
    }
    throw err;
  }
}

export async function updateUser(id: string, input: UpdateUserInput): Promise<AdminUser> {
  const patch: Partial<typeof users.$inferInsert> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.email !== undefined) patch.email = input.email;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (Object.keys(patch).length === 0) {
    const existing = await db.query.users.findFirst({ where: eq(users.id, id) });
    if (!existing) throw notFound();
    return toAdminUser(existing);
  }

  try {
    const [user] = await db.update(users).set(patch).where(eq(users.id, id)).returning();
    if (!user) throw notFound();
    return toAdminUser(user);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new HttpError(409, "An account with this email already exists", "EMAIL_TAKEN");
    }
    throw err;
  }
}

export async function setUserStatus(id: string, status: User["status"]): Promise<AdminUser> {
  const [user] = await db
    .update(users)
    .set({ status, failedLoginCount: 0, lockedUntil: null })
    .where(eq(users.id, id))
    .returning();
  if (!user) throw notFound();

  // Suspending/inactivating signs the user out everywhere.
  if (status !== "active") {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, id), sql`${refreshTokens.revokedAt} is null`));
  }
  return toAdminUser(user);
}

export async function deleteUser(id: string): Promise<void> {
  const [user] = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  if (!user) throw notFound();
}


export type DashboardData = {
  users: { total: number; active: number; suspended: number; inactive: number; newThisWeek: number };
  plans: { total: number; active: number };
  coupons: { total: number; active: number };
  signups: { label: string; count: number }[];
  recentUsers: AdminUser[];
};

export async function getDashboard(): Promise<DashboardData> {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [userRows, planRows, couponRows, recentRows, signupRows] = await Promise.all([
    db.select({ status: users.status, n: count() }).from(users).groupBy(users.status),
    db.select({ status: plans.status, n: count() }).from(plans).groupBy(plans.status),
    db.select({ status: coupons.status, n: count() }).from(coupons).groupBy(coupons.status),
    db.select().from(users).orderBy(desc(users.createdAt)).limit(6),
    db.select({ createdAt: users.createdAt }).from(users).where(gte(users.createdAt, new Date(Date.now() - 14 * 24 * 60 * 60 * 1000))),
  ]);

  const userCounts = { total: 0, active: 0, suspended: 0, inactive: 0 };
  for (const row of userRows) {
    userCounts.total += row.n;
    if (row.status === "active") userCounts.active = row.n;
    else if (row.status === "suspended") userCounts.suspended = row.n;
    else userCounts.inactive = row.n;
  }

  const planCounts = { total: 0, active: 0 };
  for (const row of planRows) {
    planCounts.total += row.n;
    if (row.status === "active") planCounts.active = row.n;
  }

  const couponCounts = { total: 0, active: 0 };
  for (const row of couponRows) {
    couponCounts.total += row.n;
    if (row.status === "active") couponCounts.active = row.n;
  }

  const newThisWeek = signupRows.filter((r) => r.createdAt >= weekAgo).length;

  // Bucket signups per day for the last 14 days (oldest first)
  const buckets = new Map<string, number>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    buckets.set(d.toISOString().slice(0, 10), 0);
  }
  for (const row of signupRows) {
    const key = row.createdAt.toISOString().slice(0, 10);
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  const signups = [...buckets.entries()].map(([date, count]) => ({
    label: new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    count,
  }));

  return {
    users: { ...userCounts, newThisWeek },
    plans: planCounts,
    coupons: couponCounts,
    signups,
    recentUsers: recentRows.map(toAdminUser),
  };
}
