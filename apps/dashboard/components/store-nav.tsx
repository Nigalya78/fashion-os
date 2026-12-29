"use client";

import { CategoryIcon, DeliveryIcon, HomeIcon, OrderIcon, PaletteIcon, ProductIcon } from "@fashionos/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { path: "", label: "Overview", Icon: HomeIcon },
  { path: "/orders", label: "Orders", Icon: OrderIcon },
  { path: "/products", label: "Products", Icon: ProductIcon },
  { path: "/categories", label: "Categories", Icon: CategoryIcon },
  { path: "/delivery", label: "Delivery", Icon: DeliveryIcon },
  { path: "/appearance", label: "Appearance", Icon: PaletteIcon },
];

export function StoreNav({ slug, canCustomise }: { slug: string; canCustomise: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Shop" className="flex flex-wrap gap-1 lg:flex-col lg:flex-nowrap">
      {items.filter((i) => canCustomise || i.path !== "/appearance").map(({ path, label, Icon }) => {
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
