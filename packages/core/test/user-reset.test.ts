import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "../src/auth";
import { createUserReset, resetUserPassword } from "../src/user-reset";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const auth = createAuth({ app: "dashboard", baseURL: "http://localhost:3001", allowSignUp: true });
const run = Date.now().toString(36);
const email = `forgot-${run}@example.test`;
const staff = `staff-${run}`;
let userId: string;

beforeAll(async () => {
  await admin.user.create({ data: { id: staff, name: "Staff", email: `${staff}@example.test`, isPlatformAdmin: true } });
  userId = (await auth.api.signUpEmail({ body: { email, password: "the-old-password", name: "Seller" } })).user.id;
});
afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

const signIn = (password: string) => auth.api.signInEmail({ body: { email, password } });

describe("a seller who forgot their password", () => {
  it("gets in with a link that works once", async () => {
    await expect(createUserReset(userId, userId)).rejects.toThrow("Only FashionOS staff");
    await expect(createUserReset(staff, staff)).rejects.toThrow("platform admin");
    const first = await createUserReset(staff, userId);
    const { token, email: to } = await createUserReset(staff, userId);
    expect(to).toBe(email);
    // Only a hash is stored, and the earlier link is dead.
    expect(JSON.stringify(await admin.verification.findMany({ where: { value: userId } }))).not.toContain(token);
    await expect(resetUserPassword(first.token, "a-brand-new-password")).rejects.toThrow("expired or was already used");

    await expect(resetUserPassword(token, "short")).rejects.toThrow("at least 10");
    expect(await admin.session.count({ where: { userId } })).toBeGreaterThan(0);
    await resetUserPassword(token, "a-brand-new-password");
    expect(await admin.session.count({ where: { userId } })).toBe(0);
    await expect(signIn("the-old-password")).rejects.toThrow();
    expect((await signIn("a-brand-new-password")).user.id).toBe(userId);
    await expect(resetUserPassword(token, "another-password-1")).rejects.toThrow("expired or was already used");
    expect(await admin.auditLog.count({ where: { actorId: staff, action: "user.password_link" } })).toBe(2);
  });

  it("cannot use a link after a day, or one that was made up", async () => {
    const { token } = await createUserReset(staff, userId);
    await admin.verification.updateMany({ where: { value: userId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(resetUserPassword(token, "a-brand-new-password")).rejects.toThrow("expired");
    for (const bad of ["", undefined, {}, "x".repeat(5000)]) await expect(resetUserPassword(bad, "a-brand-new-password")).rejects.toThrow("expired");
  });
});
