import { eq } from "drizzle-orm";
import { db, sql } from "../src/db/client.js";
import { users } from "../src/db/schema.js";
import { generatePublicId } from "../src/lib/public-id.js";

const rows = await db.select({ id: users.id }).from(users);
for (const row of rows) {
  await db.update(users).set({ publicId: generatePublicId() }).where(eq(users.id, row.id));
}
console.log(`Regenerated ${rows.length} user IDs`);
await sql.end();
