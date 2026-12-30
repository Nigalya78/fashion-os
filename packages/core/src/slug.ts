import { z } from "zod";

const RESERVED = new Set([
  "www", "app", "admin", "api", "mail", "smtp", "ftp", "cdn", "static", "assets",
  "blog", "help", "support", "status", "dev", "staging", "test", "shop", "store",
  "new", "sign-in", "sign-up", "account", "join", "media",
]);

/** A shop slug is also its subdomain, so it must be a safe DNS label. */
export const storeSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(40, "Use at most 40 characters")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use letters, numbers and single hyphens")
  .refine((slug) => !RESERVED.has(slug), "That address is reserved");
