import { createClient } from "./client";
import { requireEnv } from "./env";
import { seedPlans } from "./plans";

const db = createClient(requireEnv("DATABASE_ADMIN_URL"));
await seedPlans(db);

// Two demo shops, only for a local database, to show subdomain routing.
const host = new URL(requireEnv("DATABASE_ADMIN_URL")).hostname;
if (host === "127.0.0.1" || host === "localhost") {
  const plan = await db.plan.findUniqueOrThrow({ where: { code: "founding" } });
  const demos = [
    { slug: "priya", name: "Priya Boutique", theme: { primaryColor: "#9d174d", backgroundColor: "#fff7fb" } },
    { slug: "meena", name: "Meena Silks", theme: { primaryColor: "#065f46", backgroundColor: "#f4fbf7" } },
  ];
  for (const demo of demos) {
    await db.store.upsert({
      where: { slug: demo.slug },
      create: { ...demo, planId: plan.id },
      update: {},
    });
  }
}
await db.$disconnect();
console.log("Seeded plans");
