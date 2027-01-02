"use client";

import {
  CardIcon, CashIcon, CategoryIcon, ChartIcon, ChatIcon, CloseIcon, DeliveryIcon, ExternalIcon, GlobeIcon, HomeIcon, MenuIcon, OrderIcon,
  PaletteIcon, PeopleIcon, PlusIcon, ProductIcon, SettingsIcon, StarIcon, StoreIcon, TagIcon, UserCheckIcon,
} from "@fashionos/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, useState, type ReactNode } from "react";

const items = [
  { path: "", label: "Overview", Icon: HomeIcon },
  { path: "/orders", label: "Orders", Icon: OrderIcon, count: "orders" },
  { path: "/products", label: "Products", Icon: ProductIcon },
  { path: "/categories", label: "Categories", Icon: CategoryIcon },
  { path: "/reports", label: "Reports", Icon: ChartIcon, needs: "manage" },
  { path: "/discounts", label: "Discounts", Icon: TagIcon, needs: "manage" },
  { path: "/customers", label: "Customers", Icon: UserCheckIcon },
  { path: "/reviews", label: "Reviews", Icon: StarIcon, count: "reviews" },
  { path: "/messages", label: "Messages", Icon: ChatIcon, count: "messages" },
  { path: "/delivery", label: "Delivery", Icon: DeliveryIcon, needs: "manage" },
  { path: "/payment", label: "Payment", Icon: CashIcon, needs: "own" },
  { path: "/team", label: "Staff", Icon: PeopleIcon, needs: "own" },
  { path: "/plan", label: "Your plan", Icon: CardIcon, needs: "own" },
  // What shoppers see, kept apart from the daily work.
  { path: "/home-page", label: "Home page", Icon: StoreIcon, needs: "manage", website: true },
  { path: "/appearance", label: "Appearance", Icon: PaletteIcon, needs: "manage", website: true },
  { path: "/domain", label: "Web address", Icon: GlobeIcon, needs: "own", website: true },
  { path: "/settings", label: "Shop details", Icon: SettingsIcon, needs: "manage", website: true },
];

type Role = "OWNER" | "MANAGER" | "STAFF";
/** What is waiting, shown beside the menu item. */
type Waiting = Promise<Record<string, number>>;

function Count({ waiting, name, className = "ml-auto" }: { waiting: Waiting; name: string; className?: string }) {
  const count = use(waiting)[name];
  return count ? <span className={`${className} rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white`}>{count}<span className="sr-only"> waiting</span></span> : null;
}

const row = "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium";
const tone = (active: boolean) => (active ? "bg-brand-50 text-brand-700" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900");

function useShopLinks(slug: string, role: Role) {
  const pathname = usePathname();
  const allowed = (needs?: string) => !needs || (needs === "own" ? role === "OWNER" : role !== "STAFF");
  const links = items.filter((i) => allowed(i.needs)).map((i) => {
    const href = `/${slug}${i.path}`;
    return { ...i, href, active: i.path ? pathname.startsWith(href) : pathname === href };
  });
  return { links, pathname };
}

/** The menu in its two parts: running the shop, and the website shoppers see. */
function Groups({ links, shopUrl, waiting, grid = "", tall = "" }: {
  links: ReturnType<typeof useShopLinks>["links"]; shopUrl: string; waiting: Waiting; grid?: string; tall?: string;
}) {
  return [false, true].map((website) => {
    const title = website ? "Your website" : "Manage";
    return (
      <div key={title} role="group" aria-label={title} className={website ? "mt-3 border-t border-stone-200 pt-3" : ""}>
        <p aria-hidden className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500">{title}</p>
        <div className={`grid gap-1 ${grid}`}>
          {links.filter((l) => !!l.website === website).map(({ href, label, Icon, active, count }) => (
            <Link key={label} href={href} aria-current={active ? "page" : undefined} className={`${row} ${tall} ${tone(active)}`}>
              <Icon /> {label}
              {count && <Suspense><Count waiting={waiting} name={count} /></Suspense>}
            </Link>
          ))}
          {website && (
            <a href={shopUrl} target="_blank" rel="noreferrer" className={`${row} ${tall} ${tone(false)}`}><ExternalIcon /> View shop</a>
          )}
        </div>
      </div>
    );
  });
}

export function StoreNav({ slug, role, shopUrl, waiting }: { slug: string; role: Role; shopUrl: string; waiting: Waiting }) {
  const { links } = useShopLinks(slug, role);
  return (
    <nav aria-label="Shop">
      <Groups links={links} shopUrl={shopUrl} waiting={waiting} />
    </nav>
  );
}

/** `children` are the extra menu rows: account and sign out. */
export function MobileNav({ slug, role, shopName, shopUrl, waiting, children }: { slug: string; role: Role; shopName: string; shopUrl: string; waiting: Waiting; children: ReactNode }) {
  const { links, pathname } = useShopLinks(slug, role);
  // Remembering where the menu was opened closes it as soon as the page changes.
  const [openedAt, setOpenedAt] = useState("");
  const open = openedAt === pathname;
  const tabs = ["Overview", "Orders", "Add", "Products"];
  const tab = "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium";

  return (
    <div className="lg:hidden print:hidden">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-2">
        <Link href="/" className="min-w-0">
          <span className="block truncate text-sm font-semibold">{shopName}</span>
          <span className="block text-xs text-stone-500">Switch shop</span>
        </Link>
        <button type="button" aria-expanded={open} onClick={() => setOpenedAt(open ? "" : pathname)}
          className="flex h-11 items-center gap-2 rounded-lg border border-stone-200 px-3 text-sm font-semibold">
          {open ? <CloseIcon /> : <MenuIcon />} Menu
        </button>
      </header>
      {open && (
        <nav aria-label="Menu" onClick={(e) => (e.target as HTMLElement).closest("a") && setOpenedAt("")}
          className="fixed inset-x-0 bottom-14 top-[61px] z-30 overflow-y-auto bg-white p-4">
          <Groups links={links} shopUrl={shopUrl} waiting={waiting} grid="sm:grid-cols-2" tall="min-h-12" />
          <div className="mt-3 grid gap-1 border-t border-stone-200 pt-3 sm:grid-cols-2">{children}</div>
        </nav>
      )}
      <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-stone-200 bg-white">
        {tabs.map((name) => {
          if (name === "Add") {
            return (
              <Link key={name} href={`/${slug}/products/new`} className={`${tab} text-brand-700`}>
                <span className="flex h-7 w-11 items-center justify-center rounded-full bg-brand-600 text-white"><PlusIcon /></span> Add
              </Link>
            );
          }
          const { href, label, Icon, active, count } = links.find((l) => l.label === name)!;
          const current = active && !(name === "Products" && pathname.endsWith("/products/new"));
          return (
            <Link key={label} href={href} aria-current={current ? "page" : undefined} className={`${tab} relative ${current ? "text-brand-700" : "text-stone-500"}`}>
              <Icon /> {label}
              {count && <Suspense><Count waiting={waiting} name={count} className="absolute left-1/2 top-0.5 ml-1.5 !px-1.5 !py-0" /></Suspense>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
