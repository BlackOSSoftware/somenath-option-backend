import type { FastifyRequest } from "fastify";
import { config } from "../config.js";
import type { User } from "../db/schema.js";
import { HttpError } from "../lib/errors.js";

export const isAdmin = (user: Pick<User, "email">) => config.ADMIN_EMAILS.includes(user.email.toLowerCase());

/** Use after `requireAuth`. */
export async function requireAdmin(request: FastifyRequest): Promise<void> {
  if (!request.auth || !isAdmin(request.auth.user)) {
    throw new HttpError(403, "Admin access required", "FORBIDDEN");
  }
}
