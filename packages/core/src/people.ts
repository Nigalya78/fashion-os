import { getDb, type Prisma } from "@fashionos/db";
import { isId } from "./ids";
import { PlatformError, requireStaff } from "./platform";

// What FashionOS staff can do for a person who signs in. Every change is recorded.

type Person = { email: string; name: string; isPlatformAdmin: boolean; twoFactorEnabled: boolean };

async function onPerson(actorId: string, userId: string, action: string, work: (tx: Prisma.TransactionClient, person: Person) => Promise<unknown>) {
  if (!isId(userId)) throw new PlatformError("Reload the page and try again");
  await getDb().$transaction(async (tx) => {
    await requireStaff(tx, actorId);
    const person = await tx.user.findUnique({ where: { id: userId }, select: { email: true, name: true, isPlatformAdmin: true, twoFactorEnabled: true } });
    if (!person) throw new PlatformError("That person no longer has an account");
    await work(tx, person);
    await tx.auditLog.create({ data: { actorId, action, data: { email: person.email } } });
  });
}

/** A lost phone, or a computer that should not be signed in any more. */
export const signOutPerson = (actorId: string, userId: string) =>
  onPerson(actorId, userId, "user.signed_out", (tx) => tx.session.deleteMany({ where: { userId } }));

/** For a seller who lost their phone and their backup codes. They still need their password. */
export const turnOffTwoStep = (actorId: string, userId: string) =>
  onPerson(actorId, userId, "user.two_step_off", async (tx, person) => {
    // One admin must not be able to weaken another's account.
    if (person.isPlatformAdmin) throw new PlatformError("A platform admin always needs two-step login");
    if (!person.twoFactorEnabled) throw new PlatformError("Two-step login is already off");
    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } });
    await tx.session.deleteMany({ where: { userId } });
  });

export const setPlatformAdmin = (actorId: string, userId: string, allowed: boolean) =>
  onPerson(actorId, userId, allowed ? "platform_admin.granted" : "platform_admin.removed", async (tx, person) => {
    if (actorId === userId) throw new PlatformError("Another admin has to change your own access");
    if (person.isPlatformAdmin === allowed) throw new PlatformError("Nothing was changed");
    // The app itself may not change this. The function checks the admin again.
    await tx.$executeRaw`SELECT admin_set_admin(${actorId}, ${userId}, ${allowed})`;
  });
