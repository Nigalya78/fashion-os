import { bannerState, homeSections, listCategories, MAX_BANNERS, mediaUrl, parseHome } from "@fashionos/core";
import { Badge, Card, Field, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { saveHomeAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { BannerActions, BannerEditor } from "@/components/banner-editor";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";

const states = { live: ["green", "On your shop now"], hidden: ["neutral", "Hidden"], upcoming: ["amber", "Starts later"], ended: ["neutral", "Ended"] } as const;

export default async function HomePageEditor({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role === "STAFF") notFound();
  const { store } = membership;
  const home = parseHome(store.home);
  const categories = await listCategories(store.id);
  const links = [
    { value: "/shop", label: "All products" },
    { value: "/shop?offer=1", label: "Products on offer" },
    ...categories.map((c) => ({ value: `/c/${c.slug}`, label: c.name })),
  ];

  return (
    <>
      <PageHeader title="Home page" description="Put up sale banners and choose what shoppers see first." />
      {home.banners.map((b, index) => {
        const banner = { ...b, imageUrl: b.imageKey ? mediaUrl(b.imageKey) : "" };
        const [tone, label] = states[bannerState(b)];
        return (
          <Card key={b.id}>
            <div className="space-y-3">
              <div className="relative flex min-h-28 items-center overflow-hidden rounded-lg bg-stone-800 py-6 text-white sm:aspect-[21/9]">
                {banner.imageUrl && <img src={banner.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />}
                <div className="relative w-full px-4 text-center [overflow-wrap:anywhere]">
                  <p className="text-lg font-bold sm:text-2xl">{b.heading}</p>
                  {b.text && <p className="text-xs sm:text-sm">{b.text}</p>}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Badge tone={tone}>{label}</Badge>
                <BannerActions storeSlug={store.slug} banner={banner} first={index === 0} />
              </div>
              <details>
                <summary className="cursor-pointer py-2 text-sm font-semibold text-brand-700">Edit this banner</summary>
                <div className="pt-3"><BannerEditor key={b.imageKey} storeSlug={store.slug} banner={banner} links={links} /></div>
              </details>
            </div>
          </Card>
        );
      })}
      {home.banners.length < MAX_BANNERS && (
        <Card title={home.banners.length ? "Add another banner" : "Add your first banner"} description="Great for sales, festivals and new collections.">
          <BannerEditor storeSlug={store.slug} links={links} />
        </Card>
      )}
      <ActionForm action={saveHomeAction.bind(null, store.slug)} submit="Save home page">
        <Card title="Announcement and sections">
          <div className="space-y-4">
            <Field label="Message across the top of your shop" name="announcement" maxLength={100} placeholder="Free delivery this week!" hint="Leave blank to show your delivery charge." defaultValue={home.announcement} />
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Show on the home page</legend>
              {Object.entries(homeSections).map(([name, label]) => (
                <label key={name} className="flex items-center gap-3 py-2 text-sm">
                  <input type="checkbox" name={name} defaultChecked={home.sections[name as keyof typeof homeSections]} className="h-5 w-5 accent-brand-600" /> {label}
                </label>
              ))}
            </fieldset>
          </div>
        </Card>
      </ActionForm>
    </>
  );
}
