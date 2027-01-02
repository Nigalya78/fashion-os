import { getDb, type Tx } from "./client";

let roleCheck: Promise<void> | undefined;

// A superuser or BYPASSRLS role (Neon's default owner) silently disables isolation,
// so refuse to run shop queries with one.
function assertRlsApplies(): Promise<void> {
  roleCheck ??= getDb()
    .$queryRaw<{ unsafe: boolean }[]>`
      SELECT (rolsuper OR rolbypassrls) AS unsafe FROM pg_roles WHERE rolname = current_user`
    .then((rows) => {
      if (rows[0]?.unsafe !== false) {
        throw new Error("DATABASE_URL uses a role that bypasses row-level security. Use app_user.");
      }
    })
    .catch((error) => {
      roleCheck = undefined;
      throw error;
    });
  return roleCheck;
}

/** Sets the shop for the rest of this transaction. */
export async function setStoreContext(tx: Tx, storeId: string): Promise<void> {
  if (!storeId) throw new Error("storeId is required");
  await tx.$queryRaw`SELECT set_config('app.store_id', ${storeId}, true)`;
}

/**
 * The only way to query shop-owned tables. Take storeId from the host or the
 * logged-in membership, never from a request body. `timeout` is for the rare large save.
 */
export async function withStore<T>(storeId: string, fn: (tx: Tx) => Promise<T>, { timeout }: { timeout?: number } = {}): Promise<T> {
  await assertRlsApplies();
  return getDb().$transaction(async (tx) => {
    await setStoreContext(tx, storeId);
    return fn(tx);
  }, { timeout });
}
