import { z } from "zod";
import { formatPaise } from "./money";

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

const days = z.number().int().min(1).max(60).nullable().default(null);
const rateFields = {
  flatPaise: z.number().int().min(0).default(0),
  /** From this much the delivery is free. Null means it never is. */
  freeAbovePaise: z.number().int().min(0).nullable().default(null),
  /** Working days until it arrives, when the seller has said. */
  minDays: days,
  maxDays: days,
};
const areas = z.array(z.string().regex(/^[1-9]\d{0,5}$/));

export const MAX_PLACES = 30;
export const MAX_AREAS = 200;

const shippingSchema = z.object({
  // The charge everywhere that is not in one of the places.
  ...rateFields,
  /** Whether the shop delivers outside its places at all. */
  elsewhere: z.boolean().default(true),
  /** Pincodes, or how they start, that have their own charge. */
  places: z.array(z.object({ name: z.string().min(1).max(40), areas: areas.min(1).max(MAX_AREAS), ...rateFields })).max(MAX_PLACES).default([]),
  /** How "only these pincodes" was saved before there were places. */
  areas: areas.max(MAX_AREAS).default([]),
}).transform(({ areas: only, ...shipping }) => {
  if (!only.length || shipping.places.length) return shipping;
  const { flatPaise, freeAbovePaise, minDays, maxDays } = shipping;
  return { ...shipping, elsewhere: false, places: [{ name: "Delivery area", areas: only, flatPaise, freeAbovePaise, minDays, maxDays }] };
});

export type Shipping = z.infer<typeof shippingSchema>;
export type Rate = Pick<Shipping, "flatPaise" | "freeAbovePaise" | "minDays" | "maxDays">;

export function parseShipping(value: unknown): Shipping {
  const result = shippingSchema.safeParse(value ?? {});
  return result.success ? result.data : shippingSchema.parse({});
}

/** What applies at a pincode, or null where the shop does not deliver. The closest match wins: 641001 before 641 before 6. */
export function rateFor(shipping: Shipping, pincode: string): Rate | null {
  let best: { length: number; rate: Rate } | null = null;
  for (const place of shipping.places) {
    for (const area of place.areas) if (pincode.startsWith(area) && area.length > (best?.length ?? 0)) best = { length: area.length, rate: place };
  }
  return best?.rate ?? (shipping.elsewhere ? shipping : null);
}

/** Every charge the shop has. */
export const allRates = (shipping: Shipping): Rate[] => [...shipping.places, ...(shipping.elsewhere ? [shipping] : [])];

export const isPincode = (value: string) => /^[1-9]\d{5}$/.test(value);

/** What delivery costs for a cart. Without a pincode it is only known when it is the same everywhere. */
export function quoteDelivery(shipping: Shipping, pincode: string, subtotalPaise: number): { paise: number | null; rate: Rate | null; refused: boolean } {
  if (isPincode(pincode)) {
    const rate = rateFor(shipping, pincode);
    return { paise: rate && shippingFor(rate, subtotalPaise), rate, refused: !rate };
  }
  const [first, ...rest] = allRates(shipping);
  const same = first && rest.every((r) => r.flatPaise === first.flatPaise && r.freeAbovePaise === first.freeAbovePaise);
  return same ? { paise: shippingFor(first, subtotalPaise), rate: first, refused: false } : { paise: null, rate: null, refused: false };
}

/** "3 to 5 working days", or blank when the seller has not said. */
export function deliveryDays({ minDays, maxDays }: Pick<Rate, "minDays" | "maxDays">): string {
  const [from, to] = [minDays ?? maxDays, maxDays ?? minDays];
  if (!from || !to) return "";
  return from === to ? `${to} working ${to === 1 ? "day" : "days"}` : `${from} to ${to} working days`;
}

export function shippingFor(rate: Pick<Rate, "flatPaise" | "freeAbovePaise">, subtotalPaise: number): number {
  return rate.freeAbovePaise !== null && subtotalPaise >= rate.freeAbovePaise ? 0 : rate.flatPaise;
}

/** One charge in words: "₹60, free on orders of ₹2,000 or more". */
export function rateText({ flatPaise, freeAbovePaise }: Pick<Rate, "flatPaise" | "freeAbovePaise">): string {
  if (!flatPaise) return "free";
  return formatPaise(flatPaise) + (freeAbovePaise === null ? "" : `, free on orders of ${formatPaise(freeAbovePaise)} or more`);
}

/** "Red, M, With blouse": how a combination is named everywhere. */
export const variantLabel = (v: { colour: string; size: string; extra: string }) => [v.colour, v.size, v.extra].filter(Boolean).join(", ");

/** A photo with nothing ticked shows every variant. */
export const photoShows = (ticked: string[], v: { colour: string; extra: string }) =>
  !ticked.length || ticked.includes(v.colour) || ticked.includes(v.extra);

/** How many different looks a product has. Sizes of the same thing do not count. */
export const variantCount = (variants: { colour: string; extra: string }[]) =>
  new Set(variants.map((v) => JSON.stringify([v.colour.toLowerCase(), v.extra.toLowerCase()]))).size;
