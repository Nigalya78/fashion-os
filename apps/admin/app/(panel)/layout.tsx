import { countOpenHelp } from "@fashionos/core";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Sidebar } from "@/components/sidebar";
import { requirePlatformAdmin } from "@/lib/auth";

// The frame only. Each page still checks for a platform admin itself.
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const admin = await requirePlatformAdmin();
  return (
    <div className="min-h-screen lg:flex">
      {/* Not awaited: the menu does not wait for the number. */}
      <Sidebar name={admin.name} email={admin.email} requests={countOpenHelp().catch(() => 0)} />
      <div className="min-w-0 flex-1">
        <header className="flex h-14 items-center justify-between gap-4 border-b border-stone-200 bg-white pl-16 pr-4 sm:pr-8 lg:pl-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm"><Breadcrumbs /></nav>
          <span className="flex items-center gap-2 text-sm font-medium">
            <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold uppercase text-white">{admin.name.charAt(0)}</span>
            <span className="hidden sm:block">{admin.name}</span>
          </span>
        </header>
        <main className="px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-6xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
