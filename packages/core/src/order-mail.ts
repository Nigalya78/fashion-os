import { getDb, withStore } from "@fashionos/db";
import { emailReady, sendEmail, type Email } from "./email";
import { shopUrl } from "./host";
import { formatPaise } from "./money";
import { parseProfile } from "./profile-rules";

/** Tells the shopper, and the seller about a new order, that an order has moved on. Each step is told once. Never throws. */
export async function mailOrder(storeId: string, orderId: string, by: "shopper" | "shop" = "shop"): Promise<void> {
  if (!emailReady()) return;
  try {
    const [store, order] = await Promise.all([
      getDb().store.findUnique({ where: { id: storeId }, select: { name: true, slug: true, domain: true, profile: true, memberships: { where: { role: "OWNER" }, select: { user: { select: { email: true } } }, take: 1 } } }),
      withStore(storeId, (tx) => tx.order.findFirst({ where: { id: orderId }, include: { items: true } })),
    ]);
    if (!store || !order || order.mailedStatus === order.status) return;
    const waiting = order.status === "PENDING_PAYMENT";
    // Somebody still at the payment page is not told anything yet, nor about an order they left unpaid.
    if (waiting && order.paymentMethod !== "UPI") return;
    if (!["PENDING_PAYMENT", "CONFIRMED", "SHIPPED", "CANCELLED"].includes(order.status) || (order.status === "CANCELLED" && !order.mailedStatus)) return;
    // Whoever changes this first sends it, if two come together.
    const claimed = await withStore(storeId, (tx) => tx.order.updateMany({ where: { id: orderId, status: order.status, mailedStatus: order.mailedStatus }, data: { mailedStatus: order.status } }));
    if (!claimed.count) return;

    const to = order.shippingAddress as Record<string, string>;
    const profile = parseProfile(store.profile);
    const items = order.items.map((i) => `${i.quantity} × ${i.title}${i.variantLabel ? ` (${i.variantLabel})` : ""}`).join("\n");
    const total = formatPaise(order.totalPaise);
    const pay = !order.totalPaise ? `${total}, nothing to pay` : order.paymentMethod === "COD" ? `${total}, cash on delivery` : waiting ? `${total}, by UPI` : `${total}, paid`;
    const emails: Email[] = [];

    if (to.email) {
      // The shopper's own name is left out: anyone can type an address and a name that are not theirs.
      const words = {
        PENDING_PAYMENT: [`Your order #${order.number} is waiting for payment`, `Thank you for your order from ${store.name}. It is packed once your UPI payment arrives.`],
        CONFIRMED: order.mailedStatus
          ? [`Payment received for order #${order.number}`, `${store.name} has received your payment and will pack your order.`]
          : [`Your order #${order.number} is confirmed`, `Thank you for your order from ${store.name}.`],
        SHIPPED: [`Your order #${order.number} is on its way`, [`${store.name} has sent your order.`, order.courier && `Courier: ${order.courier}`, order.trackingCode && `Tracking number: ${order.trackingCode}`].filter(Boolean).join("\n")],
        CANCELLED: [`Your order #${order.number} is cancelled`, `Your order from ${store.name} has been cancelled.${order.paidAt ? " The shop will tell you about your money." : ""}`],
      }[order.status as "CONFIRMED"]!;
      emails.push({
        to: to.email, from: store.name, replyTo: profile.email || undefined, subject: words[0]!, lines: [words[1]!, items, `Total: ${pay}`],
        button: { label: "See your order", url: `${shopUrl(store.slug, store.domain)}/track` }, key: `${order.id}-${order.status}-shopper`,
      });
    }
    const owner = store.memberships[0]?.user.email;
    // Not for an older order that only moves on now, such as one from before email was set up.
    const fresh = !order.mailedStatus && (waiting || (order.status === "CONFIRMED" && !(order.paymentMethod === "UPI" && order.paidAt)));
    if (owner && (fresh || (order.status === "CANCELLED" && by === "shopper"))) {
      emails.push({
        to: owner, subject: fresh ? `New order #${order.number}, ${total}` : `Order #${order.number} was cancelled by the customer`,
        lines: [`${to.name}, ${to.phone}\n${to.city} ${to.pincode}`, items, `Total: ${pay}`, ...(fresh && waiting ? ["Check that the payment has reached your UPI app before you pack it."] : [])],
        button: { label: "Open the order", url: `${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/${store.slug}/orders/${order.id}` }, key: `${order.id}-${order.status}-owner`,
      });
    }
    await Promise.all(emails.map(sendEmail));
  } catch (error) {
    console.error(`Could not send the emails of order ${orderId}:`, error instanceof Error ? error.message : error);
  }
}
