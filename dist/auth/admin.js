import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
export const isAdmin = (user) => config.ADMIN_EMAILS.includes(user.email.toLowerCase());
/** Use after `requireAuth`. */
export async function requireAdmin(request) {
    if (!request.auth || !isAdmin(request.auth.user)) {
        throw new HttpError(403, "Admin access required", "FORBIDDEN");
    }
}
//# sourceMappingURL=admin.js.map