import { existsSync } from "node:fs";
import { z } from "zod";
if (existsSync(".env"))
    process.loadEnvFile(".env");
const bool = z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true");
const optional = z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined));
const schema = z.object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    HOST: z.string().default("localhost"),
    PORT: z.coerce.number().int().positive().default(4000),
    WEB_ORIGIN: z
        .string()
        .transform((v) => v.split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean))
        .pipe(z.array(z.url()).min(1)),
    DATABASE_URL: z.url(),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
    REFRESH_TOKEN_REMEMBER_DAYS: z.coerce.number().int().positive().default(30),
    SESSION_MAX_DAYS: z.coerce.number().int().positive().default(90),
    COOKIE_SECURE: bool,
    COOKIE_DOMAIN: optional,
    TRUST_PROXY: bool,
    MAX_FAILED_LOGINS: z.coerce.number().int().positive().default(5),
    LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),
    ENCRYPTION_KEY: z
        .string()
        .refine((v) => Buffer.from(v, "base64").length === 32, "ENCRYPTION_KEY must be 32 random bytes, base64 encoded"),
    ADMIN_EMAILS: z
        .string()
        .default("")
        .transform((v) => v
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)),
    UPSTOX_API_KEY: optional,
    UPSTOX_API_SECRET: optional,
    UPSTOX_REDIRECT_URI: optional.pipe(z.url().optional()),
    UPSTOX_ANALYTICS_TOKEN: optional,
    MARKET_DEMO_DATA: bool,
    // Fills the global indicators Upstox does not carry (CBOE VIX, DXY, Nasdaq futures).
    GLOBAL_YAHOO_FALLBACK: z
        .enum(["true", "false"])
        .default("true")
        .transform((v) => v === "true"),
});
const parsed = schema.safeParse(process.env);
if (!parsed.success) {
    console.error("Invalid environment configuration:");
    for (const issue of parsed.error.issues) {
        console.error(`  ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
}
export const config = parsed.data;
export const isProduction = config.NODE_ENV === "production";
//# sourceMappingURL=config.js.map