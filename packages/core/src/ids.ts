// Ids from the browser can be anything. Prisma reads a missing id as "no filter" and an
// object as a filter, so check them before they reach a query.
export const isId = (value: unknown): value is string => typeof value === "string" && /^[\w-]{1,64}$/.test(value);
