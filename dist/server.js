import { buildApp } from "./app.js";
import { config } from "./config.js";
import { sql } from "./db/client.js";
import { startSessionWorker } from "./market/session-service.js";
const app = await buildApp();
let stopWorker = () => { };
async function shutdown(signal) {
    app.log.info(`${signal} received, shutting down`);
    stopWorker();
    await app.close();
    await sql.end({ timeout: 5 });
    process.exit(0);
}
process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
try {
    // Every auth query reads this column, so add it even where migrations have not been run.
    await sql `ALTER TABLE users ADD COLUMN IF NOT EXISTS phone text`;
    await app.listen({ host: config.HOST, port: config.PORT });
    stopWorker = startSessionWorker(app.log);
}
catch (err) {
    app.log.error(err);
    await sql.end({ timeout: 5 });
    process.exit(1);
}
//# sourceMappingURL=server.js.map