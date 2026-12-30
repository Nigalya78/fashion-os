import { requireEnv } from "./env";
import { enableAppRole } from "./role";

await enableAppRole(requireEnv("DATABASE_ADMIN_URL"), requireEnv("DATABASE_URL"));
console.log("app_user can now log in");
