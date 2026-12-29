import { createAuth } from "@fashionos/core/auth";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

let instance: ReturnType<typeof createAuth> | undefined;

// Created on first use so that `next build` needs no database.
export function getAuth() {
  instance ??= createAuth({
    app: "dashboard",
    baseURL: process.env.DASHBOARD_URL ?? "http://localhost:3001",
    allowSignUp: true,
    plugins: [nextCookies()],
  });
  return instance;
}

/** Cached per request: a layout and its page share one session lookup. */
export const requireUser = cache(async () => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  return session.user;
});
