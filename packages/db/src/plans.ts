import type { PrismaClient } from "./generated/prisma/client";

// Starting values only. Plans live in the database: edit them there, not here.
const plans = [
  { code: "founding", name: "Founding", pricePaise: 49900, isPublic: true,
    limits: { products: 250, categories: 50, variantsPerProduct: 100, staffLogins: 1, photoMb: 1024, themes: 1, allPages: false, versionHistory: false, whatsapp: false, fullReports: false } },
  { code: "starter", name: "Starter", pricePaise: 79900, isPublic: false,
    limits: { products: 250, categories: 50, variantsPerProduct: 100, staffLogins: 1, photoMb: 1024, themes: 1, allPages: false, versionHistory: false, whatsapp: false, fullReports: false } },
  { code: "growth", name: "Growth", pricePaise: 149900, isPublic: false,
    limits: { products: 2000, categories: 100, variantsPerProduct: 200, staffLogins: 3, photoMb: 5120, themes: -1, allPages: true, versionHistory: false, whatsapp: true, fullReports: false } },
  { code: "pro", name: "Pro", pricePaise: 299900, isPublic: false,
    limits: { products: 20000, categories: 200, variantsPerProduct: 300, staffLogins: 10, photoMb: 20480, themes: -1, allPages: true, versionHistory: true, whatsapp: true, fullReports: true } },
];

/** Creates missing plans. Never overwrites a plan you have edited. */
export async function seedPlans(db: PrismaClient): Promise<void> {
  for (const plan of plans) {
    await db.plan.upsert({ where: { code: plan.code }, create: plan, update: {} });
  }
}
