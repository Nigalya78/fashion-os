import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPendingDomains, cleanDomain, connectDomain, getDomain, removeDomain } from "../src/domains";
import { createStore, findStoreByHost } from "../src/stores";

// A stand-in for api.vercel.com with one project.
const vercel = { names: new Map<string, { redirect?: string; verified: boolean }>(), pointed: new Set<string>(), elsewhere: new Set<string>(), refused: new Set<string>(), down: false };
let server: Server;
const admin = createClient(process.env.TEST_ADMIN_URL!);
const run = Date.now().toString(36);
const [a, b] = [`dom-${run}`, `dob-${run}`];
const ids: Record<string, string> = {};
const apexOf = (name: string) => name.split(".").slice(-2).join(".");

beforeAll(async () => {
  server = createServer((request, response) => {
    let text = "";
    request.on("data", (part) => (text += part)).on("end", () => {
      const send = (status: number, body: unknown) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
      if (vercel.down) return send(503, { error: { message: "down" } });
      const url = new URL(request.url!, "http://x");
      if (request.headers.authorization !== "Bearer t" || url.searchParams.get("teamId") !== "team") return send(403, { error: { message: "no" } });
      const show = (name: string) => ({ name, apexName: apexOf(name), ...vercel.names.get(name), ...(vercel.names.get(name)?.verified === false && { verification: [{ type: "TXT", domain: `_vercel.${apexOf(name)}`, value: "vc-1" }] }) });
      const asked = /^\/v6\/domains\/([^/]+)\/config$/.exec(url.pathname)?.[1];
      if (asked) return send(200, { misconfigured: !vercel.pointed.has(asked), recommendedIPv4: [{ rank: 2, value: ["2.2.2.2"] }, { rank: 1, value: ["1.1.1.1"] }], recommendedCNAME: [{ rank: 1, value: "abc.vercel-dns.com." }] });
      const [, name, verify] = /^\/v(?:9|10)\/projects\/shops\/domains(?:\/([^/]+)(\/verify)?)?$/.exec(url.pathname) ?? [];
      if (!name) {
        const body = JSON.parse(text);
        if (vercel.refused.has(body.name)) return send(400, { error: { message: "not valid" } });
        if (vercel.names.has(body.name) || vercel.elsewhere.has(body.name)) return send(409, { error: { message: "in use" } });
        vercel.names.set(body.name, { redirect: body.redirect, verified: !body.name.startsWith("txt") });
        return send(200, show(body.name));
      }
      if (!vercel.names.has(name)) return send(404, { error: { message: "none" } });
      if (verify) return send(400, { error: { code: "missing_txt_record" } });
      if (request.method === "DELETE") return vercel.names.delete(name), send(200, {});
      send(200, show(name));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  for (const [name, value] of Object.entries({ DOMAINS_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, DOMAINS_VERCEL_TOKEN: "t", DOMAINS_VERCEL_PROJECT: "shops", DOMAINS_VERCEL_TEAM: "team", ROOT_DOMAIN: "fashion.test" })) vi.stubEnv(name, value);
  for (const slug of [a, b]) {
    await admin.user.create({ data: { id: slug, name: "o", email: `${slug}@example.test` } });
    ids[slug] = (await createStore(slug, { name: slug, slug })).id;
  }
  await admin.user.create({ data: { id: `${a}-m`, name: "m", email: `${a}-m@example.test` } });
  await admin.membership.create({ data: { userId: `${a}-m`, storeId: ids[a]!, role: "MANAGER" } });
});
beforeEach(() => void (vercel.down = false));
afterAll(async () => {
  vi.unstubAllEnvs();
  server.close();
  await admin.$disconnect();
  await disconnectDb();
});
const store = (slug: string) => admin.store.findUniqueOrThrow({ where: { id: ids[slug] } });

it("reads what people type", () => {
  expect(["Anjali.in", " https://www.anjali.in/shop?x=1 ", "anjali.in.", "shop.anjali.co.in"].map(cleanDomain)).toEqual(["anjali.in", "www.anjali.in", "anjali.in", "shop.anjali.co.in"]);
  expect(cleanDomain("\u0b85.com")).toMatch(/^xn--/);
  for (const bad of ["", "anjali", "1.2.3.4", "a b.in", "-a.in", "http://[::1]/", "anjali.in:80", "me@anjali.in", "a_b.in", "fashion.test", "x.fashion.test", "x.vercel.app"]) expect(() => cleanDomain(bad), bad).toThrow();
});

describe("connecting", () => {
  const name = `${run}.in`;

  it("is for the owner", async () => {
    await expect(connectDomain(`${a}-m`, a, name)).rejects.toThrow("Only the owner");
    await expect(removeDomain(b, a)).rejects.toThrow("Only the owner");
  });

  it("shows the records, and goes live only when they are right", async () => {
    await connectDomain(a, a, name);
    expect(vercel.names.get(`www.${name}`)?.redirect).toBe(name);
    expect(await getDomain(ids[a]!)).toEqual({ hostname: name, connected: false, setup: { ready: false, records: [{ type: "A", name: "@", value: "1.1.1.1" }, { type: "CNAME", name: "www", value: "abc.vercel-dns.com" }] }, expiresAt: null });
    expect(await findStoreByHost(name, "fashion.test")).toBeNull();
    await expect(connectDomain(a, a, "other.in")).rejects.toThrow("Remove the domain");
    for (const taken of [name, `www.${name}`]) await expect(connectDomain(b, b, taken)).rejects.toThrow("another shop");
    vercel.pointed.add(name);
    expect((await Promise.all([getDomain(ids[a]!), getDomain(ids[a]!)])).every((d) => d?.connected)).toBe(true);
    expect((await store(a)).domain).toBe(name);
    expect((await findStoreByHost(name, "fashion.test"))?.id).toBe(ids[a]);
    expect(await admin.auditLog.count({ where: { storeId: ids[a], action: "domain.connected" } })).toBe(1);
  });

  it("keeps it when Vercel cannot be reached, and frees it for its own shop only", async () => {
    vercel.down = true;
    await expect(removeDomain(a, a)).rejects.toThrow("Could not reach");
    expect((await store(a)).domain).toBe(name);
    vercel.down = false;
    await removeDomain(a, a);
    expect([(await store(a)).domain, vercel.names.size]).toEqual(["", 0]);
    expect(await findStoreByHost(name, "fashion.test")).toBeNull();
    // Its records still lead here, so another shop must not get its visitors.
    await expect(connectDomain(b, b, name)).rejects.toThrow("another shop");
    await expect(connectDomain(b, b, `www.${name}`)).rejects.toThrow("another shop");
    await connectDomain(a, a, name);
    await removeDomain(a, a);
  });
});

it("asks for proof when the name is used elsewhere on Vercel", async () => {
  const name = `txt${run}.in`;
  await connectDomain(b, b, name);
  vercel.pointed.add(name);
  const found = await getDomain(ids[b]!);
  expect(found?.connected).toBe(false);
  expect(found?.setup?.records).toContainEqual({ type: "TXT", name: "_vercel", value: "vc-1" });
  await removeDomain(b, b);
});

it("leaves nothing behind when a name is refused", async () => {
  vercel.elsewhere.add(`busy${run}.in`);
  vercel.refused.add(`bad${run}.in`);
  await expect(connectDomain(b, b, `busy${run}.in`)).rejects.toThrow("already in use");
  await expect(connectDomain(b, b, `bad${run}.in`)).rejects.toThrow("cannot be used");
  vercel.down = true;
  await expect(connectDomain(b, b, `down${run}.in`)).rejects.toThrow("Could not reach");
  expect(await getDomain(ids[b]!)).toBeNull();
});

it("gives up a name nobody finished, and checks the rest every day", async () => {
  const name = `shop.slow${run}.in`;
  await connectDomain(a, a, name);
  expect((await getDomain(ids[a]!))?.setup?.records).toEqual([{ type: "CNAME", name: "shop", value: "abc.vercel-dns.com" }]);
  await expect(connectDomain(b, b, name)).rejects.toThrow("another shop");
  await admin.domain.updateMany({ where: { hostname: name }, data: { createdAt: new Date(Date.now() - 8 * 86_400_000) } });
  await connectDomain(b, b, name);
  vercel.pointed.add(name);
  expect(await checkPendingDomains()).toBeGreaterThan(0);
  expect((await store(b)).domain).toBe(name);
});
