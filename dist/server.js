import { buildApp } from "./app.js";
import { config } from "./config.js";
import { sql } from "./db/client.js";
const app = await buildApp();
async function shutdown(signal) {
    app.log.info(`${signal} received, shutting down`);
    await app.close();
    await sql.end({ timeout: 5 });
    process.exit(0);
}
process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
try {
    await app.listen({ host: config.HOST, port: config.PORT });
}
catch (err) {
    app.log.error(err);
    await sql.end({ timeout: 5 });
    process.exit(1);
}
//# sourceMappingURL=server.js.map