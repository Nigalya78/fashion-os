import { billingReady, listStoresForUser } from "@fashionos/core";
import { ArrowIcon, Badge, Button, buttonClasses, Card, EmptyState, PageHeader, SignOutIcon, StoreIcon, Wordmark } from "@fashionos/ui";
import Link from "next/link";
import { HelpLine } from "@/components/help-line";
import { NewStoreForm } from "@/components/new-store-form";
import { requireUser } from "@/lib/auth";
import { shopUrl } from "@/lib/shop";
import { signOutAction } from "./actions";

export default async function Home() {
  const user = await requireUser();
  const memberships = await listStoresForUser(user.id);
  const ownsShop = memberships.some((m) => m.role === "OWNER");
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 px-4 py-3 sm:px-8">
          <Wordmark />
          <div className="flex items-center gap-1">
            <Link href="/account" className={buttonClasses("ghost", "max-sm:px-2")}>Account</Link>
            <form action={signOutAction}><Button type="submit" variant="ghost" className="max-sm:px-2"><SignOutIcon className="h-4 w-4" /> Sign out</Button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-8">
        <PageHeader title={`Welcome, ${user.name}`} description={ownsShop ? "Choose your shop to manage it." : "Choose a shop to manage, or open your own."} />
        <div className={ownsShop ? "" : "grid items-start gap-6 lg:grid-cols-[1fr_22rem]"}>
          <Card title={ownsShop ? "Your shop" : "Shops"} flush>
            {memberships.length === 0 ? (
              <EmptyState icon={<StoreIcon />} title="No shops yet">Create your first shop to start adding products.</EmptyState>
            ) : (
              <ul className="divide-y divide-stone-100">
                {memberships.map(({ store, role }) => (
                  <li key={store.id}>
                    <Link href={`/${store.slug}`} className="group flex items-center gap-4 px-5 py-4 hover:bg-stone-50">
                      <span aria-hidden className="flex h-11 w-11 flex-none items-center justify-center rounded-lg bg-brand-50 font-display text-xl font-semibold text-brand-700">
                        {Array.from(store.name)[0]}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-semibold">{store.name}</span>
                        <span className="block text-sm text-stone-500 [overflow-wrap:anywhere]">{shopUrl(store.slug, store.domain).replace(/^https?:\/\//, "")}</span>
                      </span>
                      <Badge>{role.toLowerCase()}</Badge>
                      <ArrowIcon className="h-4 w-4 text-stone-400 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {!ownsShop && <NewStoreForm payFirst={billingReady()} host={shopUrl("x").replace(/^https?:\/\/x\./, "")} />}
        </div>
        {!ownsShop && <HelpLine message="Hello, I need help opening my shop on FashionOS. " />}
      </main>
    </>
  );
}
