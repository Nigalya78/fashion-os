import { getDb } from "@fashionos/db";
import { describe, expect, it } from "vitest";
import { createAuth } from "../src/auth";
import { allowTry, clearOldTries, forgetTries } from "../src/tries";

describe("tries", () => {
  it("counts tries made at the same moment, for one key only", async () => {
    const key = `test:${crypto.randomUUID()}`;
    const answers = await Promise.all(Array.from({ length: 8 }, () => allowTry(key, 5, 10)));
    expect(answers.filter(Boolean)).toHaveLength(5);
    expect(await allowTry(`${key}:other`, 5, 10)).toBe(true);
    expect(await getDb().try.count({ where: { key: { contains: "test" } } })).toBe(0);
  });

  it("starts again when the time is over, or after getting it right", async () => {
    const key = `test:${crypto.randomUUID()}`;
    await allowTry(key, 1, 10);
    expect(await allowTry(key, 1, 10)).toBe(false);
    await forgetTries(key);
    expect(await allowTry(key, 1, 10)).toBe(true);
    await getDb().try.updateMany({ data: { endsAt: new Date(Date.now() - 1000) } });
    expect(await allowTry(key, 1, 10)).toBe(true);
    await getDb().try.updateMany({ data: { endsAt: new Date(Date.now() - 1000) } });
    await clearOldTries();
    expect(await getDb().try.count()).toBe(0);
  });

  it("stops password guesses for one account, wherever they come from", async () => {
    const auth = createAuth({ app: "dashboard", baseURL: "http://localhost:3001", allowSignUp: true });
    const email = `guess-${crypto.randomUUID()}@example.test`;
    await auth.api.signUpEmail({ body: { email, password: "right-password-1", name: "Guess Test" } });
    const enter = (password: string, from: string) => auth.handler(new Request("http://localhost:3001/api/auth/sign-in/email", {
      method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3001", "x-forwarded-for": from }, body: JSON.stringify({ email, password }),
    })).then((r) => r.status);
    for (let i = 0; i < 9; i++) expect(await enter("wrong-password-1", `10.0.0.${i}`)).toBe(401);
    // Getting it right clears the count.
    expect(await enter("right-password-1", "10.0.0.50")).toBe(200);
    for (let i = 0; i < 10; i++) expect(await enter("wrong-password-1", `10.0.1.${i}`)).toBe(401);
    expect(await enter("wrong-password-1", "10.0.2.1")).toBe(429);
    expect(await enter("right-password-1", "10.0.2.2")).toBe(429);
  }, 30_000);
});
