import { unauthorized } from "../lib/errors.js";
import { getSessionUser } from "./service.js";
import { verifyAccessToken } from "./tokens.js";
export async function requireAuth(request) {
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer "))
        throw unauthorized();
    let claims;
    try {
        claims = await verifyAccessToken(header.slice("Bearer ".length));
    }
    catch {
        throw unauthorized("Access token expired or invalid", "TOKEN_INVALID");
    }
    const user = await getSessionUser(claims.userId, claims.sessionId);
    if (!user)
        throw unauthorized("Session expired, please log in again", "SESSION_EXPIRED");
    request.auth = { user, sessionId: claims.sessionId };
}
//# sourceMappingURL=guard.js.map