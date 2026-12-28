import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { z, ZodError } from "zod";
import { authRoutes } from "./auth/routes.js";
import { config, isProduction } from "./config.js";
import { HttpError } from "./lib/errors.js";
import { marketRoutes } from "./market/routes.js";
import { upstoxRoutes } from "./upstox/routes.js";
const logger = {
    level: isProduction ? "info" : "debug",
    redact: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
    ...(isProduction ? {} : { transport: { target: "pino-pretty", options: { translateTime: "SYS:HH:MM:ss" } } }),
};
export async function buildApp() {
    const app = Fastify({
        logger,
        trustProxy: config.TRUST_PROXY,
        bodyLimit: 100 * 1024,
    });
    await app.register(helmet, {
        contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
        crossOriginResourcePolicy: { policy: "same-site" },
    });
    await app.register(cors, {
        origin: config.WEB_ORIGIN,
        credentials: true,
        methods: ["GET", "POST", "PATCH", "DELETE"],
        allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
        maxAge: 600,
    });
    await app.register(cookie);
    await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
    app.addHook("onSend", async (_request, reply) => {
        reply.header("cache-control", "no-store");
    });
    app.setErrorHandler((error, request, reply) => {
        if (error instanceof ZodError) {
            return reply.code(400).send({
                error: {
                    code: "VALIDATION_ERROR",
                    message: error.issues[0]?.message ?? "Invalid input",
                    fields: z.flattenError(error).fieldErrors,
                },
            });
        }
        if (error instanceof HttpError) {
            return reply.code(error.statusCode).send({ error: { code: error.code, message: error.message } });
        }
        const status = error.statusCode;
        if (status === 429) {
            return reply
                .code(429)
                .send({ error: { code: "RATE_LIMITED", message: "Too many requests, please try again later" } });
        }
        if (status && status >= 400 && status < 500) {
            return reply.code(status).send({ error: { code: "BAD_REQUEST", message: error.message } });
        }
        request.log.error(error);
        return reply.code(500).send({ error: { code: "INTERNAL_ERROR", message: "Something went wrong" } });
    });
    app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: { code: "NOT_FOUND", message: "Route not found" } }));
    app.get("/api/health", async () => ({ status: "ok" }));
    await app.register(authRoutes, { prefix: "/api/auth" });
    await app.register(marketRoutes, { prefix: "/api/market" });
    await app.register(upstoxRoutes, { prefix: "/api/upstox" });
    return app;
}
//# sourceMappingURL=app.js.map