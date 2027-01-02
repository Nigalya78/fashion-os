import { allCharges, formatPaise, parseShipping, rateText } from "@fashionos/core";

/** The shop's delivery terms in one line, from its own settings. */
export function deliveryLine(value: unknown) {
  const shipping = parseShipping(value);
  const { freeAbovePaise } = shipping;
  const charges = allCharges(shipping);
  if (charges.length === 1) {
    const flatPaise = charges[0]!;
    if (!flatPaise) return "Free delivery";
    return freeAbovePaise !== null ? `Free delivery on orders of ${formatPaise(freeAbovePaise)} or more` : `Delivery ${formatPaise(flatPaise)} per order`;
  }
  // The charge depends on where: say the best of it, and never more than is true.
  // A place counts as free only if part of it has no dearer place inside.
  const paid = shipping.places.filter((p) => p.flatPaise).flatMap((p) => p.areas);
  const free = shipping.places.filter((p) => !p.flatPaise && p.areas.some((area) => !paid.some((inner) => inner.startsWith(area)))).map((p) => p.name);
  if (free.length) return `Free delivery in ${free.length > 2 ? `${free.slice(0, 2).join(", ")} and more places` : free.join(" and ")}`;
  const least = Math.min(...charges);
  return least ? `Delivery from ${formatPaise(least)}` : "Delivery charge depends on your pincode";
}

/** Every charge in a sentence or two, for the delivery policy. */
export function deliveryTerms(value: unknown) {
  const shipping = parseShipping(value);
  if (!shipping.places.length) return `${deliveryLine(value)}.`;
  const charge = (name: string, flatPaise: number) => `${name}: ${rateText({ flatPaise, freeAbovePaise: null })}.`;
  return [
    ...shipping.places.map((p) => charge(p.name, p.flatPaise)),
    shipping.elsewhere && charge("Everywhere else", shipping.flatPaise),
    shipping.freeAbovePaise !== null && `Delivery is free on orders of ${formatPaise(shipping.freeAbovePaise)} or more.`,
  ].filter(Boolean).join(" ");
}
