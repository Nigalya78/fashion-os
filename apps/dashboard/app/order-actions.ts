"use server";

import { answerReturn, CatalogueError, connectRazorpay, disconnectRazorpay, findMembership, mailOrder, OrderError, refundOrder, rupeesToPaise, setPayment, setShipping, setTracking, updateOrderStatus, type DeliveryInput, type ReturnAnswer } from "@fashionos/core";
import type { OrderStatus } from "@fashionos/db";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "./catalogue-actions";

async function run(storeSlug: string, work: (userId: string) => Promise<unknown>): Promise<FormState> {
  const user = await requireUser();
  try {
    await work(user.id);
  } catch (error) {
    if (error instanceof OrderError) return { error: error.message, field: error.field };
    throw error;
  }
  revalidatePath(`/${storeSlug}`, "layout");
  return { saved: true };
}

export async function updateStatusAction(storeSlug: string, orderId: string, status: OrderStatus) {
  return run(storeSlug, async (userId) => {
    await updateOrderStatus(userId, storeSlug, orderId, status);
    after(async () => {
      const membership = await findMembership(userId, storeSlug);
      if (membership) await mailOrder(membership.storeId, orderId);
    });
  });
}

export async function setTrackingAction(storeSlug: string, orderId: string, _: FormState, form: FormData) {
  return run(storeSlug, (userId) => setTracking(userId, storeSlug, orderId, String(form.get("courier") ?? ""), String(form.get("trackingCode") ?? "")));
}

export async function answerReturnAction(storeSlug: string, orderId: string, answer: ReturnAnswer) {
  // The browser chooses the answer, so it is checked here.
  if (!["APPROVED", "DECLINED", "RETURNED"].includes(answer)) return { error: "Reload the page and try again" };
  return run(storeSlug, (userId) => answerReturn(userId, storeSlug, orderId, answer));
}

export async function setShippingAction(storeSlug: string, input: DeliveryInput) {
  return run(storeSlug, (userId) => setShipping(userId, storeSlug, input ?? {}));
}

export async function setPaymentAction(storeSlug: string, _: FormState, form: FormData) {
  const input = { cod: form.get("cod") === "on", upiId: String(form.get("upiId") ?? ""), upiName: String(form.get("upiName") ?? "") };
  return run(storeSlug, (userId) => setPayment(userId, storeSlug, input));
}

export async function connectRazorpayAction(storeSlug: string, _: FormState, form: FormData) {
  return run(storeSlug, (userId) => connectRazorpay(userId, storeSlug, { keyId: String(form.get("keyId") ?? ""), keySecret: String(form.get("keySecret") ?? "") }));
}

export async function disconnectRazorpayAction(storeSlug: string) {
  return run(storeSlug, (userId) => disconnectRazorpay(userId, storeSlug));
}

export async function refundAction(storeSlug: string, orderId: string, _: FormState, form: FormData) {
  return run(storeSlug, (userId) => {
    let amount: number;
    try {
      amount = rupeesToPaise(String(form.get("amount") ?? ""));
    } catch (error) {
      throw error instanceof CatalogueError ? new OrderError(error.message, "amount") : error;
    }
    return refundOrder(userId, storeSlug, orderId, amount);
  });
}
