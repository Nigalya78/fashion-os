// Pure rules: no database, safe to import anywhere.

export interface CouponTerms {
  type: "PERCENT" | "FLAT";
  /** Whole percent, or paise for a flat amount. */
  value: number;
  minOrderPaise: number;
}

/** The saving on the items. Delivery is never discounted, and never below zero. */
export function couponDiscount(coupon: CouponTerms, subtotalPaise: number): number {
  if (subtotalPaise < coupon.minOrderPaise) return 0;
  const off = coupon.type === "PERCENT" ? Math.floor((subtotalPaise * coupon.value) / 100) : coupon.value;
  return Math.min(off, subtotalPaise);
}

/** Codes are typed on phones, so case and spaces do not matter. */
export const normaliseCode = (code: string) => code.replace(/\s+/g, "").toUpperCase().slice(0, 20);
