import { createClient, disconnectDb, withStore } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NotAllowedError, setAppearance } from "../src/appearance";
import { createAuth } from "../src/auth";
import { createStore, findMembership, findStoreByHost, SlugTakenError } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const run = Date.now().toString(36);
let userId: string;
let otherUserId: string;

async function signUp(email: string) {
  process.env.BETTER_AUTH_SECRET ??= "test-only-secret-test-only-secret-123456";
  const auth = createAuth({ app: "dashboard", baseURL: "http://localhost:3001", allowSignUp: true });
  const { user } = await auth.api.signUpEmail({ body: { email, password: "correct-horse-battery", name: "Owner" } });
  return user.id;
}

beforeAll(async () => {
  userId = await signUp(`owner-${run}@example.test`);
  otherUserId = await signUp(`other-${run}@example.test`);
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

describe("signing up and creating a shop", () => {
  const slug = `lakshmi-${run}`;

  it("creates the shop, owner, price lock and home page together", async () => {
    const store = await createStore(userId, { name: "Lakshmi", slug });
    const membership = await findMembership(userId, slug);
    expect(membership?.role).toBe("OWNER");
    expect(membership?.store.plan.code).toBe("founding");
    expect(membership?.store.planOverrides).toMatchObject({ lockedPricePaise: 49900 });
    const pages = await withStore(store.id, (tx) => tx.page.findMany());
    expect(pages.map((p) => p.slug)).toEqual(["home"]);
  });

  it("gives no access to someone who is not a member", async () => {
    expect(await findMembership(otherUserId, slug)).toBeNull();
  });

  it("rejects a taken address", async () => {
    await expect(createStore(otherUserId, { name: "Copy", slug })).rejects.toBeInstanceOf(SlugTakenError);
  });

  it("resolves hosts, serving a custom domain only once verified", async () => {
    const store = await findStoreByHost(`${slug}.localhost:3000`, "localhost");
    expect(store?.name).toBe("Lakshmi");
    const hostname = `${slug}.example`;
    await admin.domain.create({ data: { storeId: store!.id, hostname } });
    expect(await findStoreByHost(hostname, "localhost")).toBeNull();
    await admin.domain.update({ where: { hostname }, data: { status: "VERIFIED" } });
    expect((await findStoreByHost(hostname, "localhost"))?.id).toBe(store!.id);
    expect(await findStoreByHost("nobody.localhost", "localhost")).toBeNull();
  });
});

describe("choosing the shop's look", () => {
  const slug = `look-${run}`;

  it("lets the owner pick a palette and style, and nobody else", async () => {
    userId = await signUp(`look-${run}@example.test`);
    await createStore(userId, { name: "Look", slug });
    await setAppearance(userId, slug, { palette: "royal", style: "classic" });
    const store = await findStoreByHost(`${slug}.localhost`, "localhost");
    expect(store?.theme).toMatchObject({ primaryColor: "#1e3a8a", style: "classic" });

    await expect(setAppearance(otherUserId, slug, { palette: "rose", style: "soft" })).rejects.toBeInstanceOf(NotAllowedError);
    await expect(setAppearance(userId, slug, { palette: "url(x)", style: "soft" })).rejects.toThrow();
  });
});
