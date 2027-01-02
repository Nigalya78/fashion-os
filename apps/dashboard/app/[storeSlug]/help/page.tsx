import { getPlatformSettings, listShopHelp, whatsappUrl } from "@fashionos/core";
import { Badge, buttonClasses, Card, PageHeader, TextArea } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { askForHelpAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { date } from "@/lib/format";
import { getAnyMembership } from "@/lib/shop";

// Open to a shop that has not paid yet too: paying is often what the question is about.
export default async function Help({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getAnyMembership(user.id, (await params).storeSlug);
  if (!membership) notFound();
  const { store } = membership;
  const [{ supportPhone, supportEmail }, asked] = await Promise.all([getPlatformSettings(), listShopHelp(store.id)]);
  return (
    <>
      <PageHeader title="Help" description="Ask FashionOS anything about your shop." />
      <Card className="max-w-2xl">
        <ActionForm action={askForHelpAction.bind(null, store.slug)} submit="Send" resetOnSave>
          <TextArea label="Your question" name="question" rows={4} required maxLength={1000} hint="The answer shows up on this page." />
        </ActionForm>
        {(supportPhone || supportEmail) && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-stone-100 pt-5">
            {supportPhone && <a href={whatsappUrl(supportPhone, `Hello, I need help with my shop ${store.name}. `)} target="_blank" rel="noreferrer" className={buttonClasses("secondary")}>WhatsApp us</a>}
            {supportEmail && <a href={`mailto:${supportEmail}?subject=${encodeURIComponent(`Help with ${store.name}`)}`} className={buttonClasses("secondary")}>Email us</a>}
          </div>
        )}
      </Card>
      {asked.length > 0 && (
        <Card flush title="Your questions" className="max-w-2xl">
          <ul className="divide-y divide-stone-100">
            {asked.map((r) => (
              <li key={r.id} className="px-5 py-4 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <p className="min-w-0 whitespace-pre-line break-words font-medium">{r.question}</p>
                  <span className="flex-none"><Badge tone={r.answeredAt ? "green" : "amber"}>{r.answeredAt ? "Answered" : "Waiting"}</Badge></span>
                </div>
                <p className="mt-1 text-xs text-stone-500">{date(r.createdAt)}</p>
                {r.answer && <p className="mt-3 whitespace-pre-line break-words rounded-lg bg-stone-50 px-4 py-3 text-stone-700">{r.answer}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
