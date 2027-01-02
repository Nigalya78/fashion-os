import { getDb, Prisma } from "@fashionos/db";
import { isId } from "./ids";
import { OrderError } from "./orders";
import { PlatformError, requireStaff } from "./platform";
import { findMembership } from "./stores";

// A shop's own domain name. Vercel serves it and makes its certificate; we tell the seller which
// records to add, and use the name only once Vercel says they are right. The free address always works too.

/** How long an unfinished name is kept for the shop that asked for it. */
const HOLD_DAYS = 7;

function access() {
  const { DOMAINS_VERCEL_TOKEN: token, DOMAINS_VERCEL_PROJECT: project, DOMAINS_VERCEL_TEAM: team } = process.env;
  return token && project ? { token, project: encodeURIComponent(project), team } : null;
}
export const domainsReady = () => !!access();

class VercelError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function ask<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const { token, team } = access()!;
  const url = new URL(path, process.env.DOMAINS_API_URL ?? "https://api.vercel.com");
  if (team) url.searchParams.set("teamId", team);
  const response = await fetch(url, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!response) throw new VercelError("Vercel did not answer", 0);
  const answer = await response.json().catch(() => null);
  if (!response.ok) throw new VercelError(String(answer?.error?.message ?? response.status).slice(0, 200), response.status);
  return answer as T;
}

interface ProjectDomain { name: string; apexName: string; verified: boolean; verification?: { type: string; domain: string; value: string }[] }
interface Config { misconfigured: boolean; recommendedIPv4?: { rank: number; value: string[] }[]; recommendedCNAME?: { rank: number; value: string }[] }

const ofProject = (version: string, rest = "") => `/${version}/projects/${access()!.project}/domains${rest}`;
const read = (name: string) => ask<ProjectDomain>(ofProject("v9", `/${name}`));
const config = (name: string) => ask<Config>(`/v6/domains/${name}/config?projectIdOrName=${access()!.project}`);

/** Adds a name to the project, or finds it there already. */
async function add(name: string, redirect?: string): Promise<ProjectDomain> {
  try {
    return await ask<ProjectDomain>(ofProject("v10"), "POST", { name, ...(redirect && { redirect, redirectStatusCode: 308 }) });
  } catch (error) {
    if (error instanceof VercelError && error.status === 409) {
      const here = await read(name).catch(() => null);
      if (here) return here;
    }
    throw error;
  }
}

const drop = (name: string) => ask(ofProject("v9", `/${name}`), "DELETE").catch((error) => {
  if (!(error instanceof VercelError && error.status === 404)) throw error;
});

/** example.com and www.example.com belong together: one is the shop, the other leads to it. */
const twinOf = (name: string, apex: string) => (name === apex ? `www.${apex}` : name === `www.${apex}` ? apex : null);

/** What people type or paste, as a plain name. */
export function cleanDomain(given: string): string {
  const wrong = new OrderError("Enter a domain name you own, such as anjalisilks.in", "domain");
  const text = given.trim().toLowerCase();
  // URL also turns names in Tamil and other scripts into the form DNS uses.
  const address = /^https?:\/\//.test(text) ? text : `https://${text}`;
  if (!text || text.length > 300 || !URL.canParse(address)) throw wrong;
  const { hostname, username, port } = new URL(address);
  const name = hostname.replace(/\.$/, "");
  if (username || port || name.length > 253 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+(xn--[a-z0-9-]{2,59}|[a-z]{2,63})$/.test(name)) throw wrong;
  const root = (process.env.ROOT_DOMAIN ?? "localhost").toLowerCase();
  if ([root, "vercel.app", "localhost"].some((r) => name === r || name.endsWith(`.${r}`))) throw new OrderError("That is not a name of your own. Your free address works already.", "domain");
  return name;
}

/** Any owner's open shop, when domains can be used at all. */
export async function shopForDomain(userId: string, storeSlug: string) {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role !== "OWNER" || membership.store.status !== "ACTIVE") throw new OrderError("Only the owner can change this");
  if (!domainsReady()) throw new OrderError("Using your own domain is not open yet");
  return membership.store;
}

