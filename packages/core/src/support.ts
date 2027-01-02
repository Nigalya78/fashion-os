import { getDb } from "@fashionos/db";
import { z } from "zod";
import { sendEmail } from "./email";
import { isId } from "./ids";
import { PlatformError, requireStaff } from "./platform";
import { ShopperError } from "./shoppers";
import { findMembership } from "./stores";

// How sellers and FashionOS reach each other: support details, one notice for everybody, and questions with answers.

export interface PlatformSettings { supportPhone: string; supportEmail: string; notice: string }

/** What staff saved. Until they do, the support details come from the server's settings. */
export async function getPlatformSettings(): Promise<PlatformSettings> {
  const saved = await getDb().platformSettings.findUnique({ where: { id: "main" }, select: { supportPhone: true, supportEmail: true, notice: true } });
  if (saved) return saved;
  const phone = process.env.SUPPORT_WHATSAPP ?? "";
  return { supportPhone: /^[6-9]\d{9}$/.test(phone) ? phone : "", supportEmail: process.env.SUPPORT_EMAIL ?? "", notice: "" };
}

const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`).default("");
const contactSchema = z.object({
  supportPhone: z.string().trim().default("").transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|0)(?=\d{10}$)/, "")).refine((v) => !v || /^[6-9]\d{9}$/.test(v), "Enter a 10-digit mobile number"),
  supportEmail: z.union([z.literal(""), z.string().trim().toLowerCase().max(254).pipe(z.email("Enter an email address"))]).default(""),
});
const noticeSchema = z.object({ notice: text(300) });

async function save(actorId: string, action: string, data: Partial<PlatformSettings>) {
  const before = await getPlatformSettings();
  await getDb().$transaction(async (tx) => {
    await requireStaff(tx, actorId);
    await tx.platformSettings.upsert({ where: { id: "main" }, create: { ...before, ...data }, update: data });
    await tx.auditLog.create({ data: { actorId, action, data } });
  });
}

function read<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new PlatformError(parsed.error.issues[0]!.message);
  return parsed.data;
}
export const saveSupportContact = async (actorId: string, input: unknown) => save(actorId, "settings.support", read(contactSchema, input));
export const saveNotice = async (actorId: string, input: unknown) => save(actorId, "settings.notice", read(noticeSchema, input));

// ---------- questions ----------

/** One shop cannot fill the list. */
const MAX_OPEN = 5;

/** Any member may ask, also before the shop has paid. */
export async function askForHelp(userId: string, storeSlug: string, given: unknown) {
  const question = String(given ?? "").trim();
  if (question.length < 5) throw new ShopperError("Write your question");
  if (question.length > 1000) throw new ShopperError("Use at most 1000 characters");
  const membership = await findMembership(userId, storeSlug);
  if (!membership) throw new ShopperError("You cannot change this shop");
  const { storeId, store } = membership;
  await getDb().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${storeId} FOR UPDATE`;
    if ((await tx.helpRequest.count({ where: { storeId, answeredAt: null } })) >= MAX_OPEN) throw new ShopperError("We still have to answer your earlier questions. Please wait for those first.");
    await tx.helpRequest.create({ data: { storeId, userId, question } });
  });
  return { shop: store.name, question };
}

/** Tells staff by email, when that is set up. Call it after replying. */
export async function mailHelpRequest({ shop, question }: { shop: string; question: string }) {
  const { supportEmail } = await getPlatformSettings();
  if (supportEmail) await sendEmail({ to: supportEmail, subject: `${shop} asks for help`, lines: [question], button: { label: "Answer", url: `${process.env.ADMIN_URL ?? "http://localhost:3002"}/requests` } });
}

export const listShopHelp = (storeId: string) => getDb().helpRequest.findMany({ where: { storeId }, orderBy: { createdAt: "desc" }, take: 20 });
export const countOpenHelp = () => getDb().helpRequest.count({ where: { answeredAt: null } });

/** Saving again corrects the answer. The seller sees it in the dashboard, and by email when that is set up. */
export async function answerHelp(actorId: string, requestId: string, given: unknown) {
  const answer = String(given ?? "").trim();
  if (!answer) throw new PlatformError("Write the answer");
  if (answer.length > 2000) throw new PlatformError("Use at most 2000 characters");
  if (!isId(requestId)) throw new PlatformError("Reload the page and try again");
  return getDb().$transaction(async (tx) => {
    await requireStaff(tx, actorId);
    const request = await tx.helpRequest.findUnique({ where: { id: requestId }, select: { storeId: true, question: true, store: { select: { slug: true } }, user: { select: { email: true } } } });
    if (!request) throw new PlatformError("That question no longer exists");
    await tx.helpRequest.update({ where: { id: requestId }, data: { answer, answeredAt: new Date() } });
    await tx.auditLog.create({ data: { actorId, storeId: request.storeId, action: "help.answered" } });
    return { to: request.user?.email, slug: request.store.slug, question: request.question, answer };
  });
}

export async function mailHelpAnswer({ to, slug, question, answer }: Awaited<ReturnType<typeof answerHelp>>) {
  if (to) await sendEmail({ to, subject: "FashionOS answered your question", lines: [`You asked: ${question}`, answer], button: { label: "Open your dashboard", url: `${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/${slug}/help` } });
}
