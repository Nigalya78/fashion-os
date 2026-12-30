import { createClient } from "./client";
import { requireEnv } from "./env";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) throw new Error("Usage: npm run admin:grant -- <email>");

const db = createClient(requireEnv("DATABASE_ADMIN_URL"));
// Both or neither: there is never an admin without a record of the grant.
await db.$transaction(async (tx) => {
  const user = await tx.user.update({ where: { email }, data: { isPlatformAdmin: true } });
  await tx.auditLog.create({ data: { actorId: user.id, action: "platform_admin.granted" } });
});
await db.$disconnect();
console.log(`${email} is now a platform admin`);
