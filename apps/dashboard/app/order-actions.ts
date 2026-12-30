"use server";

import { OrderError, setShipping, updateOrderStatus } from "@fashionos/core";
import type { OrderStatus } from "@fashionos/db";
import { revalidatePath } from "next/cache";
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
  return run(storeSlug, (userId) => updateOrderStatus(userId, storeSlug, orderId, status));
}

export async function setShippingAction(storeSlug: string, _: FormState, form: FormData) {
  return run(storeSlug, (userId) =>
    setShipping(userId, storeSlug, String(form.get("flat") ?? ""), String(form.get("freeAbove") ?? "")),
  );
}
