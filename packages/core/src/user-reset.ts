import { createHash, randomBytes, randomUUID } from "node:crypto";
import { getDb, type Prisma } from "@fashionos/db";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { emailReady, sendEmail } from "./email";
import { isId } from "./ids";
import { PlatformError } from "./platform";
import { PASSWORD_MAX, PASSWORD_MIN } from "./validation";

// A new password for a seller or staff member who forgot theirs. It goes to the address they sign in with:
// by itself when email is set up, or sent by FashionOS staff from the admin panel. Server only: import from "@fashionos/core/user-reset".

export const RESET_LINK_HOURS = 24;
const PREFIX = "seller-password:";
// Only a hash is kept, so the database alone cannot open an account.
const identifier = (token: string) => PREFIX + createHash("sha256").update(token).digest("hex");

export class ResetError extends Error {}

const passwordSchema = z.string({ message: "Enter a new password" })
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`).max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters`);

/** Makes a link's secret. Any earlier link for the same person stops working. */
export async function createUserReset(actorId: string, userId: string): Promise<{ token: string; email: string }> {
  if (!isId(actorId) || !isId(userId)) throw new PlatformError("Reload the page and try again");
  return getDb().$transaction(async (tx) => {
    const actor = await tx.user.findUnique({ where: { id: actorId }, select: { isPlatformAdmin: true } });
    if (!actor?.isPlatformAdmin) throw new PlatformError("Only FashionOS staff can do this");
    const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true, isPlatformAdmin: true } });
    if (!user) throw new PlatformError("That person no longer has an account");
    // One admin must not be able to take over another.
    if (user.isPlatformAdmin) throw new PlatformError("A platform admin's password cannot be changed from here");
    await tx.auditLog.create({ data: { actorId, action: "user.password_link", data: { email: user.email } } });
    return { token: await newLink(tx, userId), email: user.email };
  });
}

async function newLink(tx: Prisma.TransactionClient, userId: string) {
  const token = randomBytes(32).toString("base64url");
  await tx.verification.deleteMany({ where: { value: userId, identifier: { startsWith: PREFIX } } });
  await tx.verification.create({ data: { id: randomUUID(), identifier: identifier(token), value: userId, expiresAt: new Date(Date.now() + RESET_LINK_HOURS * 3_600_000) } });
  return token;
}

/** Emails a link to whoever asks, if they have an account. The answer is the same either way, so call it after replying. */
export async function mailUserReset(given: string): Promise<void> {
  const email = given.trim().toLowerCase();
  if (!email || email.length > 254 || !emailReady()) return;
  const user = await getDb().user.findUnique({ where: { email }, select: { id: true, name: true, isPlatformAdmin: true } });
  if (!user || user.isPlatformAdmin) return;
  const token = await getDb().$transaction((tx) => newLink(tx, user.id));
  await sendEmail({
    to: email, subject: "Choose a new FashionOS password",
    lines: [`Hello ${user.name},`, `Use this button to choose a new password. It works once, for ${RESET_LINK_HOURS} hours.`, "If you did not ask for this, ignore it. Your password stays as it is."],
    button: { label: "Choose a new password", url: `${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/reset?link=${token}` },
  });
}

/** Works once, and signs the person out everywhere. Two-step login, if on, is still asked for. */
export async function resetUserPassword(token: unknown, password: unknown): Promise<void> {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) throw new ResetError(parsed.error.issues[0]!.message);
  const where = { identifier: identifier(String(token)), expiresAt: { gt: new Date() } };
  const gone = () => new ResetError("This link has expired or was already used. Ask for a new one.");
  // Looked up before the slow hashing, so made-up links cost little.
  const link = await getDb().verification.findFirst({ where, select: { value: true } });
  if (!link) throw gone();
  const hash = await hashPassword(parsed.data);
  await getDb().$transaction(async (tx) => {
    // Deleting decides who used it, if two tries arrive together.
    if (!(await tx.verification.deleteMany({ where })).count) throw gone();
    const user = await tx.user.findUnique({ where: { id: link.value }, select: { isPlatformAdmin: true } });
    if (!user || user.isPlatformAdmin) throw gone();
    const { count } = await tx.account.updateMany({ where: { userId: link.value, providerId: "credential" }, data: { password: hash } });
    if (!count) throw gone();
    await tx.session.deleteMany({ where: { userId: link.value } });
  });
}
