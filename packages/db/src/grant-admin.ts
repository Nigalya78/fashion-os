import { createClient } from "./client";
import { requireEnv } from "./env";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) throw new Error("Usage: npm run admin:grant -- <email>");

const db = createClient(requireEnv("DATABASE_ADMIN_URL"));
const user = await db.user.update({ where: { email }, data: { isPlatformAdmin: true } });
await db.auditLog.create({ data: { actorId: user.id, action: "platform_admin.granted" } });
await db.$disconnect();
console.log(`${email} is now a platform admin`);
