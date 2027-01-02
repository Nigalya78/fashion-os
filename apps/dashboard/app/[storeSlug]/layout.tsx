import { countWaiting, feeState } from "@fashionos/core";
import { HelpIcon, SignOutIcon, UserCheckIcon, Wordmark } from "@fashionos/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { signOutAction } from "@/app/actions";
import { PlatformNotice } from "@/components/platform-notice";
import { UsageNotice } from "@/components/usage";
import { MobileNav, StoreNav } from "@/components/store-nav";
import { requireUser } from "@/lib/auth";
import { date } from "@/lib/format";
import { getAnyMembership, shopUrl } from "@/lib/shop";

type Props = { params: Promise<{ storeSlug: string }>; children: ReactNode };

// The frame only. Each page still checks membership itself.
export default async function StoreLayout({ params, children }: Props) {
  const user = await requireUser();
  const membership = await getAnyMembership(user.id, (await params).storeSlug);
  if (!membership) notFound();
  const { store, role } = membership;
  // Nothing else can be opened yet, so there is no menu.
  if (store.opensOnPayment) {
    return (
      <div className="min-h-screen">
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/"><Wordmark /></Link>
            <div className="flex items-center">
              <Link href={`/${store.slug}/help`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100"><HelpIcon /> Help</Link>
              <form action={signOutAction}><button className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100"><SignOutIcon /> Sign out</button></form>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">{children}</main>
      </div>
    );
  }
  // Not awaited: the menu and the page do not wait for the counts. Without them it is still a menu.
  const waiting = countWaiting(store.id).catch(() => ({}));

  const fee = role === "OWNER" ? feeState(store.paidUntil) : "paid";

  const extras = (
    <>
      <Link href={`/${store.slug}/help`} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">
        <HelpIcon /> Help
      </Link>
      <Link href="/account" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">
        <UserCheckIcon /> Account
      </Link>
      <form action={signOutAction}>
        <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">
          <SignOutIcon /> Sign out
        </button>
      </form>
    </>
  );

  return (
    <div className="lg:grid lg:min-h-screen lg:grid-cols-[16rem_1fr]">
      <MobileNav slug={store.slug} role={role} shopName={store.name} shopUrl={shopUrl(store.slug, store.domain)} waiting={waiting}>{extras}</MobileNav>
      <aside className="hidden border-r border-stone-200 bg-white lg:block print:hidden">
        <div className="flex flex-col gap-4 p-4 sticky top-0 h-screen overflow-y-auto">
          <Link href="/" className="px-2 py-1"><Wordmark /></Link>
          <Link href="/" className="rounded-lg border border-stone-200 px-3 py-2.5 hover:bg-stone-50">
            <span className="block truncate text-sm font-semibold">{store.name}</span>
            <span className="block text-xs text-stone-500">Switch shop</span>
          </Link>
          <StoreNav slug={store.slug} role={role} shopUrl={shopUrl(store.slug, store.domain)} waiting={waiting} />
          <div className="mt-auto flex flex-col gap-1">{extras}</div>
        </div>
      </aside>
      <main className="min-w-0 px-4 pb-24 pt-6 sm:px-8 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <Suspense><PlatformNotice /></Suspense>
          {store.status !== "ACTIVE" && (
            <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {store.status === "PAUSED" ? "This shop is paused. Shoppers cannot see it." : "This shop is read-only at the moment."}
            </p>
          )}
          {(fee === "soon" || fee === "late") && (
            <p role={fee === "late" ? "alert" : undefined} className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border px-4 py-3 text-sm print:hidden ${fee === "late" ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
              {fee === "late" ? "Your monthly fee is due." : `Your shop is paid until ${date(store.paidUntil!)}.`}
              <Link href={`/${store.slug}/plan`} className="inline-block py-1 font-semibold underline underline-offset-4">Pay now</Link>
            </p>
          )}
          {role === "OWNER" && <Suspense><UsageNotice store={store} /></Suspense>}
          {children}
        </div>
      </main>
    </div>
  );
}
