import { z } from "zod";

// Pure rules: no database, safe to import anywhere.
// Sellers choose words, pictures and switches; they never supply HTML or CSS.

export const MAX_BANNERS = 6;

const line = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`).default("");
const date = z.union([z.literal(""), z.iso.date("Choose a date")]).default("");

/** Only pages of the shop itself, so a banner can never send shoppers elsewhere. */
const link = z.string().regex(/^\/(shop(\?offer=1)?|c\/[^/?#\s]{1,100})$/, "Choose where the banner goes").default("/shop");

export const bannerSchema = z.object({
  heading: line(60).refine((v) => v.length > 0, "Write a heading for the banner"),
  text: line(140),
  button: line(24),
  link,
  from: date,
  to: date,
}).refine((b) => !b.from || !b.to || b.from <= b.to, { message: "The last day is before the first day", path: ["to"] });

export type BannerFields = z.infer<typeof bannerSchema>;
export type Banner = BannerFields & { id: string; imageKey: string; active: boolean };

export const homeSections = {
  assurances: "Delivery and payment points",
  categories: "Shop by category",
  bestsellers: "Bestsellers",
  newArrivals: "New arrivals",
  offers: "Products on offer",
  prices: "Shop by price",
  help: "Help by WhatsApp or phone",
  about: "A few words about your shop",
} as const;
export type HomeSection = keyof typeof homeSections;

/** Links a seller can add to the menu, beside Shop, Categories and Contact. */
export const menuLinks = {
  offers: { label: "Offers", href: "/shop?offer=1" },
  about: { label: "About us", href: "/about" },
  track: { label: "Track order", href: "/track" },
} as const;
export type MenuLink = keyof typeof menuLinks;

/** Words a seller may replace, with the longest each can be. Blank means the standard wording; the four points go by the whole point, see homePoints. */
export const homeWords = {
  heroLabel: 40, heroHeading: 60, heroText: 160, heroButton: 24,
  point1Title: 30, point1Text: 70, point2Title: 30, point2Text: 70, point3Title: 30, point3Text: 70, point4Title: 30, point4Text: 70,
  categoriesLabel: 30, categoriesTitle: 50, offersLabel: 30, offersTitle: 50, newLabel: 30, newTitle: 50, aboutLabel: 30, aboutTitle: 50,
} as const;
export type HomeWord = keyof typeof homeWords;
export type HomeWords = Record<HomeWord, string>;

const PRICE_STEPS = [499, 999, 1999, 4999];

/** Round price limits, in rupees, that each hold some of the shop but not all of it. */
export const priceSteps = (cheapestPaise: number, dearestPaise: number) => {
  const steps = PRICE_STEPS.filter((rupees) => rupees * 100 >= cheapestPaise && rupees * 100 < dearestPaise);
  // One box alone is not a choice.
  return steps.length > 1 ? steps : [];
};

/** The four points under the top of the page, as they read until a seller changes them. */
export const standardPoints = (delivery: string, payment = { title: "Cash on delivery", text: "Pay when it arrives" }) => [
  { title: "Delivery", text: delivery },
  payment,
  { title: "Sizes and colours", text: "Sold-out options are marked" },
  { title: "Quick checkout", text: "No account needed" },
];

/** A point the seller has not touched is the standard one; otherwise it is what they typed. */
export const homePoints = (words: HomeWords, delivery: string, payment?: { title: string; text: string }) => standardPoints(delivery, payment).map((standard, i) => {
  const title = words[`point${i + 1}Title` as HomeWord];
  const text = words[`point${i + 1}Text` as HomeWord];
  return title || text ? { title: title || standard.title, text } : standard;
});

export interface Home {
  announcement: string;
  sections: Record<HomeSection, boolean>;
  banners: Banner[];
  words: HomeWords;
  menu: MenuLink[];
}

const storedKey = z.string().regex(/^[\w-]{1,64}\/[a-f0-9]{32}\.webp$/).catch("");

function readWords(value: unknown): HomeWords {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(homeWords).map(([name, max]) => [name, line(max).catch("").parse(raw[name])])) as HomeWords;
}

/** The saved home page, with anything missing or odd left out. */
export function parseHome(value: unknown): Home {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const off = (raw.sections && typeof raw.sections === "object" ? raw.sections : {}) as Record<string, unknown>;
  const banners = (Array.isArray(raw.banners) ? raw.banners : []).flatMap((item): Banner[] => {
    const fields = bannerSchema.safeParse(item);
    const { id, imageKey, active } = (item ?? {}) as Record<string, unknown>;
    if (!fields.success || typeof id !== "string" || !/^[a-z0-9]{8,40}$/.test(id)) return [];
    return [{ ...fields.data, id, imageKey: storedKey.parse(imageKey ?? ""), active: active !== false }];
  });
  return {
    announcement: line(100).catch("").parse(raw.announcement),
    sections: Object.fromEntries(Object.keys(homeSections).map((name) => [name, off[name] !== false])) as Home["sections"],
    banners: banners.slice(0, MAX_BANNERS),
    words: readWords(raw.words),
    menu: (Object.keys(menuLinks) as MenuLink[]).filter((name) => Array.isArray(raw.menu) && raw.menu.includes(name)),
  };
}

/** Today in India, as YYYY-MM-DD. */
export const todayInIndia = (now = new Date()) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

export function bannerState(banner: Banner, today = todayInIndia()): "live" | "hidden" | "upcoming" | "ended" {
  if (!banner.active) return "hidden";
  if (banner.from && today < banner.from) return "upcoming";
  if (banner.to && today > banner.to) return "ended";
  return "live";
}
