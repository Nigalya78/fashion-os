import { formatPaise, parseShipping } from "@fashionos/core";

/** The shop's delivery terms in one line, from its own settings. */
export function deliveryLine(shipping: unknown) {
  const { flatPaise, freeAbovePaise } = parseShipping(shipping);
  if (!flatPaise) return "Free delivery";
  if (freeAbovePaise !== null) return `Free delivery on orders of ${formatPaise(freeAbovePaise)} or more`;
  return `Delivery ${formatPaise(flatPaise)} per order`;
}
