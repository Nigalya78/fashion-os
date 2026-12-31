import { withStore } from "@fashionos/db";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { isId } from "./ids";
import { findMembership } from "./stores";
import { addressSchema, fieldErrors, newPasswordSchema, PASSWORD_MAX, signUpSchema } from "./validation";

/** An error whose message is safe to show a shopper or owner. */
export class ShopperError extends Error {
  constructor(message: string, readonly fields?: Record<string, string>) {
    super(message);
  }
}

const SESSION_DAYS = 60;
const RESET_HOURS = 24;
const MAX_SESSIONS = 10;

const derive = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derive(password, salt, 64)).toString("hex")}`;
}

async function matches(password: string, stored: string) {
  const [salt = "", hash = ""] = stored.split(":");
  const wanted = Buffer.from(hash, "hex");
  const given = await derive(password, salt, 64);
  return wanted.length === given.length && timingSafeEqual(wanted, given);
}

// Compared when the number is unknown, so a wrong number takes as long as a wrong password.
const nobody = `${"0".repeat(32)}:${"0".repeat(128)}`;

async function startSession(storeId: string, accountId: string) {
  const token = randomBytes(32).toString("base64url");
  await withStore(storeId, async (tx) => {
    await tx.shopperSession.deleteMany({ where: { accountId, expiresAt: { lte: new Date() } } });
    const old = await tx.shopperSession.findMany({ where: { accountId }, orderBy: { expiresAt: "desc" }, skip: MAX_SESSIONS - 1, select: { tokenHash: true } });
    if (old.length) await tx.shopperSession.deleteMany({ where: { tokenHash: { in: old.map((s) => s.tokenHash) } } });
    await tx.shopperSession.create({ data: { tokenHash: digest(token), storeId, accountId, expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000) } });
  });
  return token;
}

/** Returns the secret for the cookie. */
export async function shopperSignUp(storeId: string, input: unknown): Promise<string> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) throw new ShopperError(parsed.error.issues[0]!.message, fieldErrors(parsed.error));
  const { name, phone, password } = parsed.data;
  const passwordHash = await hashPassword(password);
  const { count } = await withStore(storeId, (tx) => tx.shopperAccount.createMany({ data: { storeId, name, phone, passwordHash }, skipDuplicates: true }));
  if (!count) {
    const message = "This number already has an account. Sign in instead.";
    throw new ShopperError(message, { phone: message });
  }
  const account = await withStore(storeId, (tx) => tx.shopperAccount.findUniqueOrThrow({ where: { storeId_phone: { storeId, phone } }, select: { id: true } }));
  return startSession(storeId, account.id);
}

export async function shopperSignIn(storeId: string, phone: string, password: string): Promise<string> {
  const mobile = addressSchema.shape.phone.safeParse(phone);
  const account = mobile.success
    ? await withStore(storeId, (tx) => tx.shopperAccount.findUnique({ where: { storeId_phone: { storeId, phone: mobile.data } } }))
    : null;
  const right = await matches(password.slice(0, PASSWORD_MAX), account?.passwordHash ?? nobody);
  if (!account || !right) throw new ShopperError("The mobile number or password is not right");
  return startSession(storeId, account.id);
}

export async function findShopper(storeId: string, token: string | undefined) {
  if (!token || token.length > 100) return null;
  const session = await withStore(storeId, (tx) =>
    tx.shopperSession.findFirst({
      where: { tokenHash: digest(token), expiresAt: { gt: new Date() } },
      select: { account: { select: { id: true, name: true, phone: true, address: true } } },
    }));
  return session?.account ?? null;
}

export async function shopperSignOut(storeId: string, token: string) {
  await withStore(storeId, (tx) => tx.shopperSession.deleteMany({ where: { tokenHash: digest(token) } }));
}

export async function saveShopperAddress(storeId: string, accountId: string, input: unknown) {
  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) throw new ShopperError(parsed.error.issues[0]!.message, fieldErrors(parsed.error));
  await withStore(storeId, (tx) => tx.shopperAccount.updateMany({ where: { id: accountId }, data: { address: parsed.data } }));
}

/** Adds an order this browser has already proved is theirs, unless someone has it. */
export async function claimOrder(storeId: string, accountId: string, orderId: string | undefined) {
  if (isId(orderId)) await withStore(storeId, (tx) => tx.order.updateMany({ where: { id: orderId, accountId: null }, data: { accountId } }));
}

export function listShopperOrders(storeId: string, accountId: string) {
  return withStore(storeId, (tx) =>
    tx.order.findMany({ where: { accountId }, orderBy: { number: "desc" }, take: 50, include: { items: { select: { title: true, quantity: true } } } }));
}

export async function ownsOrder(storeId: string, accountId: string, orderId: string) {
  return isId(orderId) && !!(await withStore(storeId, (tx) => tx.order.findFirst({ where: { id: orderId, accountId }, select: { id: true } })));
}

// ---------- forgotten passwords ----------
// There is no email or SMS yet. The seller sends a one-time link to the customer's own number.

export async function createShopperReset(userId: string, storeSlug: string, phone: string): Promise<string> {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role === "STAFF" || membership.store.status === "PAUSED") throw new ShopperError("You cannot do this");
  const token = randomBytes(24).toString("base64url");
  const { count } = await withStore(membership.storeId, (tx) =>
    tx.shopperAccount.updateMany({ where: { phone: String(phone) }, data: { resetHash: digest(token), resetExpiresAt: new Date(Date.now() + RESET_HOURS * 3_600_000) } }));
  if (!count) throw new ShopperError("This customer has no account");
  return token;
}

/** The link works once, and signs out every other device. */
export async function resetShopperPassword(storeId: string, token: string, password: unknown): Promise<string> {
  const parsed = newPasswordSchema.safeParse({ password });
  if (!parsed.success) throw new ShopperError(parsed.error.issues[0]!.message, fieldErrors(parsed.error));
  const passwordHash = await hashPassword(parsed.data.password);
  const accountId = await withStore(storeId, async (tx) => {
    const where = { resetHash: digest(token), resetExpiresAt: { gt: new Date() } };
    const account = await tx.shopperAccount.findFirst({ where, select: { id: true } });
    const { count } = await tx.shopperAccount.updateMany({ where, data: { passwordHash, resetHash: null, resetExpiresAt: null } });
    if (!account || !count) throw new ShopperError("This link has expired or was already used. Ask the shop for a new one.");
    await tx.shopperSession.deleteMany({ where: { accountId: account.id } });
    return account.id;
  });
  return startSession(storeId, accountId);
}
