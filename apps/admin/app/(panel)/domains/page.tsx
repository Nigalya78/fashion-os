import { countDomainOrders, domainsReady, isId } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { Badge, Card, EmptyState, GlobeIcon, PageHeader, Table } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import Link from "next/link";
import { checkDomainAction, removeDomainAction } from "@/app/actions";
import { DomainOrders } from "@/components/domain-orders";
import { Pager, SearchBar } from "@/components/list-controls";
import { Tabs } from "@/components/tabs";
import { requirePlatformAdmin } from "@/lib/auth";
import { date, queryText } from "@/lib/format";

const PAGE = 25;

export default async function Domains({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const q = queryText(params.q);
  const waiting = params.show === "waiting";
  const orders = params.show === "orders";
  const cursor = isId(params.cursor) ? params.cursor : undefined;
  const db = getDb();
  const last = cursor ? await db.domain.findUnique({ where: { id: cursor }, select: { id: true, createdAt: true } }) : null;
  const ready = domainsReady();
  const [rows, open, toBuy] = await Promise.all([
    orders ? [] : db.domain.findMany({
      where: {
        ...(waiting && { status: { not: "VERIFIED" } }),
        ...(last && { AND: { OR: [{ createdAt: { lt: last.createdAt } }, { createdAt: last.createdAt, id: { lt: last.id } }] } }),
        ...(q && { OR: [{ hostname: { contains: q, mode: "insensitive" } }, { store: { name: { contains: q, mode: "insensitive" } } }] }),
      },
      include: { store: { select: { id: true, name: true } } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE + 1,
    }),
    db.domain.count({ where: { status: { not: "VERIFIED" } } }),
    countDomainOrders(),
  ]);
  const page = rows.slice(0, PAGE);
  return (
    <>
      <PageHeader title="Domains" description="Shops that use a domain name of their own. Every shop also keeps its free address." />
      {!ready && !orders && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Sellers cannot connect a domain yet. It opens when the Vercel key is added to the server&apos;s settings.</p>}
      <Tabs label="Domains" name="show" value={orders ? "orders" : waiting ? "waiting" : ""} tabs={[["", "All"], ["waiting", "Not working yet", open], ["orders", "Orders", toBuy]]} />
      {orders ? <DomainOrders /> : <Card flush>
        <SearchBar q={q} placeholder="Domain or shop">{waiting && <input type="hidden" name="show" value="waiting" />}</SearchBar>
        {page.length === 0 ? <EmptyState icon={<GlobeIcon />} title="No domains found">{q || waiting ? undefined : "A seller's own domain shows up here once they add it."}</EmptyState> : (
          <Table head={["Domain", "Shop", "State", "Since", <span key="a" className="sr-only">Change</span>]}>
            {page.map((d) => (
              <tr key={d.id} className="hover:bg-stone-50">
                <td className="break-all font-semibold">{d.status === "VERIFIED" ? <a href={`https://${d.hostname}`} target="_blank" rel="noreferrer" className="inline-block py-1 text-brand-700 hover:underline">{d.hostname}</a> : d.hostname}</td>
                <td><Link href={`/shops/${d.store.id}`} className="inline-block py-1 hover:underline">{d.store.name}</Link></td>
                <td>{d.status === "VERIFIED" ? <Badge tone="green">Working</Badge> : <Badge tone="amber">Not working yet</Badge>}</td>
                <td className="whitespace-nowrap text-stone-500">{date(d.verifiedAt ?? d.createdAt)}</td>
                <td>
                  {ready && (
                    <span className="flex flex-wrap justify-end gap-1">
                      {d.status !== "VERIFIED" && <ActionForm action={checkDomainAction.bind(null, d.store.id)} submit="Check now" variant="secondary" quiet />}
                      <ActionForm action={removeDomainAction.bind(null, d.store.id)} submit="Remove" variant="danger" quiet confirm={`Remove ${d.hostname} from ${d.store.name}? The shop goes back to its free address.`} />
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
        <Pager path="/domains" query={{ q, show: waiting ? "waiting" : "" }} paged={!!cursor} next={rows.length > PAGE ? page.at(-1)?.id : undefined} />
      </Card>}
    </>
  );
}
