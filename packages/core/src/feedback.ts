import { withStore, type ReviewStatus } from "@fashionos/db";
import { z } from "zod";
import { isId } from "./ids";
import { ShopperError } from "./shoppers";
import { findMembership } from "./stores";
import { addressSchema, fieldErrors } from "./validation";

// What shoppers write to a shop: reviews of what they bought, and messages.

const LIST = 30;
/** Newest first, a page at a time. `next` is the first one of the next page, so answering or hiding the rest skips nothing. */
const page = (cursor?: string) => ({ orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }], take: LIST + 1, ...(isId(cursor) && { cursor: { id: cursor } }) });
const split = <T extends { id: string }>(rows: T[]) => ({ rows: rows.slice(0, LIST), next: rows[LIST]?.id ?? null });

async function requireSeller(userId: string, storeSlug: string) {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.store.status === "PAUSED") throw new ShopperError("You cannot change this shop");
  return membership.storeId;
}

// ---------- reviews ----------

const reviewSchema = z.object({
  rating: z.coerce.number({ message: "Choose 1 to 5 stars" }).int("Choose 1 to 5 stars").min(1, "Choose 1 to 5 stars").max(5, "Choose 1 to 5 stars"),
  text: z.string().trim().max(1000, "Use at most 1000 characters").default(""),
});

/** The products of a delivered order that have not been reviewed yet. */
export async function reviewableProducts(storeId: string, orderId: string) {
  return withStore(storeId, async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, status: "DELIVERED" },
      select: { items: { select: { title: true, productId: true } }, reviews: { select: { productId: true } } },
    });
    const done = new Set(order?.reviews.map((r) => r.productId));
    const open = new Map<string, string>();
    for (const { title, productId } of order?.items ?? []) if (productId && !done.has(productId)) open.set(productId, title);
    return [...open].map(([productId, title]) => ({ productId, title }));
  });
}

/** The caller has checked that the order is theirs. It is shown once the seller approves it. */
export async function addReview(storeId: string, orderId: string, productId: string, input: unknown) {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) throw new ShopperError(parsed.error.issues[0]!.message, fieldErrors(parsed.error));
  if (!(await reviewableProducts(storeId, orderId)).some((p) => p.productId === productId)) throw new ShopperError("You have already reviewed this");
  await withStore(storeId, async (tx) => {
    const order = await tx.order.findFirstOrThrow({ where: { id: orderId }, select: { shippingAddress: true } });
    // The first name only: reviews are public.
    const name = String((order.shippingAddress as Record<string, unknown>).name ?? "").trim().split(/\s+/u)[0]!.slice(0, 40) || "Customer";
    const { count } = await tx.review.createMany({ data: { storeId, orderId, productId, name, ...parsed.data }, skipDuplicates: true });
    if (!count) throw new ShopperError("You have already reviewed this");
  });
}

export async function productReviews(storeId: string, productId: string) {
  return withStore(storeId, async (tx) => {
    const where = { productId, status: "PUBLISHED" } as const;
    const total = await tx.review.aggregate({ where, _avg: { rating: true }, _count: true });
    const reviews = total._count ? await tx.review.findMany({ where, orderBy: { createdAt: "desc" }, take: 10 }) : [];
    return { reviews, count: total._count, average: Math.round((total._avg.rating ?? 0) * 10) / 10 };
  });
}

/** Stars for product cards: every reviewed product of the shop. */
export async function listRatings(storeId: string) {
  const rows = await withStore(storeId, (tx) => tx.review.groupBy({ by: ["productId"], where: { status: "PUBLISHED" }, _avg: { rating: true }, _count: true }));
  return new Map(rows.map((r) => [r.productId, { average: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count }]));
}

export async function listReviews(storeId: string, status: ReviewStatus, cursor?: string) {
  return split(await withStore(storeId, (tx) => tx.review.findMany({ where: { status }, ...page(cursor), include: { product: { select: { title: true, slug: true } } } })));
}

export async function setReviewStatus(userId: string, storeSlug: string, reviewId: string, status: ReviewStatus) {
  const storeId = await requireSeller(userId, storeSlug);
  if (!isId(reviewId) || !["PUBLISHED", "HIDDEN"].includes(status)) throw new ShopperError("Reload the page and try again");
  await withStore(storeId, (tx) => tx.review.updateMany({ where: { id: reviewId }, data: { status } }));
}

// ---------- messages ----------

const messageSchema = z.object({
  name: addressSchema.shape.name,
  phone: addressSchema.shape.phone,
  message: z.string().trim().min(5, "Write your question").max(1000, "Use at most 1000 characters"),
});
/** Keeps a flood of junk from filling the shop's list. */
const MAX_OPEN_MESSAGES = 500;

export async function sendMessage(storeId: string, input: unknown) {
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success) throw new ShopperError(parsed.error.issues[0]!.message, fieldErrors(parsed.error));
  await withStore(storeId, async (tx) => {
    if ((await tx.contactMessage.count({ where: { isDone: false } })) >= MAX_OPEN_MESSAGES) throw new ShopperError("The shop cannot take more messages here right now. Please call or WhatsApp them.");
    await tx.contactMessage.create({ data: { storeId, ...parsed.data } });
  });
}

export async function listMessages(storeId: string, isDone: boolean, cursor?: string) {
  return split(await withStore(storeId, (tx) => tx.contactMessage.findMany({ where: { isDone }, ...page(cursor) })));
}

export async function setMessageDone(userId: string, storeSlug: string, messageId: string, isDone: boolean) {
  const storeId = await requireSeller(userId, storeSlug);
  if (isId(messageId)) await withStore(storeId, (tx) => tx.contactMessage.updateMany({ where: { id: messageId }, data: { isDone: isDone === true } }));
}

/** What is waiting for the seller, for the numbers in the menu. */
export function countWaiting(storeId: string) {
  return withStore(storeId, async (tx) => ({
    // To pack, and UPI payments to check.
    orders: await tx.order.count({ where: { OR: [{ status: "CONFIRMED" }, { status: "PENDING_PAYMENT", paymentMethod: "UPI" }] } }),
    reviews: await tx.review.count({ where: { status: "PENDING" } }),
    messages: await tx.contactMessage.count({ where: { isDone: false } }),
  }));
}
