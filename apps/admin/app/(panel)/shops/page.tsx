import { isId } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { buttonClasses, Card, controlClasses, EmptyState, PageHeader, StoreIcon } from "@fashionos/ui";
import { Pager, SearchBar } from "@/components/list-controls";
import { feeLabels, ShopTable, statusLabels } from "@/components/shop-table";
import { requirePlatformAdmin } from "@/lib/auth";
import { at } from "@/lib/base-path";
import { feeWhere } from "@/lib/fees";
import { queryText } from "@/lib/format";

const PAGE = 25;

export default async function Shops({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const q = queryText(params.q);
  const status = (Object.keys(statusLabels) as (keyof typeof statusLabels)[]).find((s) => s === params.status);
  const waiting = params.status === "WAITING";
  const fee = (Object.keys(feeLabels) as (keyof typeof feeLabels)[]).find((f) => f === params.fee);
  const cursor = isId(params.cursor) ? params.cursor : undefined;

  const last = cursor ? await getDb().store.findUnique({ where: { id: cursor }, select: { id: true, createdAt: true } }) : null;
  const shops = await getDb().store.findMany({
    where: {
      status,
      ...(waiting ? { opensOnPayment: true } : status === "PAUSED" && { opensOnPayment: false }),
      ...(fee && feeWhere(fee)),
      ...(last && { AND: { OR: [{ createdAt: { lt: last.createdAt } }, { createdAt: last.createdAt, id: { lt: last.id } }] } }),
      ...(q && { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }, { domain: { contains: q, mode: "insensitive" } },
        { memberships: { some: { role: "OWNER", user: { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } } } }] }),
    },
    include: { plan: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE + 1,
  });
  const page = shops.slice(0, PAGE);

  return (
    <>
      <PageHeader title="Shops" description="Every shop on the platform, newest first."
        actions={<a href={at("/shops/file")} download className={buttonClasses("secondary")}>Download for Excel</a>} />
      <Card flush>
        <SearchBar q={q} placeholder="Shop, web address, or owner">
          <label className="max-sm:min-w-0 max-sm:flex-1">
            <span className="sr-only">Status</span>
            <select name="status" defaultValue={waiting ? "WAITING" : status ?? ""} className={`${controlClasses} !mt-0 sm:!w-auto`}>
              <option value="">Status</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              <option value="WAITING">Waiting to pay</option>
            </select>
          </label>
          <label className="max-sm:min-w-0 max-sm:flex-1">
            <span className="sr-only">Monthly fee</span>
            <select name="fee" defaultValue={fee ?? ""} className={`${controlClasses} !mt-0 sm:!w-auto`}>
              <option value="">Fee</option>
              {Object.entries(feeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </SearchBar>
        {page.length === 0 ? <EmptyState icon={<StoreIcon />} title="No shops found" /> : <ShopTable shops={page} />}
        <Pager path="/shops" query={{ q, status: waiting ? "WAITING" : status ?? "", fee: fee ?? "" }} paged={!!cursor} next={shops.length > PAGE ? page.at(-1)?.id : undefined} />
      </Card>
    </>
  );
}
