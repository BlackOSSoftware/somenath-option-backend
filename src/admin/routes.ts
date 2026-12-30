import type { FastifyInstance, FastifyRequest } from "fastify";
import { requireAuth } from "../auth/guard.js";
import { requireAdmin } from "../auth/admin.js";
import { HttpError } from "../lib/errors.js";
import { config } from "../config.js";
import * as admin from "./service.js";
import * as plans from "./plans.js";
import * as coupons from "./coupons.js";
import {
  createCouponSchema,
  createPlanSchema,
  createUserSchema,
  couponIdParam,
  listUsersQuery,
  planIdParam,
  setCouponStatusSchema,
  setPlanStatusSchema,
  setStatusSchema,
  updateCouponSchema,
  updatePlanSchema,
  updateUserSchema,
  userIdParam,
} from "./schemas.js";

const CSRF_HEADER_VALUE = "nifty";

function assertBrowserOrigin(request: FastifyRequest) {
  if (
    request.headers["x-requested-with"] !== CSRF_HEADER_VALUE ||
    !config.WEB_ORIGIN.includes(request.headers.origin ?? "")
  ) {
    throw new HttpError(403, "Request blocked", "CSRF_CHECK_FAILED");
  }
}

const adminGuard = { preHandler: [requireAuth, requireAdmin] };

export async function adminRoutes(app: FastifyInstance) {
  app.get("/dashboard", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    return { dashboard: await admin.getDashboard() };
  });

  app.get("/users", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    const query = listUsersQuery.parse(request.query);
    return admin.listUsers(query);
  });

  app.get("/users/:id", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    const { id } = userIdParam.parse(request.params);
    return admin.getUserDetail(id);
  });

  app.post("/users", adminGuard, async (request, reply) => {
    assertBrowserOrigin(request);
    const input = createUserSchema.parse(request.body);
    const user = await admin.createUser(input);
    reply.code(201);
    return { user };
  });

  app.patch("/users/:id", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    const { id } = userIdParam.parse(request.params);
    const input = updateUserSchema.parse(request.body);
    return { user: await admin.updateUser(id, input) };
  });

  app.post("/users/:id/status", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    const { id } = userIdParam.parse(request.params);
    const { status } = setStatusSchema.parse(request.body);
    return { user: await admin.setUserStatus(id, status) };
  });

  app.delete("/users/:id", adminGuard, async (request, reply) => {
    assertBrowserOrigin(request);
    const { id } = userIdParam.parse(request.params);
    await admin.deleteUser(id);
    return reply.code(204).send();
  });

  app.get("/plans", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    return { plans: await plans.listPlans() };
  });

  app.post("/plans", adminGuard, async (request, reply) => {
    assertBrowserOrigin(request);
    const input = createPlanSchema.parse(request.body);
    const plan = await plans.createPlan(input);
    reply.code(201);
    return { plan };
  });

  app.patch("/plans/:id", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    const { id } = planIdParam.parse(request.params);
    const input = updatePlanSchema.parse(request.body);
    return { plan: await plans.updatePlan(id, input) };
  });

  app.post("/plans/:id/status", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    const { id } = planIdParam.parse(request.params);
    const { status } = setPlanStatusSchema.parse(request.body);
    return { plan: await plans.setPlanStatus(id, status) };
  });

  app.delete("/plans/:id", adminGuard, async (request, reply) => {
    assertBrowserOrigin(request);
    const { id } = planIdParam.parse(request.params);
    await plans.deletePlan(id);
    return reply.code(204).send();
  });

  app.get("/coupons", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    return { coupons: await coupons.listCoupons() };
  });

  app.post("/coupons", adminGuard, async (request, reply) => {
    assertBrowserOrigin(request);
    const input = createCouponSchema.parse(request.body);
    const coupon = await coupons.createCoupon(input);
    reply.code(201);
    return { coupon };
  });

  app.patch("/coupons/:id", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    const { id } = couponIdParam.parse(request.params);
    const input = updateCouponSchema.parse(request.body);
    return { coupon: await coupons.updateCoupon(id, input) };
  });

  app.post("/coupons/:id/status", adminGuard, async (request) => {
    assertBrowserOrigin(request);
    const { id } = couponIdParam.parse(request.params);
    const { status } = setCouponStatusSchema.parse(request.body);
    return { coupon: await coupons.setCouponStatus(id, status) };
  });

  app.delete("/coupons/:id", adminGuard, async (request, reply) => {
    assertBrowserOrigin(request);
    const { id } = couponIdParam.parse(request.params);
    await coupons.deleteCoupon(id);
    return reply.code(204).send();
  });
}
