import { listPacks, NEARLY_FULL, planUsage, type Usage } from "@fashionos/core";
import { buttonClasses } from "@fashionos/ui";
import Link from "next/link";

/** One bar for each limit. Amber when nearly full, red when full. */
export function UsageBars({ usage }: { usage: Usage[] }) {
  return (
    <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {usage.map(({ key, label, part, text }) => (
        <li key={key} className="text-sm">
          <p className="flex justify-between gap-3"><span className="font-medium">{label}</span><span className="tabular-nums text-stone-600">{text}</span></p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100">
            <div className={`h-full rounded-full ${part >= 1 ? "bg-red-600" : part >= NEARLY_FULL ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, Math.max(part && 2, part * 100))}%` }} />
          </div>
          {part >= NEARLY_FULL && <p className={`mt-1 text-xs font-medium ${part >= 1 ? "text-red-700" : "text-amber-800"}`}>{part >= 1 ? "Full" : "Nearly full"}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Above the page when something is nearly used up and a bigger pack would help. Without it the page is still a page. */
export async function UsageNotice({ store }: { store: Parameters<typeof listPacks>[0] & { id: string; slug: string } }) {
  const [usage, packs] = await Promise.all([planUsage(store), listPacks(store)]).catch(() => [[], []] as const);
  // Using every staff login is normal, so that alone is no reason to say anything.
  const tight = usage.filter((u) => u.part >= NEARLY_FULL && u.key !== "staffLogins");
  const bigger = packs.find((p) => p.plan.id !== store.planId && p.plan.pricePaise > store.plan.pricePaise);
  if (!tight.length || !bigger) return null;
  const full = tight.some((u) => u.part >= 1);
  return (
    <div role="status" className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border px-4 py-3 text-sm print:hidden ${full ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
      <p className="min-w-0 flex-1 basis-64">
        <strong>{full ? "You have reached a limit of your pack." : "You are close to a limit of your pack."}</strong>{" "}
        {tight.map((u) => `${u.label}: ${u.text}`).join(". ")}.
      </p>
      <Link href={`/${store.slug}/plan#packs`} className={buttonClasses()}>Move up to {bigger.plan.name}</Link>
    </div>
  );
}
