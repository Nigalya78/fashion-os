import { REMIND_DAYS, type FeeState } from "@fashionos/core";

/** The same four states as feeState, as a question to the database. */
export function feeWhere(state: FeeState, now = Date.now()) {
  const soon = new Date(now + REMIND_DAYS * 86_400_000);
  return { new: { paidUntil: null }, late: { paidUntil: { lte: new Date(now) } }, soon: { paidUntil: { gt: new Date(now), lte: soon } }, paid: { paidUntil: { gt: soon } } }[state];
}
