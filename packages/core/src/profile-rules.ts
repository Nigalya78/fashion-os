import { z } from "zod";

// Pure rules: no database, safe to import anywhere.

const line = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`).default("");

/** A 10-digit Indian mobile number, or blank. Spaces and +91 are allowed. */
const phone = z.string().default("")
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, ""))
  .pipe(z.string().regex(/^([6-9]\d{9})?$/, "Enter a 10-digit mobile number"));

export const profileSchema = z.object({
  tagline: line(80),
  about: line(1500),
  phone,
  whatsapp: phone,
  email: z.union([z.literal(""), z.email("Enter a valid email address")]).default(""),
  address: line(300),
  /** Just the account name, so the link can only ever go to Instagram. */
  instagram: z.string().trim().default("")
    .transform((v) => v.replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, ""))
    .pipe(z.string().regex(/^[\w.]{0,30}$/, "Enter your Instagram name")),
  returns: line(1500),
  /** Shown above the facts on the delivery page. */
  deliveryNote: line(3000),
  /** In place of the standard text, when given. */
  privacy: line(8000),
  terms: line(8000),
});

export type ProfileFields = z.infer<typeof profileSchema>;
export type Profile = ProfileFields & { logoKey: string; bannerKey: string };

const storedKey = z.string().regex(/^[\w-]{1,64}\/[a-f0-9]{32}\.webp$/).catch("");

/** The saved details, with anything missing or odd left blank. */
export function parseProfile(value: unknown): Profile {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const fields = Object.fromEntries(
    Object.entries(profileSchema.shape).map(([name, schema]) => [name, schema.catch("").parse(raw[name])]),
  ) as ProfileFields;
  return { ...fields, logoKey: storedKey.parse(raw.logoKey ?? ""), bannerKey: storedKey.parse(raw.bannerKey ?? "") };
}

/** Opens a WhatsApp chat with a 10-digit Indian number, with a message ready to send. */
export function whatsappUrl(number: string, message = ""): string {
  return `https://wa.me/91${number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
