import type { Tone } from "@fashionos/ui";

export const statusLabels = {
  PENDING_PAYMENT: "Waiting for payment",
  CONFIRMED: "New",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
} as const;

export const statusTones: Record<keyof typeof statusLabels, Tone> = {
  PENDING_PAYMENT: "amber",
  CONFIRMED: "brand",
  PACKED: "blue",
  SHIPPED: "blue",
  DELIVERED: "green",
  CANCELLED: "red",
};

export const returnLabels: Record<string, string> = {
  REQUESTED: "Return requested", APPROVED: "Return accepted", DECLINED: "Return declined", RETURNED: "Returned",
};

export const formatDate = (date: Date) =>
  date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

/** What to call an order in the list: an unpaid one says so when the shopper has sent a reference to check. */
export const orderLabel = (o: { status: keyof typeof statusLabels; returnStatus: string; paymentRef: string }) =>
  returnLabels[o.returnStatus] ?? (o.status === "PENDING_PAYMENT" && o.paymentRef ? "Customer says paid" : statusLabels[o.status]);

/** Asked before a payment is taken as received, because packing follows. */
export const paidQuestion = (number: number, amount: string) => `Have you seen ${amount} for order #${number} in your own account?`;

export const actionLabels = { CONFIRMED: "Payment received", PACKED: "Mark packed", SHIPPED: "Mark shipped", DELIVERED: "Mark delivered", CANCELLED: "Cancel order" } as const;
