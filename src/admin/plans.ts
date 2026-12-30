import { asc, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { plans, type Plan } from "../db/schema.js";
import { HttpError } from "../lib/errors.js";
import type { CreatePlanInput, UpdatePlanInput } from "./schemas.js";

export type AdminPlan = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  durationDays: number;
  features: string[];
  status: Plan["status"];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

const toAdminPlan = (p: Plan): AdminPlan => ({
  id: p.id,
  title: p.title,
  description: p.description,
  price: p.price,
  durationDays: p.durationDays,
  features: p.features,
  status: p.status,
  sortOrder: p.sortOrder,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
});

const notFound = () => new HttpError(404, "Plan not found", "PLAN_NOT_FOUND");

export async function listPlans(): Promise<AdminPlan[]> {
  const rows = await db.select().from(plans).orderBy(asc(plans.sortOrder), asc(plans.createdAt));
  return rows.map(toAdminPlan);
}

export async function createPlan(input: CreatePlanInput): Promise<AdminPlan> {
  const [plan] = await db
    .insert(plans)
    .values({
      title: input.title,
      description: input.description ?? null,
      price: input.price,
      durationDays: input.durationDays,
      features: input.features,
      sortOrder: input.sortOrder ?? 0,
    })
    .returning();
  if (!plan) throw new Error("Plan insert returned no row");
  return toAdminPlan(plan);
}

export async function updatePlan(id: string, input: UpdatePlanInput): Promise<AdminPlan> {
  const patch: Partial<typeof plans.$inferInsert> = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.price !== undefined) patch.price = input.price;
  if (input.durationDays !== undefined) patch.durationDays = input.durationDays;
  if (input.features !== undefined) patch.features = input.features;
  if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;

  if (Object.keys(patch).length === 0) {
    const existing = await db.query.plans.findFirst({ where: eq(plans.id, id) });
    if (!existing) throw notFound();
    return toAdminPlan(existing);
  }

  const [plan] = await db.update(plans).set(patch).where(eq(plans.id, id)).returning();
  if (!plan) throw notFound();
  return toAdminPlan(plan);
}

export async function setPlanStatus(id: string, status: Plan["status"]): Promise<AdminPlan> {
  const [plan] = await db.update(plans).set({ status }).where(eq(plans.id, id)).returning();
  if (!plan) throw notFound();
  return toAdminPlan(plan);
}

export async function deletePlan(id: string): Promise<void> {
  const [plan] = await db.delete(plans).where(eq(plans.id, id)).returning({ id: plans.id });
  if (!plan) throw notFound();
}
