import type { FastifyInstance } from "fastify";
import { requireAuth } from "../auth/guard.js";
import { getConstituentsSnapshot } from "./constituents-service.js";

export async function marketRoutes(app: FastifyInstance) {
  app.get("/constituents", { preHandler: requireAuth }, () => getConstituentsSnapshot());
}
