"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const labels: Record<string, string> = {
  shops: "Shops", users: "Users", plans: "Plans", activity: "Activity", payments: "Payments", domains: "Domains", requests: "Help requests", settings: "Settings",
};

export function Breadcrumbs() {
  const [section, detail] = usePathname().split("/").filter(Boolean);
  if (!section) return <span className="font-semibold">Dashboard</span>;
  const label = labels[section] ?? "Admin";
  if (!detail) return <span className="font-semibold">{label}</span>;
  return (
    <>
      <Link href={`/${section}`} className="text-stone-500 hover:text-stone-900">{label}</Link>
      <span aria-hidden className="text-stone-400">/</span>
      <span className="font-semibold">Details</span>
    </>
  );
}
