import { z } from "zod";

const limitsSchema = z.object({
  products: z.number().int(),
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
  return { ...limitsSchema.parse(store.plan.limits), ...overrides };
}

export function can(store: PlanSource, feature: Feature): boolean {
  return getLimits(store)[feature];
}

export function hasRoom(store: PlanSource, limit: CountLimit, currentCount: number): boolean {
  const max = getLimits(store)[limit];
  return max === -1 || currentCount < max;
}
