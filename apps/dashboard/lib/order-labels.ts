import { NEXT_STATUSES } from "@fashionos/core";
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
export const orderLabel = (o: { status: keyof typeof statusLabels; returnStatus: string; paymentRef: string; paymentMethod: string; paidAt: Date | null; refundRef: string }) =>
  (o.status === "CANCELLED" && o.paymentMethod === "RAZORPAY" && o.paidAt ? (o.refundRef ? "Refunded" : "Refund due") : undefined) ?? returnLabels[o.returnStatus] ?? (o.status === "PENDING_PAYMENT" && o.paymentRef ? "Customer says paid" : statusLabels[o.status]);

/** Where a seller can move an order. Only Razorpay confirms what is paid there. */
export const nextStatuses = ({ status, paymentMethod }: { status: keyof typeof statusLabels; paymentMethod: string }) =>
  NEXT_STATUSES[status].filter((next) => !(next === "CONFIRMED" && paymentMethod === "RAZORPAY"));

/** Asked before a payment is taken as received, because packing follows. */
export const paidQuestion = (number: number, amount: string) => `Have you seen ${amount} for order #${number} in your own account?`;

export const actionLabels = { CONFIRMED: "Payment received", PACKED: "Mark packed", SHIPPED: "Mark shipped", DELIVERED: "Mark delivered", CANCELLED: "Cancel order" } as const;
