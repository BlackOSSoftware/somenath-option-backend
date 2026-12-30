import { config } from "../config.js";
import { HttpError, unauthorized } from "../lib/errors.js";
import { requireAuth } from "./guard.js";
import { changePasswordSchema, loginSchema, registerSchema, updateProfileSchema } from "./schemas.js";
import * as auth from "./service.js";
const REFRESH_COOKIE = "nifty_rt";
const REFRESH_COOKIE_PATH = "/api/auth";
const CSRF_HEADER_VALUE = "nifty";
const cookieBase = {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: "strict",
    path: REFRESH_COOKIE_PATH,
    domain: config.COOKIE_DOMAIN,
};
const limit = (max) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });
const clientInfo = (request) => ({
    userAgent: request.headers["user-agent"]?.slice(0, 512),
    ip: request.ip,
});
function assertBrowserOrigin(request) {
    if (request.headers["x-requested-with"] !== CSRF_HEADER_VALUE ||
        !config.WEB_ORIGIN.includes(request.headers.origin ?? "")) {
        throw new HttpError(403, "Request blocked", "CSRF_CHECK_FAILED");
    }
}
function sendSession(reply, result) {
    reply.setCookie(REFRESH_COOKIE, result.refreshToken, {
        ...cookieBase,
        expires: result.refreshExpiresAt,
    });
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn };
}
export async function authRoutes(app) {
    app.post("/register", limit(5), async (request, reply) => {
        assertBrowserOrigin(request);
        const input = registerSchema.parse(request.body);
        const result = await auth.register(input, clientInfo(request));
        reply.code(201);
        return sendSession(reply, result);
    });
    app.post("/login", limit(10), async (request, reply) => {
        assertBrowserOrigin(request);
        const input = loginSchema.parse(request.body);
        return sendSession(reply, await auth.login(input, clientInfo(request)));
    });
    app.post("/refresh", limit(60), async (request, reply) => {
        assertBrowserOrigin(request);
        try {
            return sendSession(reply, await auth.refresh(request.cookies[REFRESH_COOKIE], clientInfo(request)));
        }
        catch (err) {
            if (err instanceof HttpError && err.code === "SESSION_EXPIRED") {
                reply.clearCookie(REFRESH_COOKIE, cookieBase);
            }
            throw err;
        }
    });
    app.post("/logout", limit(30), async (request, reply) => {
        assertBrowserOrigin(request);
        await auth.logout(request.cookies[REFRESH_COOKIE]);
        reply.clearCookie(REFRESH_COOKIE, cookieBase);
        return reply.code(204).send();
    });
    app.get("/me", { preHandler: requireAuth }, async (request) => {
        if (!request.auth)
            throw unauthorized();
        return { user: auth.toPublicUser(request.auth.user) };
    });
    app.patch("/me", { ...limit(20), preHandler: requireAuth }, async (request) => {
        if (!request.auth)
            throw unauthorized();
        const input = updateProfileSchema.parse(request.body);
        return { user: await auth.updateProfile(request.auth.user.id, input) };
    });
    app.post("/change-password", { ...limit(5), preHandler: requireAuth }, async (request, reply) => {
        if (!request.auth)
            throw unauthorized();
        const input = changePasswordSchema.parse(request.body);
        await auth.changePassword(request.auth.user, request.auth.sessionId, input);
        return reply.code(204).send();
    });
}
//# sourceMappingURL=routes.js.map