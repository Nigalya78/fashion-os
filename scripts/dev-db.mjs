// Local Postgres for development. No Docker or system install needed.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const dir = resolve(import.meta.dirname, "../.data/pg");
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  port: 54329,
  user: "postgres",
  password: "postgres",
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

const fresh = !existsSync(resolve(dir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
// Checked every time: an interrupted first run leaves the server set up but without the database.
try {
  await pg.createDatabase("fashionos");
} catch (error) {
  if (error.code !== "42P04") throw error; // already exists
}
console.log("Postgres ready on 127.0.0.1:54329 (Ctrl+C to stop)");

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await pg.stop();
    process.exit(0);
  });
}
setInterval(() => {}, 1 << 30);
