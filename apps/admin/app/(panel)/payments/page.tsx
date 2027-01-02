import { countRefundsDue, formatPaise, incomeByMonth, isId } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { Badge, buttonClasses, Card, CashIcon, EmptyState, PageHeader, Stat, Stats, Table } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import Link from "next/link";
import { checkPaymentsAction, refundPaymentAction } from "@/app/actions";
import { Pager, SearchBar } from "@/components/list-controls";
import { Refund } from "@/components/refund";
import { Tabs } from "@/components/tabs";
import { requirePlatformAdmin } from "@/lib/auth";
import { at } from "@/lib/base-path";
import { date, paidFor, queryText } from "@/lib/format";

const PAGE = 25;

export default async function Payments({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const q = queryText(params.q);
  const open = params.show === "open";
  const back = params.show === "back";
  const cursor = isId(params.cursor) ? params.cursor : undefined;
  const db = getDb();
  const last = cursor ? await db.planPayment.findUnique({ where: { id: cursor }, select: { id: true, createdAt: true } }) : null;
  const [rows, months, total, due] = await Promise.all([
    db.planPayment.findMany({
      where: {
        status: open ? "CREATED" : back ? { in: ["FAILED", "REFUNDED"] } : "PAID",
        ...(last && { AND: { OR: [{ createdAt: { lt: last.createdAt } }, { createdAt: last.createdAt, id: { lt: last.id } }] } }),
        ...(q && { OR: [{ store: { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } }, { providerPaymentId: q }, { providerOrderId: q }] }),
      },
      include: { store: { select: { id: true, name: true } }, plan: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE + 1,
    }),
    incomeByMonth(2),
    db.planPayment.aggregate({ where: { status: "PAID" }, _sum: { amountPaise: true } }),
    countRefundsDue(),
  ]);
  const page = rows.slice(0, PAGE);
  return (
    <>
      <PageHeader title="Payments" description="What shops paid for their plans."
        actions={<a href={at("/payments/file")} download className={buttonClasses("secondary")}>Download for Excel</a>} />
      <Stats>
        <Stat label="This month" value={formatPaise(months[1]!.paise)} detail={`${months[1]!.count} ${months[1]!.count === 1 ? "payment" : "payments"}`} />
        <Stat label="Last month" value={formatPaise(months[0]!.paise)} detail={`${months[0]!.count} ${months[0]!.count === 1 ? "payment" : "payments"}`} />
        <Stat label="Since the start" value={formatPaise(total._sum.amountPaise ?? 0)} />
      </Stats>
      <Tabs label="Payments" name="show" value={open ? "open" : back ? "back" : ""} tabs={[["", "Received"], ["open", "Not finished"], ["back", "Sent back", due]]} />
      {open && (
        <Card className="text-sm">
          <p className="mb-3 text-stone-600">The seller opened the payment window and did not finish, or the answer never reached us. Checking asks Razorpay about the last three days. Money that arrived is added to the shop.</p>
          <ActionForm action={checkPaymentsAction.bind(null, undefined)} submit="Check with Razorpay" variant="secondary" />
        </Card>
      )}
      <Card flush>
        <SearchBar q={q} placeholder="Shop, or Razorpay number">{(open || back) && <input type="hidden" name="show" value={open ? "open" : "back"} />}</SearchBar>
        {page.length === 0 ? <EmptyState icon={<CashIcon />} title={open ? "No unfinished payments" : back ? "No money sent back" : "No payments found"} /> : (
          <Table amounts={4} head={["Shop", "Date", "For", open || back ? "State" : "How", "Amount"]}>
            {page.map((p) => (
              <tr key={p.id} className="hover:bg-stone-50">
                <td><Link href={`/shops/${p.store.id}?tab=billing`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">{p.store.name}</Link></td>
                <td className="whitespace-nowrap text-stone-500">{date(p.paidAt ?? p.createdAt)}</td>
                <td>{paidFor(p)}</td>
                <td className="[overflow-wrap:anywhere]">{open ? <Badge tone="amber">Not finished</Badge> : back ? <><Badge tone={p.status === "FAILED" ? "red" : "neutral"}>{p.status === "FAILED" ? "Money to send back" : "Sent back"}</Badge><span className="my-1 block text-xs text-stone-500">{p.note}</span>{p.status === "FAILED" && <Refund again action={refundPaymentAction.bind(null, p.id)} label="" confirm="" />}</> : p.note || <span className="text-stone-500">Razorpay <span className="inline-block whitespace-nowrap">{p.providerPaymentId}</span></span>}</td>
                <td className="text-right font-semibold tabular-nums">{p.amountPaise ? formatPaise(p.amountPaise) : "Free"}</td>
              </tr>
            ))}
          </Table>
        )}
        <Pager path="/payments" query={{ q, show: open ? "open" : back ? "back" : "" }} paged={!!cursor} next={rows.length > PAGE ? page.at(-1)?.id : undefined} />
      </Card>
    </>
  );
}
