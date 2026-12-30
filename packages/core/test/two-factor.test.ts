import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, describe, expect, it } from "vitest";
import { createAuth } from "../src/auth";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const auth = createAuth({ app: "admin", baseURL: "http://localhost:3002", allowSignUp: true });
const email = `two-${Date.now().toString(36)}@example.test`;
const password = "a-long-test-password";

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

/** Headers carrying the cookies a response set. */
const cookies = (response: Headers) =>
  new Headers({ cookie: response.getSetCookie().map((c) => c.split(";")[0]).join("; "), origin: "http://localhost:3002" });

describe("two-step login", () => {
  it("asks for a code after the password, and gives no session without it", async () => {
    const signUp = await auth.api.signUpEmail({ body: { email, password, name: "Admin Person" }, returnHeaders: true });
    const headers = cookies(signUp.headers);
    // Signed in somewhere else with only the password, before the second step existed.
    const older = cookies((await auth.api.signInEmail({ body: { email, password }, returnHeaders: true })).headers);
    expect(await auth.api.getSession({ headers: older })).not.toBeNull();
    const enabled = (await auth.api.enableTwoFactor({ body: { password }, headers })) as { totpURI: string; backupCodes: string[] };
    const flag = async () => (await admin.user.findUniqueOrThrow({ where: { email } })).twoFactorEnabled;
    // Nothing changes until a code proves the app is set up.
    expect(await flag()).toBe(false);

    const { secret } = await admin.twoFactor.findFirstOrThrow({ where: { user: { email } } });
    expect(secret).not.toContain(new URL(enabled.totpURI).searchParams.get("secret"));
    await expect(auth.api.verifyTOTP({ body: { code: "000000" }, headers })).rejects.toThrow();

    const stored = new URL(enabled.totpURI).searchParams.get("secret")!;
    const code = await currentCode(stored);
    await auth.api.verifyTOTP({ body: { code }, headers });
    expect(await flag()).toBe(true);
    expect(await auth.api.getSession({ headers: older })).toBeNull();

    const signIn = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
    expect(signIn.response).toMatchObject({ twoFactorRedirect: true });
    expect(await auth.api.getSession({ headers: cookies(signIn.headers) })).toBeNull();
  });
});

/** The six digits an authenticator app would show for this base32 key. */
async function currentCode(base32: string) {
  const { createHmac } = await import("node:crypto");
  const bits = [...base32.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const offset = hash[hash.length - 1]! & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
