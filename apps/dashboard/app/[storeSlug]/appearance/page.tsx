import { parseTheme } from "@fashionos/themes";
import { PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { setAppearanceAction } from "@/app/actions";
import { AppearancePicker } from "@/components/appearance-picker";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";

type Props = {
  params: Promise<{ storeSlug: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
};

export default async function Appearance({ params, searchParams }: Props) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role === "STAFF") notFound();
  const { store } = membership;
  const theme = parseTheme(store.theme);
  const { saved, error } = await searchParams;

  return (
    <>
      <PageHeader title="Appearance" description="Pick your colours and style. The preview updates as you choose." />
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error === "denied" ? "You cannot change this shop right now." : "Choose a colour palette and a style."}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Saved. Refresh your shop to see it.
        </p>
      )}
      <AppearancePicker action={setAppearanceAction.bind(null, store.slug)} shopName={store.name} theme={theme} />
    </>
  );
}
