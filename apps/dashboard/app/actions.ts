"use server";

import { billingReady, createStore, newStoreSchema, NotAllowedError, rateLimiter, setAppearance, ShopLimitError, SlugTakenError } from "@fashionos/core";
import { mailUserReset, ResetError, resetUserPassword } from "@fashionos/core/user-reset";
import { themeChoiceSchema } from "@fashionos/themes";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getAuth, requireUser } from "@/lib/auth";

type StoreFormState = { error: string; field?: string; values?: { name: string; slug: string } };

export async function createStoreAction(_previous: StoreFormState, form: FormData): Promise<StoreFormState> {
  const user = await requireUser();
  // Sent back so a rejected form keeps what was typed.
  const values = { name: String(form.get("name") ?? ""), slug: String(form.get("slug") ?? "") };
  const input = newStoreSchema.safeParse(values);
  if (!input.success) {
    const issue = input.error.issues[0];
    return { error: issue?.message ?? "Check the form", field: String(issue?.path[0]), values };
  }
  try {
    await createStore(user.id, input.data, { payFirst: billingReady() });
  } catch (error) {
    if (error instanceof SlugTakenError) return { error: error.message, field: "slug", values };
    if (error instanceof ShopLimitError) return { error: error.message, values };
    throw error;
  }
  redirect(`/${input.data.slug}`);
}

export async function signOutAction() {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/sign-in");
}

export async function setAppearanceAction(storeSlug: string, form: FormData) {
  const user = await requireUser();
  const choice = themeChoiceSchema.safeParse({ palette: form.get("palette"), colour: form.get("colour") ?? undefined, style: form.get("style"), letters: form.get("letters") ?? "" });
  if (!choice.success) redirect(`/${storeSlug}/appearance?error=choose`);
  try {
    await setAppearance(user.id, storeSlug, choice.data);
  } catch (error) {
    if (error instanceof NotAllowedError) redirect(`/${storeSlug}/appearance?error=denied`);
    throw error;
  }
  redirect(`/${storeSlug}/appearance?saved=1`);
}

const resets = rateLimiter(20, 10 * 60_000);

const asks = rateLimiter(5, 15 * 60_000);

/** Says the same whether or not the address has an account, so it cannot be used to find out who does. */
export async function forgotPasswordAction(email: string): Promise<{ error?: string }> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!asks(`ip ${ip}`) || !asks(`to ${String(email).trim().toLowerCase().slice(0, 254)}`)) return { error: "Too many tries. Wait a few minutes." };
  after(() => mailUserReset(String(email)).catch((error) => console.error("Could not send a password link:", error instanceof Error ? error.message : error)));
  return {};
}

/** Open to anyone: the link's secret is the proof. */
export async function resetPasswordAction(token: string, password: string): Promise<{ error?: string }> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!resets(ip)) return { error: "Too many tries. Wait a few minutes." };
  try {
    await resetUserPassword(token, password);
    return {};
  } catch (error) {
    if (error instanceof ResetError) return { error: error.message };
    throw error;
  }
}
