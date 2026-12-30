import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { createClient } from "./client";
import { seedPlans } from "./plans";
import { enableAppRole } from "./role";

function freePort(): Promise<number> {
  return new Promise((done) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });
}

/** A throwaway Postgres with migrations applied, or TEST_DATABASE_ADMIN_URL if given. */
export async function startTestDatabase() {
  const external = process.env.TEST_DATABASE_ADMIN_URL;
  // A role's password belongs to the whole server, so never invent one on a server we did not start.
  const password = external ? process.env.TEST_DATABASE_APP_PASSWORD : randomBytes(16).toString("hex");
  if (!password) throw new Error("Set TEST_DATABASE_APP_PASSWORD to the app_user password of the test server");
  if (external) return { ...(await prepare(external, password)), stop: async () => {} };

  const dir = mkdtempSync(join(tmpdir(), "fashionos-pg-"));
  const port = await freePort();
  const server = new EmbeddedPostgres({
    databaseDir: join(dir, "data"),
    port,
    user: "postgres",
    password: "postgres",
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  const stop = async () => {
    await server.stop();
    rmSync(dir, { recursive: true, force: true });
  };
  try {
    await server.initialise();
    await server.start();
    await server.createDatabase("fashionos_test");
    return { ...(await prepare(`postgresql://postgres:postgres@127.0.0.1:${port}/fashionos_test`, password)), stop };
  } catch (error) {
    await stop().catch(() => {});
    throw error;
  }
}

async function prepare(adminUrl: string, password: string) {
  const url = new URL(adminUrl);
  url.username = "app_user";
  url.password = encodeURIComponent(password);
  const appUrl = url.toString();

  const packageDir = resolve(import.meta.dirname, "..");
  const require = createRequire(join(packageDir, "package.json"));
  const prismaCli = join(dirname(require.resolve("prisma/package.json")), "build/index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: packageDir,
    env: { ...process.env, DATABASE_ADMIN_URL: adminUrl },
    stdio: "pipe",
  });
  await enableAppRole(adminUrl, appUrl);
  const admin = createClient(adminUrl);
  await seedPlans(admin);
  await admin.$disconnect();

  return { adminUrl, appUrl };
}
