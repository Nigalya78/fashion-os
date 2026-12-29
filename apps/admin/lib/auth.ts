import { createAuth } from "@fashionos/core/auth";
import { getDb } from "@fashionos/db";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  instance ??= createAuth({
    app: "admin",
    baseURL: process.env.ADMIN_URL ?? "http://localhost:3002",
    allowSignUp: false,
    plugins: [nextCookies()],
  });
  return instance;
}

/** Call at the top of every admin page and action. */
export async function requirePlatformAdmin() {
  // Awaited first: it stops `next build` here, before anything needs the database.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) redirect("/sign-in");
  const user = await getDb().user.findUnique({ where: { id: session.user.id } });
  if (!user?.isPlatformAdmin) notFound();
  return user;
}
