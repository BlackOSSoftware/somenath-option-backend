import { hash } from "@node-rs/argon2";
import { eq } from "drizzle-orm";
import { db, sql } from "../src/db/client.js";
import { users } from "../src/db/schema.js";
import { generatePublicId } from "../src/lib/public-id.js";

const ARGON_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

const [email, password, name] = process.argv.slice(2);

if (!email || !password) {
  console.error("Usage: npx tsx scripts/create-admin.ts <email> <password> [name]");
  process.exit(1);
}
if (password.length < 10) {
  console.error("Password must be at least 10 characters");
  process.exit(1);
}

const normalizedEmail = email.trim().toLowerCase();
const existing = await db.query.users.findFirst({ where: eq(users.email, normalizedEmail) });
if (existing) {
  console.log(`User already exists: ${normalizedEmail} (${existing.publicId ?? existing.id})`);
  await sql.end();
  process.exit(0);
}

const passwordHash = await hash(password, ARGON_OPTIONS);
const [user] = await db
  .insert(users)
  .values({ publicId: generatePublicId(), name: name?.trim() || "Admin", email: normalizedEmail, passwordHash })
  .returning();

console.log(`Admin user created:`);
console.log(`  email:    ${user!.email}`);
console.log(`  publicId: ${user!.publicId}`);
console.log(`\nNOTE: isAdmin admin panel ke liye email ko ADMIN_EMAILS env me hona chahiye.`);
await sql.end();
