import { bannerState, homeSections, homeWords, listCategories, MAX_BANNERS, mediaUrl, menuLinks, parseHome, paymentWords, standardPoints, type HomeWord, type MenuLink } from "@fashionos/core";
import { Badge, Card, Field, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { saveHomeAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { BannerActions, BannerEditor } from "@/components/banner-editor";
import { Optional } from "@/components/optional";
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

  // One box per replaceable piece of text. Empty boxes show the standard wording as a hint.
  const word = (name: HomeWord, label: string, placeholder: string, hint?: string) => (
    <Field label={label} name={name} maxLength={homeWords[name]} placeholder={placeholder} hint={hint} defaultValue={home.words[name]} />
  );

  return (
    <>
      <PageHeader title="Home page" description="Put up sale banners, and choose the words shoppers see first." />
      {home.banners.map((b, index) => {
        const banner = { ...b, imageUrl: b.imageKey ? mediaUrl(b.imageKey) : "" };
        const [tone, label] = states[bannerState(b)];
        return (
          <Card key={b.id}>
            <div className="space-y-3">
              <div className="flex min-h-28 overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                <div className="flex min-w-0 flex-1 flex-col justify-center p-4 [overflow-wrap:anywhere] sm:p-6">
                  <p className="text-lg font-bold sm:text-2xl">{b.heading}</p>
                  {b.text && <p className="mt-1 text-sm text-stone-600">{b.text}</p>}
                </div>
                {banner.imageUrl && <div className="relative w-2/5 flex-none sm:min-h-44"><img src={banner.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" /></div>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Badge tone={tone}>{label}</Badge>
                <BannerActions storeSlug={store.slug} banner={banner} first={index === 0} />
              </div>
              <details>
                <summary className="cursor-pointer py-2 text-sm font-semibold text-brand-700">Edit this banner</summary>
                <div className="pt-3"><BannerEditor storeSlug={store.slug} banner={banner} links={links} /></div>
              </details>
            </div>
          </Card>
        );
      })}
      <Card title={home.banners.length ? "Add another banner" : "Add your first banner"} description="Great for sales, festivals and new collections.">
        <BannerEditor storeSlug={store.slug} links={links} full={home.banners.length >= MAX_BANNERS} />
      </Card>
      <ActionForm action={saveHomeAction.bind(null, store.slug)} submit="Save home page" className="space-y-6">
        <Card title="Announcement and sections">
          <div className="space-y-4">
            <Field label="Message across the top of your shop" name="announcement" maxLength={100} placeholder="Free delivery this week!" hint="Leave blank to show your delivery charge." defaultValue={home.announcement} />
            <fieldset className="grid gap-x-6 sm:grid-cols-2">
              <legend className="mb-1 text-sm font-medium">Show on the home page</legend>
              {Object.entries(homeSections).map(([name, label]) => (
                <label key={name} className="flex items-center gap-3 py-2 text-sm">
                  <input type="checkbox" name={name} defaultChecked={home.sections[name as keyof typeof homeSections]} className="h-5 w-5 accent-brand-600" /> {label}
                </label>
              ))}
            </fieldset>
            <fieldset className="grid gap-x-6 sm:grid-cols-3">
              <legend className="mb-1 text-sm font-medium">More links in the menu</legend>
              {Object.entries(menuLinks).map(([name, { label }]) => (
                <label key={name} className="flex items-center gap-3 py-1.5 text-sm">
                  <input type="checkbox" name={`menu-${name}`} defaultChecked={home.menu.includes(name as MenuLink)} className="h-5 w-5 accent-brand-600" /> {label}
                </label>
              ))}
            </fieldset>
          </div>
        </Card>
        <Optional title="Change the words" hint="Leave a box empty to keep the standard words">
          <div className="space-y-8">
            <section>
              <h3 className="mb-3 text-sm font-semibold">Top of the page, when no banner is running</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {word("heroHeading", "Big heading", "Your shop name or tagline")}
                {word("heroText", "Line under the heading", "Your tagline")}
                {word("heroButton", "Button", "Shop now")}
              </div>
            </section>
            <section>
              <h3 className="mb-3 text-sm font-semibold">Four points below it</h3>
              <div className="space-y-4">
                {standardPoints("Your delivery charge", paymentWords(store.payment)).map((point, i) => (
                  <div key={i} className="grid gap-3 sm:grid-cols-2">
                    {word(`point${i + 1}Title` as HomeWord, `Point ${i + 1}`, point.title)}
                    {word(`point${i + 1}Text` as HomeWord, "Details", point.text)}
                  </div>
                ))}
              </div>
            </section>
            <section>
              <h3 className="mb-3 text-sm font-semibold">Section headings</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {word("categoriesTitle", "Categories heading", "Shop by category")}
                {word("offersTitle", "Offers heading", "On offer")}
                {word("newTitle", "New arrivals heading", "New arrivals")}
                {word("aboutTitle", "About heading", `About ${store.name}`)}
              </div>
            </section>
          </div>
        </Optional>
      </ActionForm>
    </>
  );
}
