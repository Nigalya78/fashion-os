import { buttonClasses } from "@fashionos/ui";
import Link from "next/link";

/** Links under a list that is shown a page at a time, keeping the chosen tab. */
export function Pages({ show, cursor, next }: { show: string; cursor?: string; next: string | null }) {
  if (!cursor && !next) return null;
  const link = (to?: string) => `?${new URLSearchParams({ ...(show && { show }), ...(to && { cursor: to }) })}`;
  return (
    <nav aria-label="Pages" className="flex flex-wrap gap-2">
      {cursor && <Link href={link()} className={buttonClasses("secondary")}>Back to newest</Link>}
      {next && <Link href={link(next)} className={buttonClasses("secondary")}>Older</Link>}
    </nav>
  );
}
