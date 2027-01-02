import { getDb } from "@fashionos/db";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { twoFactor } from "better-auth/plugins";
import { allowTry, forgetTries } from "./tries";
import { PASSWORD_MAX, PASSWORD_MIN, personName } from "./validation";

const emailKey = (body: unknown) => `enter:${String((body as { email?: unknown } | undefined)?.email ?? "").trim().toLowerCase()}`;

interface AuthOptions {
  /** Keeps dashboard and admin sessions apart (localhost ports share cookies). */
  app: "dashboard" | "admin";
  /** Where the app is, with the path it lives under, if any. */
  baseURL: string;
  allowSignUp: boolean;
  plugins?: BetterAuthPlugin[];
}

export function createAuth({ app, baseURL, allowSignUp, plugins = [] }: AuthOptions) {
  const { origin, pathname } = new URL(baseURL);
  return betterAuth({
    baseURL: origin,
    basePath: `${pathname.replace(/\/+$/, "")}/api/auth`,
    database: prismaAdapter(getDb(), { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true, disableSignUp: !allowSignUp, minPasswordLength: PASSWORD_MIN, maxPasswordLength: PASSWORD_MAX,
    },
    // The sign-up endpoint can be called directly, so the name is checked here too.
    databaseHooks: {
      user: {
        update: {
          // /update-user is public to any signed-in user, so names are checked here too.
          before: async (user) => {
            if (user.name === undefined) return;
            const name = personName.safeParse(user.name);
            if (!name.success) throw new APIError("BAD_REQUEST", { message: name.error.issues[0]?.message });
            return { data: { ...user, name: name.data } };
          },
        },
        create: {
          before: async (user) => {
            const name = personName.safeParse(user.name);
            if (!name.success) throw new APIError("BAD_REQUEST", { message: name.error.issues[0]?.message });
            return { data: { ...user, name: name.data } };
          },
        },
      },
    },
    hooks: {
      // Guesses are counted for the account or the sign-in being tried, whatever address they come from.
      before: createAuthMiddleware(async (ctx) => {
        const unfinished = /two_factor=([^;]+)/.exec(ctx.headers?.get("cookie") ?? "")?.[1];
        const key = ctx.path === "/sign-in/email" ? emailKey(ctx.body)
          : ctx.path.startsWith("/two-factor/verify") && unfinished ? `code:${unfinished}` : "";
        if (key && !(await allowTry(key, 10, 15))) throw new APIError("TOO_MANY_REQUESTS", { message: "Too many tries. Wait 15 minutes and try again." });
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/email" && ctx.context.newSession) await forgetTries(emailKey(ctx.body));
        // A session signed in with only a password must not survive the account gaining a second step.
        const before = ctx.context.session;
        const after = ctx.context.newSession;
        // Only when a correct code has just turned the second step on.
        if (ctx.path !== "/two-factor/verify-totp" || !after || !before) return;
        if ((before.user as { twoFactorEnabled?: boolean }).twoFactorEnabled) return;
        await getDb().session.deleteMany({ where: { userId: after.user.id, id: { not: after.session.id } } });
      }),
    },
    // Joins: the session and its user in one query, as this runs on every dashboard page and save.
    advanced: { cookiePrefix: `fashionos-${app}`, database: { joins: true } },
    // On in both apps: they share accounts, so neither may skip the second step.
    plugins: [twoFactor({ issuer: "FashionOS" }), ...plugins],
  });
}
