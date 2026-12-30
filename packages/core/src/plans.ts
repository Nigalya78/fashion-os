import { z } from "zod";

const limitsSchema = z.object({
  products: z.number().int(),
  categories: z.number().int(),
  variantsPerProduct: z.number().int(),
  staffLogins: z.number().int(),
  themes: z.number().int(), // -1 means all
  allPages: z.boolean(),
  versionHistory: z.boolean(),
  whatsapp: z.boolean(),
  fullReports: z.boolean(),
});

export type Limits = z.infer<typeof limitsSchema>;
export type Feature = { [K in keyof Limits]: Limits[K] extends boolean ? K : never }[keyof Limits];
export type CountLimit = Exclude<keyof Limits, Feature>;

export interface PlanSource {
  plan: { limits: unknown };
  planOverrides: unknown;
}

/** The plan's limits with this shop's overrides applied. */
export function getLimits(store: PlanSource): Limits {
  const overrides = limitsSchema.partial().parse(store.planOverrides ?? {});
  // Plan rows written before these two limits existed get the entry-plan values.
  const limits = limitsSchema.parse({ categories: 50, variantsPerProduct: 100, ...(store.plan.limits as object) });
  return { ...limits, ...overrides };
}

export function can(store: PlanSource, feature: Feature): boolean {
  return getLimits(store)[feature];
}

/** What this shop pays a month: a locked founding price until it runs out, else the plan's price. */
export function monthlyPrice(store: { plan: { pricePaise: number }; planOverrides: unknown }, now = new Date()): number {
  const { lockedPricePaise, lockedUntil } = (store.planOverrides ?? {}) as { lockedPricePaise?: number; lockedUntil?: string };
  return typeof lockedPricePaise === "number" && lockedUntil && new Date(lockedUntil) > now ? lockedPricePaise : store.plan.pricePaise;
}

export function hasRoom(store: PlanSource, limit: CountLimit, currentCount: number): boolean {
  const max = getLimits(store)[limit];
  return max === -1 || currentCount < max;
}
