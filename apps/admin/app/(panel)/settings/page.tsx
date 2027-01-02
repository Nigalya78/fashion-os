import { billingReady, domainSalesReady, domainsReady, emailReady, getDomainSales, getPlatformSettings } from "@fashionos/core";
import { Badge, buttonClasses, Card, Field, PageHeader, TextArea, type Tone } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import { domainSalesAction, noticeAction, supportContactAction } from "@/app/actions";
import { requirePlatformAdmin } from "@/lib/auth";

export default async function Settings() {
  const admin = await requirePlatformAdmin();
  const [settings, sales] = await Promise.all([getPlatformSettings(), getDomainSales()]);
  const testKeys = (process.env.BILLING_RAZORPAY_KEY_ID ?? "").startsWith("rzp_test_");
  const photos = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"].every((name) => process.env[name]);
  const services: [name: string, state: [Tone, string], detail: string][] = [
    ["Shops pay online", billingReady() ? (testKeys ? ["amber", "Test mode"] : ["green", "On"]) : ["neutral", "Off"], testKeys ? "No real money moves. Use live Razorpay keys when you open." : "Razorpay"],
    ["Emails", emailReady() ? ["green", "On"] : ["neutral", "Off"], emailReady() ? "Order news, reminders and password links" : "No emails are sent. Needs a Resend key."],
    ["Photos", photos ? ["green", "On"] : ["red", "Off"], photos ? "Cloudflare R2" : "Sellers cannot add photos online. Needs the R2 keys."],
    ["Sellers' own domains", domainsReady() ? ["green", "On"] : ["neutral", "Off"], domainsReady() ? "Vercel" : "Needs a Vercel key."],
    ["Selling domains", domainSalesReady() ? ["green", "On"] : ["neutral", "Off"], domainSalesReady() ? "Hostinger" : "Needs Hostinger, Razorpay and Vercel keys."],
  ];
  return (
    <>
      <PageHeader title="Settings" description="For the whole platform." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Notice to all sellers" description="Shown at the top of every seller's dashboard. Leave it blank for none.">
          <ActionForm action={noticeAction} submit="Save notice">
            <TextArea label="Notice" name="notice" rows={3} maxLength={300} defaultValue={settings.notice} placeholder="We are closed for Pongal from 14 to 16 January." />
          </ActionForm>
        </Card>
        <Card title="How sellers reach you" description="Shown on their Help page and when they forget their password.">
          <ActionForm action={supportContactAction} submit="Save contact">
            <Field label="WhatsApp number" name="supportPhone" inputMode="tel" maxLength={16} defaultValue={settings.supportPhone} placeholder="9876543210" />
            <Field label="Email" name="supportEmail" type="email" maxLength={254} defaultValue={settings.supportEmail} hint="New help requests are sent here when emails are on." />
          </ActionForm>
        </Card>
        <Card title="Selling domains" description="Sellers pay Hostinger's price, its tax and your fee, each year.">
          <ActionForm action={domainSalesAction} submit="Save">
            <Field label="Your fee in rupees" name="fee" inputMode="decimal" required maxLength={9} defaultValue={String(sales.feePaise / 100)} />
            <Field label="Endings you sell" name="endings" maxLength={100} defaultValue={sales.endings.join(", ")} hint="For example com, in. Leave it blank to sell none." />
          </ActionForm>
        </Card>
        <Card flush title="Connected services" description="Keys are kept in the server's settings, never here.">
          <ul className="divide-y divide-stone-100 text-sm">
            {services.map(([name, [tone, state], detail]) => (
              <li key={name} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span><span className="block font-medium">{name}</span><span className="block text-xs text-stone-500">{detail}</span></span>
                <span className="flex-none"><Badge tone={tone}>{state}</Badge></span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Your account" description={`${admin.name}, ${admin.email}`}>
          <p className="mb-4 text-sm text-stone-600">Your password is the same one you use in the seller dashboard. Change it there.</p>
          <a href={`${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/account`} className={buttonClasses("secondary")}>Change password</a>
        </Card>
      </div>
    </>
  );
}
