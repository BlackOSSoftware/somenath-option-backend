import { asc, eq, inArray } from "drizzle-orm";
import { db } from "../db/client.js";
import { couponPlans, coupons, plans, type Coupon } from "../db/schema.js";
import { HttpError } from "../lib/errors.js";
import type { CreateCouponInput, UpdateCouponInput } from "./schemas.js";

export type AdminCouponPlan = { id: string; title: string };

export type AdminCoupon = {
  id: string;
  code: string;
  description: string | null;
  discountType: Coupon["discountType"];
  discountValue: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  status: Coupon["status"];
  plans: AdminCouponPlan[];
  createdAt: string;
  updatedAt: string;
};

const notFound = () => new HttpError(404, "Coupon not found", "COUPON_NOT_FOUND");

async function planIdsFor(couponIds: string[]): Promise<Map<string, AdminCouponPlan[]>> {
  const map = new Map<string, AdminCouponPlan[]>();
  if (couponIds.length === 0) return map;
  const rows = await db
    .select({ couponId: couponPlans.couponId, id: plans.id, title: plans.title })
    .from(couponPlans)
    .innerJoin(plans, eq(couponPlans.planId, plans.id))
    .where(inArray(couponPlans.couponId, couponIds))
    .orderBy(asc(plans.sortOrder), asc(plans.createdAt));
  for (const row of rows) {
    const list = map.get(row.couponId) ?? [];
    list.push({ id: row.id, title: row.title });
    map.set(row.couponId, list);
  }
  return map;
}

const toAdminCoupon = (c: Coupon, planList: AdminCouponPlan[]): AdminCoupon => ({
  id: c.id,
  code: c.code,
  description: c.description,
  discountType: c.discountType,
  discountValue: c.discountValue,
  maxUses: c.maxUses,
  usedCount: c.usedCount,
  expiresAt: c.expiresAt.toISOString(),
  status: c.status,
  plans: planList,
  createdAt: c.createdAt.toISOString(),
  updatedAt: c.updatedAt.toISOString(),
});

async function setCouponPlans(couponId: string, planIds: string[]) {
  await db.delete(couponPlans).where(eq(couponPlans.couponId, couponId));
  if (planIds.length > 0) {
    await db.insert(couponPlans).values(planIds.map((planId) => ({ couponId, planId })));
  }
}

export async function listCoupons(): Promise<AdminCoupon[]> {
  const rows = await db.select().from(coupons).orderBy(asc(coupons.createdAt));
  const planMap = await planIdsFor(rows.map((r) => r.id));
  return rows.map((c) => toAdminCoupon(c, planMap.get(c.id) ?? []));
}

export async function createCoupon(input: CreateCouponInput): Promise<AdminCoupon> {
  const code = input.code.toUpperCase();
  try {
    const [coupon] = await db
      .insert(coupons)
      .values({
        code,
        description: input.description ?? null,
        discountType: input.discountType,
        discountValue: input.discountValue,
        maxUses: input.maxUses ?? 1,
        expiresAt: input.expiresAt,
      })
      .returning();
    if (!coupon) throw new Error("Coupon insert returned no row");
    if (input.planIds && input.planIds.length > 0) {
      await setCouponPlans(coupon.id, input.planIds);
    }
    const planMap = await planIdsFor([coupon.id]);
    return toAdminCoupon(coupon, planMap.get(coupon.id) ?? []);
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      throw new HttpError(409, "A coupon with this code already exists", "COUPON_CODE_TAKEN");
    }
    throw err;
  }
}

export async function updateCoupon(id: string, input: UpdateCouponInput): Promise<AdminCoupon> {
  const patch: Partial<typeof coupons.$inferInsert> = {};
  if (input.code !== undefined) patch.code = input.code.toUpperCase();
  if (input.description !== undefined) patch.description = input.description;
  if (input.discountType !== undefined) patch.discountType = input.discountType;
  if (input.discountValue !== undefined) patch.discountValue = input.discountValue;
  if (input.maxUses !== undefined) patch.maxUses = input.maxUses;
  if (input.expiresAt !== undefined) patch.expiresAt = input.expiresAt;

  const [existing] = await db.select().from(coupons).where(eq(coupons.id, id));
  if (!existing) throw notFound();

  let coupon = existing;
  if (Object.keys(patch).length > 0) {
    try {
      const [updated] = await db.update(coupons).set(patch).where(eq(coupons.id, id)).returning();
      if (!updated) throw notFound();
      coupon = updated;
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        throw new HttpError(409, "A coupon with this code already exists", "COUPON_CODE_TAKEN");
      }
      throw err;
    }
  }

  if (input.planIds !== undefined) {
    await setCouponPlans(id, input.planIds);
  }

  const planMap = await planIdsFor([id]);
  return toAdminCoupon(coupon, planMap.get(id) ?? []);
}

export async function setCouponStatus(id: string, status: Coupon["status"]): Promise<AdminCoupon> {
  const [coupon] = await db.update(coupons).set({ status }).where(eq(coupons.id, id)).returning();
  if (!coupon) throw notFound();
  const planMap = await planIdsFor([id]);
  return toAdminCoupon(coupon, planMap.get(id) ?? []);
}

export async function deleteCoupon(id: string): Promise<void> {
  const [coupon] = await db.delete(coupons).where(eq(coupons.id, id)).returning({ id: coupons.id });
  if (!coupon) throw notFound();
}
