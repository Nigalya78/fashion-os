import { z } from "zod";

// Pure rules: no database, safe to import anywhere.

export const MAX_LINES = 20;
export const MAX_QUANTITY = 10;

export interface CartLine {
  variantId: string;
  quantity: number;
}

const cartSchema = z.array(z.tuple([z.string().min(1).max(40), z.number().int().min(1).max(MAX_QUANTITY)])).max(MAX_LINES);

/** The cart cookie holds only ids and quantities. Anything odd is an empty cart. */
export function parseCart(value: string | undefined): CartLine[] {
  try {
    return cartSchema.parse(JSON.parse(value ?? "[]")).map(([variantId, quantity]) => ({ variantId, quantity }));
  } catch {
    return [];
  }
}

export function serialiseCart(lines: CartLine[]): string {
  return JSON.stringify(lines.map((l) => [l.variantId, l.quantity]));
}

/** Sets one line's quantity; zero removes it. */
export function setCartLine(lines: CartLine[], variantId: string, quantity: number): CartLine[] {
  const q = Math.min(MAX_QUANTITY, Math.max(0, Math.trunc(quantity) || 0));
  const rest = lines.filter((l) => l.variantId !== variantId);
  if (q === 0) return rest;
  const index = lines.findIndex((l) => l.variantId === variantId);
  if (index === -1) return rest.length >= MAX_LINES ? rest : [...rest, { variantId, quantity: q }];
  return lines.map((l) => (l.variantId === variantId ? { variantId, quantity: q } : l));
}

const shippingSchema = z.object({
  flatPaise: z.number().int().min(0).default(0),
  freeAbovePaise: z.number().int().min(0).nullable().default(null),
  /** Working days until it arrives, when the seller has said. */
  minDays: z.number().int().min(1).max(60).nullable().default(null),
  maxDays: z.number().int().min(1).max(60).nullable().default(null),
  /** Pincodes, or how they start. Empty means everywhere. */
  areas: z.array(z.string().regex(/^[1-9]\d{0,5}$/)).max(200).default([]),
});

export type Shipping = z.infer<typeof shippingSchema>;

export function parseShipping(value: unknown): Shipping {
  const result = shippingSchema.safeParse(value ?? {});
  return result.success ? result.data : shippingSchema.parse({});
}

/** Whether the shop delivers to a pincode. */
export const deliversTo = (shipping: Shipping, pincode: string) => !shipping.areas.length || shipping.areas.some((area) => pincode.startsWith(area));

/** "3 to 5 working days", or blank when the seller has not said. */
export function deliveryDays({ minDays, maxDays }: Shipping): string {
  const [from, to] = [minDays ?? maxDays, maxDays ?? minDays];
  if (!from || !to) return "";
  return from === to ? `${to} working ${to === 1 ? "day" : "days"}` : `${from} to ${to} working days`;
}

export function shippingFor(shipping: Pick<Shipping, "flatPaise" | "freeAbovePaise">, subtotalPaise: number): number {
  return shipping.freeAbovePaise !== null && subtotalPaise >= shipping.freeAbovePaise ? 0 : shipping.flatPaise;
}

/** "Red, M, With blouse": how a combination is named everywhere. */
export const variantLabel = (v: { colour: string; size: string; extra: string }) => [v.colour, v.size, v.extra].filter(Boolean).join(", ");

/** A photo with nothing ticked shows every variant. */
export const photoShows = (ticked: string[], v: { colour: string; extra: string }) =>
  !ticked.length || ticked.includes(v.colour) || ticked.includes(v.extra);

/** How many different looks a product has. Sizes of the same thing do not count. */
export const variantCount = (variants: { colour: string; extra: string }[]) =>
  new Set(variants.map((v) => JSON.stringify([v.colour.toLowerCase(), v.extra.toLowerCase()]))).size;
