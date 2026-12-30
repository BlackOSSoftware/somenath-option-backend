import { desc, lt } from "drizzle-orm";
import { db } from "../db/client.js";
import { marketSessions } from "../db/schema.js";
import { addDays } from "../lib/market-time.js";
const KEEP_DAYS = 7;
let warned = false;
/** Storage is only a cache: if the table is missing or the database hiccups, live data keeps flowing. */
async function safely(work, log) {
    try {
        return await work();
    }
    catch (err) {
        if (!warned)
            log(`Market session storage unavailable (run npm run db:migrate): ${err instanceof Error ? err.message.slice(0, 120) : err}`);
        warned = true;
        return undefined;
    }
}
export const loadStoredSession = (log) => safely(async () => (await db.select().from(marketSessions).orderBy(desc(marketSessions.date)).limit(1))[0]?.data, log);
export const saveStoredSession = (date, data, log) => safely(async () => {
    const updatedAt = new Date();
    await db.insert(marketSessions).values({ date, data, updatedAt }).onConflictDoUpdate({ target: marketSessions.date, set: { data, updatedAt } });
    await db.delete(marketSessions).where(lt(marketSessions.date, addDays(date, -KEEP_DAYS)));
}, log);
//# sourceMappingURL=session-store.js.map