const unreachable = (error: VercelError) => {
  console.error("Could not change a shop's domain:", error.message);
  return new OrderError("Could not reach our domain service. Try again in a few minutes.");
};

export async function connectDomain(userId: string, storeSlug: string, given: string) {
  const store = await shopForDomain(userId, storeSlug);
  const ordered = await getDb().domainOrder.findFirst({ where: { storeId: store.id, renewal: false, status: "PAID" }, select: { hostname: true } });
  if (ordered) throw new OrderError(`We are buying ${ordered.hostname} for you. Wait for that first.`);
  await attachDomain(store.id, cleanDomain(given));
}

/** Adds a name to a shop and to Vercel. The shop uses it once its records are right. */
export async function attachDomain(storeId: string, hostname: string) {
  const db = getDb();
  const taken = new OrderError("That domain is connected to another shop. If it is yours, please contact FashionOS.", "domain");
  // A name that once led to another shop may still have its records, so nobody else can just pick it up.
  const names = [hostname, hostname.replace(/^www\./, ""), `www.${hostname}`];
  const before = await db.auditLog.findFirst({
    where: { action: "domain.connected", storeId: { not: storeId }, OR: names.map((name) => ({ data: { path: ["domain"], equals: name } })) }, select: { id: true },
  });
  if (before) throw taken;
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${storeId} FOR UPDATE`;
      if (await tx.domain.findFirst({ where: { storeId } })) throw new OrderError("Remove the domain you have first");
      await tx.domain.deleteMany({ where: { hostname: { in: names }, status: "PENDING", createdAt: { lt: new Date(Date.now() - HOLD_DAYS * 86_400_000) } } });
      if (await tx.domain.findFirst({ where: { hostname: { in: names } } })) throw taken;
      await tx.domain.create({ data: { storeId, hostname } });
    });
  } catch (error) {
    throw error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? taken : error;
  }
  try {
    const { apexName } = await add(hostname);
    const twin = twinOf(hostname, apexName);
    // Nice to have: without it only the name that was typed works.
    if (twin) await add(twin, hostname).catch((error) => console.error("Could not add the second name:", error instanceof Error ? error.message : error));
  } catch (error) {
    await db.domain.deleteMany({ where: { storeId, hostname, status: "PENDING" } });
    if (!(error instanceof VercelError)) throw error;
    if (error.status === 400 || error.status === 403) throw new OrderError("That domain cannot be used. Check the spelling.", "domain");
    if (error.status === 409) throw new OrderError("That domain is already in use somewhere else on Vercel. Remove it there first.", "domain");
    throw unreachable(error);
  }
}

export interface DnsRecord { type: string; name: string; value: string }
export interface DomainSetup { records: DnsRecord[]; ready: boolean }

/** What Vercel says about a name: whether it works, and the records it needs. */
export async function look(hostname: string): Promise<DomainSetup> {
  let [main, mainConfig] = await Promise.all([read(hostname), config(hostname)]);
  if (!main.verified) {
    // Answers with an error while the record is missing.
    main = { ...main, ...(await ask<ProjectDomain>(ofProject("v9", `/${hostname}/verify`), "POST").catch(() => ({}))) };
  }
  const twin = twinOf(hostname, main.apexName);
  const twinConfig = twin && (await read(twin).then(() => config(twin), () => null));
  const short = (name: string) => (name === main.apexName ? "@" : name.endsWith(`.${main.apexName}`) ? name.slice(0, -(main.apexName.length + 1)) : name);
  const first = <T extends { rank: number }>(list: T[] | undefined) => [...(list ?? [])].sort((a, b) => a.rank - b.rank)[0];
  const record = (name: string, { recommendedIPv4, recommendedCNAME }: Config): DnsRecord[] => {
    const value = name === main.apexName ? first(recommendedIPv4)?.value[0] : first(recommendedCNAME)?.value.replace(/\.$/, "");
    return value ? [{ type: name === main.apexName ? "A" : "CNAME", name: short(name), value }] : [];
  };
  return {
    ready: main.verified && !mainConfig.misconfigured,
    records: [
      ...record(hostname, mainConfig), ...(twin && twinConfig ? record(twin, twinConfig) : []),
      ...(main.verified ? [] : (main.verification ?? []).map((v) => ({ type: v.type, name: short(v.domain), value: v.value }))),
    ],
  };
}

export interface ShopDomain { hostname: string; connected: boolean; setup: DomainSetup | null; /** Only for a name that FashionOS bought. */ expiresAt: Date | null }

/** The shop's domain and, until it works, what is left to do. Starts using it as soon as it works. */
export async function getDomain(storeId: string): Promise<ShopDomain | null> {
  const row = await getDb().domain.findFirst({ where: { storeId } });
  if (!row) return null;
  if (row.status === "VERIFIED" || !domainsReady()) return { hostname: row.hostname, connected: row.status === "VERIFIED", setup: null, expiresAt: row.expiresAt };
  let setup: DomainSetup;
  try {
    setup = await look(row.hostname);
  } catch (error) {
    if (!(error instanceof VercelError)) throw error;
    console.error("Could not check a shop's domain:", error.message);
    return { hostname: row.hostname, connected: false, setup: null, expiresAt: row.expiresAt };
  }
  if (setup.ready) {
    await getDb().$transaction(async (tx) => {
      const { count } = await tx.domain.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "VERIFIED", verifiedAt: new Date() } });
      if (!count) return;
      await tx.store.update({ where: { id: storeId }, data: { domain: row.hostname } });
      await tx.auditLog.create({ data: { storeId, action: "domain.connected", data: { domain: row.hostname } } });
    });
  }
  return { hostname: row.hostname, connected: setup.ready, setup, expiresAt: row.expiresAt };
}

export async function removeDomain(userId: string, storeSlug: string) {
  const { id } = await shopForDomain(userId, storeSlug);
  // It would be paid for and lead nowhere, and only we can connect it again.
  if (await getDb().domain.findFirst({ where: { storeId: id, expiresAt: { not: null } } })) throw new OrderError("We bought this domain for you. Ask us on the Help page if you want to stop using it.");
  await takeOff(id, userId);
}

/** For FashionOS staff, when a seller asks. */
export async function removeShopDomain(actorId: string, storeId: string) {
  if (!isId(storeId)) throw new PlatformError("Reload the page and try again");
  await requireStaff(getDb(), actorId);
  if (!domainsReady()) throw new PlatformError("Own domains are not set up yet");
  try {
    await takeOff(storeId, actorId);
  } catch (error) {
    throw error instanceof OrderError ? new PlatformError(error.message) : error;
  }
}

export async function takeOff(storeId: string, actorId?: string) {
  const row = await getDb().domain.findFirst({ where: { storeId } });
  if (!row) return;
  try {
    const here = await read(row.hostname).catch((error) => {
      if (error instanceof VercelError && error.status === 404) return null;
      throw error;
    });
    const twin = here && twinOf(row.hostname, here.apexName);
    // The one that leads here goes first.
    if (twin) await drop(twin);
    await drop(row.hostname);
  } catch (error) {
    throw error instanceof VercelError ? unreachable(error) : error;
  }
  await getDb().$transaction(async (tx) => {
    await tx.domain.deleteMany({ where: { id: row.id } });
    await tx.store.update({ where: { id: storeId }, data: { domain: "" } });
    await tx.auditLog.create({ data: { actorId, storeId, action: "domain.removed", data: { domain: row.hostname } } });
  });
}

/** Once a day, for sellers who added the records and did not come back. */
export async function checkPendingDomains(): Promise<number> {
  if (!domainsReady()) return 0;
  const rows = await getDb().domain.findMany({ where: { status: "PENDING" }, select: { storeId: true }, orderBy: { createdAt: "desc" }, take: 50 });
  let connected = 0;
  for (const { storeId } of rows) if ((await getDomain(storeId))?.connected) connected++;
  return connected;
}
