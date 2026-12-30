"use server";

import { PlatformError, setShopLimits, setShopPlan, setShopStatus } from "@fashionos/core";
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

export async function shopStatusAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => setShopStatus(actorId, storeId, form.get("status"), form.get("reason")));
}

export async function shopPlanAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => setShopPlan(actorId, storeId, form.get("planId")));
}

export async function shopLimitsAction(storeId: string, _: FormState, form: FormData) {
  return run((actorId) => setShopLimits(actorId, storeId, Object.fromEntries(form)));
}
