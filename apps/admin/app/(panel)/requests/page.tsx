import { countOpenHelp, isId, parseProfile, whatsappUrl } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { buttonClasses, Card, EmptyState, HelpIcon, PageHeader, TextArea } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import Link from "next/link";
import { answerHelpAction } from "@/app/actions";
import { Pager } from "@/components/list-controls";
import { Tabs } from "@/components/tabs";
import { requirePlatformAdmin } from "@/lib/auth";
import { date } from "@/lib/format";

const PAGE = 20;

export default async function Requests({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const done = params.show === "done";
  const cursor = isId(params.cursor) ? params.cursor : undefined;
  const db = getDb();
  const last = cursor ? await db.helpRequest.findUnique({ where: { id: cursor }, select: { id: true, createdAt: true } }) : null;
  const way = done ? "lt" : "gt";
  const [rows, open] = await Promise.all([
    db.helpRequest.findMany({
      where: { answeredAt: done ? { not: null } : null, ...(last && { OR: [{ createdAt: { [way]: last.createdAt } }, { createdAt: last.createdAt, id: { [way]: last.id } }] }) },
      include: { store: { select: { id: true, name: true, profile: true } }, user: { select: { id: true, name: true, email: true } } },
      // Whoever has waited longest comes first.
      orderBy: [{ createdAt: done ? "desc" : "asc" }, { id: done ? "desc" : "asc" }], take: PAGE + 1,
    }),
    countOpenHelp(),
  ]);
  const page = rows.slice(0, PAGE);
  return (
    <>
      <PageHeader title="Help requests" description="Questions sellers sent from their dashboard. Your answer shows up there." />
      <Tabs label="Help requests" name="show" value={done ? "done" : ""} tabs={[["", "To answer", open], ["done", "Answered"]]} />
      {page.length === 0 ? <Card flush><EmptyState icon={<HelpIcon />} title={done ? "Nothing answered yet" : "All answered"}>{done ? undefined : "New questions show up here."}</EmptyState></Card> : (
        <ul className="space-y-4">
          {page.map((r) => {
            const profile = parseProfile(r.store.profile);
            const phone = profile.whatsapp || profile.phone;
            return (
              <li key={r.id}>
                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="text-sm">
                      <Link href={`/shops/${r.store.id}`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">{r.store.name}</Link>
                      <span className="block text-xs text-stone-500">{r.user ? `${r.user.name}, ` : ""}{date(r.createdAt)}</span>
                    </p>
                    {phone && <a href={whatsappUrl(phone, `Hello ${r.user?.name ?? r.store.name}, this is FashionOS support. About your question: `)} target="_blank" rel="noreferrer" className={buttonClasses("ghost")}>WhatsApp</a>}
                  </div>
                  <p className="mt-3 whitespace-pre-line break-words">{r.question}</p>
                  {r.answer && <p className="mt-4 whitespace-pre-line break-words rounded-lg bg-stone-50 px-4 py-3 text-sm text-stone-700">{r.answer}</p>}
                  <details className="group mt-4" open={!r.answer}>
                    <summary className={`cursor-pointer py-1 text-sm font-semibold text-brand-700 ${r.answer ? "" : "hidden"}`}>Change the answer</summary>
                    <ActionForm action={answerHelpAction.bind(null, r.id)} submit={r.answer ? "Save answer" : "Send answer"} className="mt-2 space-y-3">
                      <TextArea label="Your answer" name="answer" rows={3} required maxLength={2000} defaultValue={r.answer} />
                    </ActionForm>
                  </details>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Pager path="/requests" query={{ show: done ? "done" : "" }} paged={!!cursor} next={rows.length > PAGE ? page.at(-1)?.id : undefined} />
    </>
  );
}
