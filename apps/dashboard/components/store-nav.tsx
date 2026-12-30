"use client";

import { CashIcon, CategoryIcon, DeliveryIcon, HomeIcon, OrderIcon, PaletteIcon, ProductIcon, StoreIcon, UserCheckIcon } from "@fashionos/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { path: "", label: "Overview", Icon: HomeIcon },
  { path: "/orders", label: "Orders", Icon: OrderIcon },
  { path: "/products", label: "Products", Icon: ProductIcon },
  { path: "/categories", label: "Categories", Icon: CategoryIcon },
  { path: "/discounts", label: "Discounts", Icon: CashIcon, needs: "manage" },
  { path: "/customers", label: "Customers", Icon: UserCheckIcon },
  { path: "/delivery", label: "Delivery", Icon: DeliveryIcon },
  { path: "/appearance", label: "Appearance", Icon: PaletteIcon, needs: "manage" },
  { path: "/settings", label: "Shop details", Icon: StoreIcon, needs: "manage" },
  { path: "/team", label: "Staff", Icon: UserCheckIcon, needs: "own" },
];

export function StoreNav({ slug, role }: { slug: string; role: "OWNER" | "MANAGER" | "STAFF" }) {
  const allowed = (needs?: string) => !needs || (needs === "own" ? role === "OWNER" : role !== "STAFF");
  const pathname = usePathname();
  return (
    <nav aria-label="Shop" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {items.filter((i) => allowed(i.needs)).map(({ path, label, Icon }) => {
        const href = `/${slug}${path}`;
        const active = path ? pathname.startsWith(href) : pathname === href;
        return (
          <Link key={label} href={href} aria-current={active ? "page" : undefined}
            className={`flex flex-none items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
              active ? "bg-brand-50 text-brand-700" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"}`}>
            <Icon /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
