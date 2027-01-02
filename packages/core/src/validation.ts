import { z } from "zod";

// Form rules shared by the browser and the server. No database imports.

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

/** For the shop address input. The server rules are in slug.ts. */
export const SLUG_PATTERN = "[A-Za-z0-9]+(-[A-Za-z0-9]+)*";
/** Rupees: 1299, 1,299 or 1299.50. */
export const PRICE_PATTERN = "[0-9,]{1,9}([.][0-9]{1,2})?";

const hasLetter = /\p{L}/u;

export const personName = z.string().trim()
  .min(2, "Enter your name").max(80, "Use at most 80 characters for your name")
  .regex(hasLetter, "Enter your name");

const required = (label: string, max: number) =>
  z.string({ message: `Enter your ${label}` }).trim()
    .min(2, `Enter your ${label}`).max(max, `Use at most ${max} characters`);

export const addressSchema = z.object({
  name: required("name", 80).regex(hasLetter, "Enter your name"),
  phone: z.string({ message: "Enter a 10-digit mobile number" })
    .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number")),
  address: required("address", 300).min(5, "Enter your house, street and area"),
  city: required("city or town", 80).regex(hasLetter, "Enter your city or town"),
  state: required("state", 60).regex(hasLetter, "Enter your state"),
  pincode: z.string({ message: "Enter a 6-digit pincode" }).trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit pincode"),
  /** For news about the order, when the shop can send it. */
  email: z.string().trim().toLowerCase().max(254).refine((v) => !v || z.email().safeParse(v).success, "Enter an email such as name@gmail.com, or leave it blank").default(""),
});

/** A shopper's password. Shorter than a seller's: it guards one shop's order history. */
export const SHOPPER_PASSWORD_MIN = 8;
const shopperPassword = z.string({ message: "Enter a password" })
  .min(SHOPPER_PASSWORD_MIN, `Use at least ${SHOPPER_PASSWORD_MIN} characters`).max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters`);

export const signUpSchema = z.object({ name: addressSchema.shape.name, phone: addressSchema.shape.phone, password: shopperPassword });
export const newPasswordSchema = signUpSchema.pick({ password: true });

/** The first message for each field that failed. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}
