import { mediaUrl, parseProfile } from "@fashionos/core";
import { Card, Field, PageHeader, TextArea } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { updateProfileAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { Optional } from "@/components/optional";
import { ShopImage } from "@/components/shop-image";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";

export default async function Settings({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role === "STAFF") notFound();
  const { store } = membership;
  const p = parseProfile(store.profile);
  return (
    <>
      <PageHeader title="Shop details" description="What shoppers see about you. Only the shop name is required." />
      <Card title="Logo and home page picture" description="Both optional. The picture shows on your home page when you have no sale banners.">
        <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
          <ShopImage storeSlug={store.slug} which="logo" url={p.logoKey ? mediaUrl(p.logoKey, true) : ""} />
          <ShopImage storeSlug={store.slug} which="banner" url={p.bannerKey ? mediaUrl(p.bannerKey, true) : ""} />
        </div>
      </Card>
      <ActionForm action={updateProfileAction.bind(null, store.slug)} submit="Save details" className="space-y-6">
        <Card title="Name">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Shop name" name="name" required minLength={2} maxLength={80} defaultValue={store.name} />
            <Field label="Tagline" name="tagline" maxLength={80} placeholder="Sarees and kurtis from Salem" defaultValue={p.tagline} />
          </div>
        </Card>
        <Card title="How shoppers reach you">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp number" name="whatsapp" type="tel" maxLength={16} hint="Adds a WhatsApp button to your shop." defaultValue={p.whatsapp} />
            <Field label="Phone number" name="phone" type="tel" maxLength={16} defaultValue={p.phone} />
            <Field label="Email" name="email" type="email" maxLength={254} defaultValue={p.email} />
            <Field label="Instagram name" name="instagram" maxLength={80} placeholder="priya.boutique" defaultValue={p.instagram} />
            <div className="sm:col-span-2"><Field label="Shop address" name="address" maxLength={300} defaultValue={p.address} /></div>
          </div>
        </Card>
        <Card title="About and returns">
          <div className="space-y-4">
            <TextArea label="About your shop" name="about" rows={4} maxLength={1500} defaultValue={p.about} />
            <TextArea label="Returns and exchange" name="returns" rows={3} maxLength={1500} placeholder="Exchange within 7 days with the tag on." defaultValue={p.returns} />
          </div>
        </Card>
        <Optional title="Policy pages" hint="Leave a box empty to keep the standard words">
          <div className="space-y-4">
            <TextArea label="Delivery: anything to add" name="deliveryNote" rows={3} maxLength={3000} placeholder="We pack orders on Tuesdays and Fridays." defaultValue={p.deliveryNote} hint="Your charges and delivery time are always shown below it." />
            <TextArea label="Privacy, in your own words" name="privacy" rows={4} maxLength={8000} defaultValue={p.privacy} hint="Shown in place of the standard privacy page." />
            <TextArea label="Terms, in your own words" name="terms" rows={4} maxLength={8000} defaultValue={p.terms} hint="Shown in place of the standard terms page." />
          </div>
        </Optional>
      </ActionForm>
    </>
  );
}
