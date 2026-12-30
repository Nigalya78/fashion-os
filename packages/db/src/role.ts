import pg from "pg";

/** Lets app_user (created by the RLS migration) log in with the password in appUrl. */
export async function enableAppRole(adminUrl: string, appUrl: string): Promise<void> {
  const { username, password } = new URL(appUrl);
  if (username !== "app_user") throw new Error("DATABASE_URL must connect as app_user");
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const literal = client.escapeLiteral(decodeURIComponent(password));
    await client.query(`ALTER ROLE app_user WITH LOGIN PASSWORD ${literal}`);
  } finally {
    await client.end();
  }
}
