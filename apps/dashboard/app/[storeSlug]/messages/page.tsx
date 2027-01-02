import { listMessages, whatsappUrl } from "@fashionos/core";
import { buttonClasses, Card, EmptyState, PageHeader, StoreIcon } from "@fashionos/ui";
import Link from "next/link";
import { setMessageAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { Pages } from "@/components/pages";
import { formatDate } from "@/lib/order-labels";
import { requireShopPage } from "@/lib/shop";

const tabs = [["", "To answer"], ["done", "Answered"]] as const;

export default async function Messages({ params, searchParams }: { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ show?: string; cursor?: string }> }) {
  const store = await requireShopPage(params);
  const query = await searchParams;
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  const show = query.show === "done" ? "done" : "";
  const { rows: messages, next } = await listMessages(store.id, show === "done", cursor);
  return (
    <>
      <PageHeader title="Messages" description="Questions sent from your shop's contact page." />
      <nav aria-label="Messages" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {tabs.map(([value, label]) => (
          <Link key={label} href={value ? `?show=${value}` : "?"} aria-current={show === value ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${show === value ? "bg-brand-600 text-white" : "text-stone-600 hover:bg-stone-100"}`}>{label}</Link>
        ))}
      </nav>
      <Card flush>
        {messages.length === 0 ? <EmptyState icon={<StoreIcon />} title="No messages">{show ? "Messages you have answered move here." : "New questions will show up here."}</EmptyState> : (
          <ul className="divide-y divide-stone-100">
            {messages.map((m) => (
              <li key={m.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-semibold">{m.name} <a href={`tel:${m.phone}`} className="ml-1 text-sm font-normal text-brand-700 hover:underline">{m.phone}</a></p>
                  <p className="mt-1 whitespace-pre-line break-words text-sm text-stone-600">{m.message}</p>
                  <p className="mt-2 text-xs text-stone-500">{formatDate(m.createdAt)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={whatsappUrl(m.phone, `Hello ${m.name}, this is ${store.name}. About your question: `)} target="_blank" rel="noreferrer" className={buttonClasses("secondary")}>Answer on WhatsApp</a>
                  <ActionForm action={setMessageAction.bind(null, store.slug, m.id, !m.isDone)} submit={m.isDone ? "Move back" : "Mark answered"} variant="ghost" quiet />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Pages show={show} cursor={cursor} next={next} />
    </>
  );
}
