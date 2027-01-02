"use client";

import {
  ArrowIcon, BackIcon, CashIcon, CategoryIcon, ClockIcon, CloseIcon, GlobeIcon, HelpIcon, HomeIcon, MenuIcon, SettingsIcon, SignOutIcon, StoreIcon, UserCheckIcon,
} from "@fashionos/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { signOutAction } from "@/app/actions";

const groups = [
  { label: "Overview", items: [{ href: "/", label: "Dashboard", Icon: HomeIcon }] },
  {
    label: "Sellers",
    items: [
      { href: "/shops", label: "Shops", Icon: StoreIcon },
      { href: "/requests", label: "Help requests", Icon: HelpIcon, counted: true },
      { href: "/domains", label: "Domains", Icon: GlobeIcon },
      { href: "/users", label: "Users", Icon: UserCheckIcon },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/payments", label: "Payments", Icon: CashIcon },
      { href: "/plans", label: "Plans", Icon: CategoryIcon },
    ],
  },
  {
    label: "Platform",
    items: [
      { href: "/settings", label: "Settings", Icon: SettingsIcon },
      { href: "/activity", label: "Activity", Icon: ClockIcon },
    ],
  },
] satisfies { label: string; items: { href: string; label: string; Icon: typeof HomeIcon; counted?: boolean }[] }[];

function Waiting({ count, dot }: { count: Promise<number>; dot: boolean }) {
  const open = use(count);
  return open ? <span className={`ml-auto rounded-full bg-brand-500 px-2 py-0.5 text-xs font-semibold tabular-nums text-white ${dot ? "lg:hidden" : ""}`}>{open}<span className="sr-only"> waiting</span></span> : null;
}

export function Sidebar({ name, email, requests }: { name: string; email: string; requests: Promise<number> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const drawer = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  // While the drawer covers the page, the page behind it cannot be tabbed to or clicked.
  useEffect(() => {
    if (!open) return;
    const behind = [...(drawer.current?.parentElement?.children ?? [])].filter((e) => e !== drawer.current && !e.hasAttribute("data-backdrop"));
    behind.forEach((e) => e.setAttribute("inert", ""));
    drawer.current?.querySelector("button")?.focus();
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", escape);
    // Widening the window turns the drawer into the sidebar, so the page must be usable again.
    const desktop = window.matchMedia("(min-width: 1024px)");
    const widened = () => desktop.matches && setOpen(false);
    desktop.addEventListener("change", widened);
    return () => {
      window.removeEventListener("keydown", escape);
      desktop.removeEventListener("change", widened);
      behind.forEach((e) => e.removeAttribute("inert"));
      opener.current?.focus();
    };
  }, [open]);
  // Labels are only ever hidden on wide screens; the phone drawer always shows them.
  const wide = collapsed ? "lg:hidden" : "";
  const centre = collapsed ? "lg:justify-center lg:px-0" : "";

  return (
    <>
      {open && <div data-backdrop className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setOpen(false)} />}
      <button ref={opener} type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}
        className="fixed left-3 top-2.5 z-20 flex h-9 w-9 items-center justify-center rounded-lg bg-stone-950 text-white lg:hidden">
        <MenuIcon />
      </button>
      <aside ref={drawer} className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-stone-950 lg:visible lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${collapsed ? "lg:w-16" : ""} ${open ? "transition-[translate,width]" : "invisible -translate-x-full transition-all"}`}>
        <div className={`flex items-center gap-3 border-b border-white/10 px-4 py-4 ${centre}`}>
          <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 font-display text-lg font-semibold text-white">F</span>
          <span className={`min-w-0 leading-tight ${wide}`}>
            <span className="block text-sm font-bold text-white">FashionOS Admin</span>
            <span className="block text-[11px] text-stone-400">Platform</span>
          </span>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="-mr-2 ml-auto flex h-10 w-10 flex-none items-center justify-center text-stone-400 lg:hidden">
            <CloseIcon />
          </button>
        </div>
        <nav className="scroll-dark flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className={`mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-stone-500 ${wide}`}>{group.label}</p>
              <ul className="space-y-0.5">
                {group.items.map(({ href, label, Icon, ...item }) => {
                  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
                  return (
                    <li key={href}>
                      <Link href={href} title={label} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${centre} ${active ? "bg-brand-600 text-white" : "text-stone-400 hover:bg-white/5 hover:text-white"}`}>
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className={wide}>{label}</span>
                        {"counted" in item && <Suspense><Waiting count={requests} dot={collapsed} /></Suspense>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3">
          <div className={`px-3 py-1 ${wide}`}>
            <p className="truncate text-xs font-semibold text-white">{name}</p>
            <p className="truncate text-[11px] text-stone-400">{email}</p>
          </div>
          <form action={signOutAction}>
            <button title="Sign out" className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-stone-400 hover:bg-white/5 hover:text-white ${centre}`}>
              <SignOutIcon className="h-4 w-4 shrink-0" />
              <span className={wide}>Sign out</span>
            </button>
          </form>
        </div>
        <button type="button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3 top-[4.5rem] hidden h-6 w-6 items-center justify-center rounded-full border border-stone-700 bg-stone-900 text-stone-300 hover:text-white lg:flex">
          {collapsed ? <ArrowIcon className="h-3 w-3" /> : <BackIcon className="h-3 w-3" />}
        </button>
      </aside>
    </>
  );
}
