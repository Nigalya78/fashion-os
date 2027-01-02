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
const areas = z.array(z.string().regex(/^[1-9]\d{0,5}$/));

export const MAX_PLACES = 30;
export const MAX_AREAS = 200;

const shippingSchema = z.object({
  /** The charge everywhere that is not in one of the places. */
  flatPaise: z.number().int().min(0).default(0),
  /** From this much the delivery is free, wherever it goes. Null means it never is. */
  freeAbovePaise: z.number().int().min(0).nullable().default(null),
  /** Working days until an order arrives, when the seller has said. */
  minDays: days,
  maxDays: days,
  /** Whether the shop delivers outside its places at all. */
  elsewhere: z.boolean().default(true),
  /** Pincodes, or how they start, that have their own charge. */
  places: z.array(z.object({ name: z.string().min(1).max(40), areas: areas.min(1).max(MAX_AREAS), flatPaise: z.number().int().min(0) })).max(MAX_PLACES).default([]),
  /** How "only these pincodes" was saved before there were places. */
  areas: areas.max(MAX_AREAS).default([]),
}).transform(({ areas: only, ...shipping }) => {
  if (!only.length || shipping.places.length) return shipping;
  return { ...shipping, elsewhere: false, places: [{ name: "Delivery area", areas: only, flatPaise: shipping.flatPaise }] };
});

export type Shipping = z.infer<typeof shippingSchema>;
export type Rate = Pick<Shipping, "flatPaise" | "freeAbovePaise">;

export function parseShipping(value: unknown): Shipping {
  const result = shippingSchema.safeParse(value ?? {});
  return result.success ? result.data : shippingSchema.parse({});
}

/** What applies at a pincode, or null where the shop does not deliver. The closest match wins: 641001 before 641 before 6. */
export function rateFor(shipping: Shipping, pincode: string): Rate | null {
  let best: { length: number; flatPaise: number } | null = null;
  for (const place of shipping.places) {
    for (const area of place.areas) if (pincode.startsWith(area) && area.length > (best?.length ?? 0)) best = { length: area.length, flatPaise: place.flatPaise };
  }
  if (!best && !shipping.elsewhere) return null;
  return { flatPaise: best?.flatPaise ?? shipping.flatPaise, freeAbovePaise: shipping.freeAbovePaise };
}

/** Every charge the shop has. */
export const allCharges = (shipping: Shipping): number[] => [...new Set([...shipping.places, ...(shipping.elsewhere ? [shipping] : [])].map((p) => p.flatPaise))];

export const isPincode = (value: string) => /^[1-9]\d{5}$/.test(value);

/** What delivery costs for a cart. Without a pincode it is only known when it is the same everywhere. */
export function quoteDelivery(shipping: Shipping, pincode: string, subtotalPaise: number): { paise: number | null; rate: Rate | null; refused: boolean } {
  if (isPincode(pincode)) {
    const rate = rateFor(shipping, pincode);
    return { paise: rate && shippingFor(rate, subtotalPaise), rate, refused: !rate };
  }
  const { freeAbovePaise } = shipping;
  // A large enough order is free wherever it goes.
  const [flatPaise, ...others] = freeAbovePaise !== null && subtotalPaise >= freeAbovePaise ? [0] : allCharges(shipping);
  if (flatPaise === undefined || others.length) return { paise: null, rate: null, refused: false };
  const rate = { flatPaise, freeAbovePaise };
  return { paise: shippingFor(rate, subtotalPaise), rate, refused: false };
}

/** "3 to 5 working days", or blank when the seller has not said. */
export function deliveryDays({ minDays, maxDays }: Pick<Shipping, "minDays" | "maxDays">): string {
  const [from, to] = [minDays ?? maxDays, maxDays ?? minDays];
  if (!from || !to) return "";
  return from === to ? `${to} working ${to === 1 ? "day" : "days"}` : `${from} to ${to} working days`;
}

export function shippingFor(rate: Rate, subtotalPaise: number): number {
  return rate.freeAbovePaise !== null && subtotalPaise >= rate.freeAbovePaise ? 0 : rate.flatPaise;
}

/** One charge in words: "₹60, free on orders of ₹2,000 or more". */
export function rateText({ flatPaise, freeAbovePaise }: Rate): string {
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

// ---------- payment ----------

export const paymentMethods = ["COD", "RAZORPAY", "UPI"] as const;
export type PaymentChoice = (typeof paymentMethods)[number];

/** A UPI ID, like name@bank. */
export const upiPattern = /^[\w.-]{2,200}@[a-z][a-z0-9.]{1,60}$/i;

const paymentSchema = z.object({
  cod: z.boolean().catch(true),
  upiId: z.string().regex(upiPattern).catch(""),
  upiName: z.string().max(60).catch(""),
  /** The public key ID, when the shop has connected Razorpay. */
  razorpay: z.string().regex(/^rzp_(test|live)_\w+$/).catch(""),
});
export type PaymentSettings = z.infer<typeof paymentSchema>;

/** A shop that has not chosen takes cash on delivery. */
export function parsePayment(value: unknown): PaymentSettings {
  const settings = paymentSchema.parse(value && typeof value === "object" ? value : {});
  return settings.cod || settings.upiId || settings.razorpay ? settings : { ...settings, cod: true };
}

/** What a shopper can choose, the usual one first. */
export function paymentChoices(value: unknown): PaymentChoice[] {
  const { cod, upiId, razorpay } = parsePayment(value);
  return [...(cod ? ["COD" as const] : []), ...(razorpay ? ["RAZORPAY" as const] : []), ...(upiId ? ["UPI" as const] : [])];
}

/** How the shop takes payment, as a short title and a line under it. */
export function paymentWords(value: unknown) {
  const choices = paymentChoices(value);
  const online = choices.includes("RAZORPAY");
  if (choices.includes("COD") && choices.length > 1) return { title: `Cash on delivery or ${online ? "online" : "UPI"}`, text: "Pay the way you like" };
  if (online) return { title: "Pay online", text: "UPI, cards and net banking" };
  return choices[0] === "UPI" ? { title: "Pay by UPI", text: "With any UPI app" } : { title: "Cash on delivery", text: "Pay when it arrives" };
}

/** Opens a UPI app with the shop, the amount and the order filled in. Also what the QR code holds. */
export function upiLink({ upiId, upiName }: PaymentSettings, shopName: string, amountPaise: number, orderNumber: number) {
  const fields = { pa: upiId, pn: upiName || shopName, am: (amountPaise / 100).toFixed(2), cu: "INR", tn: `Order ${orderNumber}` };
  // The @ stays as it is: some UPI apps do not read %40.
  return `upi://pay?${Object.entries(fields).map(([k, v]) => `${k}=${encodeURIComponent(v).replace("%40", "@")}`).join("&")}`;
}
