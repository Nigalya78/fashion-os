import { isId } from "@fashionos/core";
import { Card, ClockIcon, EmptyState, PageHeader, Table } from "@fashionos/ui";
import Link from "next/link";
import { Pager } from "@/components/list-controls";
import { Tabs } from "@/components/tabs";
import { kinds, listActivity, ofKind } from "@/lib/activity";
import { requirePlatformAdmin } from "@/lib/auth";
import { date } from "@/lib/format";

export default async function Activity({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const kind = (Object.keys(kinds) as (keyof typeof kinds)[]).find((k) => k === params.show);
  const cursor = isId(params.cursor) ? params.cursor : undefined;
  const { entries, next } = await listActivity(kind ? ofKind(kind) : {}, 50, cursor);
  return (
    <>
      <PageHeader title="Activity" description="Who changed what, newest first." />
      <Tabs label="Activity" name="show" value={kind ?? ""} tabs={[["", "Everything"], ...Object.entries(kinds).map(([key, [label]]) => [key, label] as const)]} />
      <Card flush>
        {entries.length === 0 ? <EmptyState icon={<ClockIcon />} title="Nothing yet" /> : (
          <Table head={["When", "Shop", "What", "By"]}>
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap text-stone-500">{date(e.createdAt)}</td>
                <td>{e.store ? <Link href={`/shops/${e.store.id}`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">{e.store.name}</Link> : "Platform"}</td>
                <td>{e.what}</td>
                <td className="text-stone-500">{e.who}</td>
              </tr>
            ))}
          </Table>
        )}
        <Pager path="/activity" query={{ show: kind ?? "" }} paged={!!cursor} next={next} />
      </Card>
    </>
  );
}
