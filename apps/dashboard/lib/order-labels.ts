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

export const actionLabels = { PACKED: "Mark packed", SHIPPED: "Mark shipped", DELIVERED: "Mark delivered", CANCELLED: "Cancel order" } as const;
