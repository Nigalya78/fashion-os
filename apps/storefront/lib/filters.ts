import { SORTS } from "@fashionos/core";

export type Query = Partial<Record<"q" | "cursor" | "sort" | "size" | "colour" | "max" | "stock" | "offer", string | string[]>>;

const one = (value: string | string[] | undefined, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** What the address bar asks for, cleaned. Anything odd is ignored. */
export function readFilters(query: Query) {
  const sort = one(query.sort, 20);
  const max = Number(one(query.max, 9));
  return {
    search: one(query.q, 60),
    cursor: one(query.cursor, 40),
    sort: Object.hasOwn(SORTS, sort) && sort !== "new" ? sort : "",
    size: one(query.size, 30),
    colour: one(query.colour, 30),
    // Capped, so a huge number in the address cannot break the money sums.
    max: Number.isInteger(max) && max > 0 ? Math.min(max, 20_000_000) : 0,
    inStock: query.stock === "1",
    onOffer: query.offer === "1",
  };
}

export type Filters = ReturnType<typeof readFilters>;

/** The same view as a query string, without the page position. */
export function filterQuery(f: Filters) {
  return new URLSearchParams({
    ...(f.search && { q: f.search }),
    ...(f.sort && { sort: f.sort }),
    ...(f.size && { size: f.size }),
    ...(f.colour && { colour: f.colour }),
    ...(f.max && { max: String(f.max) }),
    ...(f.inStock && { stock: "1" }),
    ...(f.onOffer && { offer: "1" }),
  });
}
