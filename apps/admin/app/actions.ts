"use server";

import {
  addPlanMonths, addShopNote, answerHelp, correctPerson, createPlan, giveShopTo, holdProduct, refundPlanPayment, setPaidUntil, getDomain, isId, mailHelpAnswer, markDomainBought, PlatformError, refundDomain, removeShopDomain, saveDomainSales, saveNotice, savePlan, saveSupportContact,
  setPlatformAdmin, setUpDomain, settleDomainOrders, setShopIdentity, setShopLimits, setShopPlan, setShopStatus, settlePlanPayments, signOutPerson, turnOffTwoStep,
} from "@fashionos/core";
import { createUserReset } from "@fashionos/core/user-reset";
import type { FormState } from "@fashionos/ui/action-form";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getAuth, requirePlatformAdmin } from "@/lib/auth";

export async function signOutAction() {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/sign-in");
}

async function run(work: (actorId: string) => Promise<void>): Promise<FormState> {
  const admin = await requirePlatformAdmin();
  try {
    await work(admin.id);
  } catch (error) {
    if (error instanceof PlatformError) return { error: error.message };
    throw error;
  }
  revalidatePath("/", "layout");
  return { saved: true };
}

/** Returned once, to be sent to the person's own email. */
export async function passwordLinkAction(userId: string): Promise<{ error?: string; link?: string }> {
  let token = "";
  const result = await run(async (actorId) => {
    token = (await createUserReset(actorId, userId)).token;
  });
  return result.error ? { error: result.error } : { link: `${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/reset?link=${token}` };
}

export async function shopStatusAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => setShopStatus(actorId, storeId, form.get("status"), form.get("reason")));
}

export async function shopPlanAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => setShopPlan(actorId, storeId, form.get("planId")));
}

export async function shopLimitsAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => setShopLimits(actorId, storeId, Object.fromEntries(form)));
}

export async function shopFeeAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => addPlanMonths(actorId, storeId, { months: form.get("months"), amount: form.get("amount"), note: form.get("note") }));
}

export async function shopIdentityAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => setShopIdentity(actorId, storeId, { name: form.get("name"), slug: form.get("slug") }));
}

export async function shopNoteAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => addShopNote(actorId, storeId, form.get("note")));
}

export async function planAction(planId: string, _: FormState, form: FormData) {
  return run((actorId) => savePlan(actorId, planId, Object.fromEntries(form)));
}

/** Asks Razorpay about payments that were started and not finished. */
export async function checkPaymentsAction(storeId: string | undefined): Promise<FormState> {
  return run(async () => {
    if (storeId !== undefined && !isId(storeId)) throw new PlatformError("Reload the page and try again");
    await settlePlanPayments(storeId);
  });
}

export async function checkDomainAction(storeId: string): Promise<FormState> {
  return run(async () => {
    if (!isId(storeId)) throw new PlatformError("Reload the page and try again");
    if (!(await getDomain(storeId))?.connected) throw new PlatformError("Not working yet. The seller still has to add the records, or they need more time.");
  });
}

export async function domainBoughtAction(orderId: string): Promise<FormState> {
  return run((actorId) => markDomainBought(actorId, orderId));
}

export async function setUpDomainAction(orderId: string): Promise<FormState> {
  return run((actorId) => setUpDomain(actorId, orderId));
}

export async function refundDomainAction(orderId: string, _: FormState, form: FormData) {
  return run((actorId) => refundDomain(actorId, orderId, form.get("reason")));
}

export async function domainSalesAction(_: FormState, form: FormData) {
  return run((actorId) => saveDomainSales(actorId, { fee: form.get("fee"), endings: form.get("endings") }));
}

/** Asks Razorpay now instead of waiting for the daily check. */
export async function checkDomainPaymentsAction(): Promise<FormState> {
  return run(async () => void (await settleDomainOrders()));
}

export async function removeDomainAction(storeId: string): Promise<FormState> {
  return run((actorId) => removeShopDomain(actorId, storeId));
}

export async function answerHelpAction(requestId: string, _: FormState, form: FormData) {
  return run(async (actorId) => {
    const answered = await answerHelp(actorId, requestId, form.get("answer"));
    after(() => mailHelpAnswer(answered));
  });
}

export async function supportContactAction(_: FormState, form: FormData) {
  return run((actorId) => saveSupportContact(actorId, Object.fromEntries(form)));
}

export async function noticeAction(_: FormState, form: FormData) {
  return run((actorId) => saveNotice(actorId, Object.fromEntries(form)));
}

export async function signOutPersonAction(userId: string): Promise<FormState> {
  return run((actorId) => signOutPerson(actorId, userId));
}

export async function turnOffTwoStepAction(userId: string): Promise<FormState> {
  return run((actorId) => turnOffTwoStep(actorId, userId));
}

export async function platformAdminAction(userId: string, allowed: boolean): Promise<FormState> {
  return run((actorId) => setPlatformAdmin(actorId, userId, allowed === true));
}

export async function correctPersonAction(userId: string, _: FormState, form: FormData) {
  return run((actorId) => correctPerson(actorId, userId, Object.fromEntries(form)));
}

export async function newPlanAction(_: FormState, form: FormData) {
  return run((actorId) => createPlan(actorId, Object.fromEntries(form)));
}

export async function paidUntilAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => setPaidUntil(actorId, storeId, { day: form.get("day"), reason: form.get("reason") }));
}

export async function refundPaymentAction(paymentId: string, _: FormState, form: FormData) {
  return run((actorId) => refundPlanPayment(actorId, paymentId, form.get("reason")));
}

export async function giveShopAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => giveShopTo(actorId, storeId, { email: form.get("email"), keep: form.get("keep") }));
}

export async function holdProductAction(storeId: string, productId: string, _: FormState, form: FormData) {
  return run((actorId) => holdProduct(actorId, storeId, productId, String(form.get("reason") ?? "")));
}

export async function freeProductAction(storeId: string, productId: string): Promise<FormState> {
  return run((actorId) => holdProduct(actorId, storeId, productId, null));
}
