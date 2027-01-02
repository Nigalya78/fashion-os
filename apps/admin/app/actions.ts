"use server";

import { addPlanMonths, PlatformError, setShopLimits, setShopPlan, setShopStatus } from "@fashionos/core";
import { createUserReset } from "@fashionos/core/user-reset";
import type { FormState } from "@fashionos/ui/action-form";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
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
