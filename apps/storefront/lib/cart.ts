import { parseCart, serialiseCart, type CartLine } from "@fashionos/core";
import { cookies } from "next/headers";

// Cookies are per host, so each shop has its own cart.
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 14,
} as const;

export async function readCart(): Promise<CartLine[]> {
  return parseCart((await cookies()).get("cart")?.value);
}

export async function writeCart(lines: CartLine[]) {
  (await cookies()).set("cart", serialiseCart(lines), cookieOptions);
}
