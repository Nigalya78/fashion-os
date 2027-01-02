import { feeFor, formatPaise, getLimits, getPlatformSettings, shopUrl, showMb, whatsappUrl } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { CheckIcon, Wordmark } from "@fashionos/ui";
import type { Metadata } from "next";
// Both pictures are small files already, and Vercel does not resize pictures for a project of several apps.
import Image from "next/image";
import { TryDesigns } from "@/components/try-designs";
import { siteUrl } from "@/lib/site";
import { ttlCache } from "@/lib/ttl-cache";
import ordersPicture from "./orders.webp";
import reportsPicture from "./reports.webp";

const title = "FashionOS: online shops for women's boutiques";
const description = "Open your boutique's own online shop. Sizes, colours and stock, cash on delivery and online payment, and no commission on your sales.";

export async function generateMetadata(): Promise<Metadata> {
  return { metadataBase: await siteUrl(), title, description, openGraph: { type: "website", siteName: "FashionOS", title, description, locale: "en_IN" } };
}

const offered = ttlCache<{ name: string; pricePaise: number; limits: unknown }[]>(5 * 60_000);
const getPlans = () => offered("plans", () => getDb().plan.findMany({ where: { isPublic: true }, orderBy: { pricePaise: "asc" }, select: { name: true, pricePaise: true, limits: true } }));

const contact = ttlCache<Awaited<ReturnType<typeof getPlatformSettings>>>(60_000);
const hello = "Hello, I have a question about opening a shop on FashionOS. ";

const dashboard = process.env.DASHBOARD_URL ?? "http://localhost:3001";
const signUp = `${dashboard}/sign-up`, signIn = `${dashboard}/sign-in`;

const steps = [
  ["Name your shop", "Your link works the moment you pay."],
  ["Add your products", "Type them in, or copy your list from Excel."],
  ["Share the link", "On WhatsApp, Instagram and your bags."],
] as const;

const features = [
  ["Your website", ["Three designs, any colour", "Sale banners on the days you choose", "Search by name or product code", "Made for phones"]],
  ["Products", ["Sizes and colours with their own stock", "Your own categories", "Add hundreds from Excel", "A warning when stock runs low"]],
  ["Payment", ["Cash on delivery", "UPI, cards and net banking with Razorpay", "Money goes straight to you"]],
  ["Delivery", ["A price for each place you send to", "Free above an amount you set", "Pincode check before ordering", "Tracking number on every order"]],
  ["Shoppers", ["Order without an account", "Discount codes", "Returns and reviews", "A WhatsApp button"]],
  ["Your business", ["Daily sales and best sellers", "Printed bills", "Logins for your staff", "Orders as a file for your accountant"]],
] as const;

// The project's name is no secret. The key that changes domains is only for the dashboard.
const ownDomains = !!process.env.DOMAINS_VERCEL_PROJECT;

const questions = [
  ["What do I need to start?", "A phone, a name for your shop, and photos of what you sell."],
  ["Do I need to know computers?", "No. If you can use WhatsApp, you can use this."],
  ["Do you take a share of my sales?", "No. You pay for your pack, and nothing per order. Razorpay charges its own fee if you connect it."],
  ["When do I pay?", "When you open your shop, for a month or a year. Nothing is taken by itself. We remind you before it ends."],
  ["Can I change to the bigger pack later?", "Any time. In your last paid month you pay only the difference, and a new month starts that day."],
  ["Can I use my own domain name?", ownDomains ? "Yes. Your free address keeps working too." : "Not yet. Your free address works at once, and we are working on the rest."],
  ["Can I change the design later?", "Any time. Your products and orders stay as they are."],
] as const;

const freeAddress = shopUrl("meenakshi").replace(/^https?:\/\//, "");

const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const heading = "text-balance font-display text-3xl font-semibold tracking-tight sm:text-4xl";

export default async function Website() {
  const [plans, { supportPhone, supportEmail }] = await Promise.all([getPlans(), contact("main", getPlatformSettings)]);
  const asks = [
    ...(supportPhone ? [["WhatsApp us", whatsappUrl(supportPhone, hello)]] : []),
    ...(supportEmail ? [["Email us", `mailto:${supportEmail}?subject=${encodeURIComponent("Question about FashionOS")}`]] : []),
  ] as [string, string][];
  return (
    <div className="bg-white font-[family-name:var(--font-ui)] text-stone-900">
      <header className="bg-brand-50">
        <div className={`${wrap} flex items-center justify-between gap-3 py-4`}>
          <Wordmark />
          <nav aria-label="Main" className="flex items-center gap-1 text-sm font-semibold sm:gap-2">
            <a href="#features" className="px-3 py-2 hover:text-brand-700 max-md:hidden">What you get</a>
            <a href="#dashboard" className="px-3 py-2 hover:text-brand-700 max-lg:hidden">How you run it</a>
            <a href="#price" className="px-3 py-2 hover:text-brand-700 max-sm:hidden">Price</a>
            <a href="#questions" className="px-3 py-2 hover:text-brand-700 max-md:hidden">Questions</a>
            <a href={signIn} className="rounded-lg border border-brand-600 px-4 py-2 text-brand-700 hover:bg-white">Sign in</a>
          </nav>
        </div>
      </header>
      <main>
        <section className="bg-brand-50 pb-16 pt-8 sm:pb-24 sm:pt-14">
          <div className={wrap}>
            <TryDesigns signUp={signUp}>
              <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl xl:text-6xl">An online shop that looks like your boutique</h1>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-stone-700">Sarees, kurtis, lehengas: sell them from your own website. Try it here.</p>
            </TryDesigns>
          </div>
        </section>

        <section id="features" className={`${wrap} scroll-mt-4 py-16 sm:py-24`}>
          <h2 className={`${heading} max-w-2xl`}>Everything a clothes shop needs</h2>
          <p className="mt-3 text-lg text-stone-600">Nothing to install. All of it is in both packs.</p>
          <dl className="mt-10 border-t border-stone-300">
            {features.map(([name, lines]) => (
              <div key={name} className="grid gap-x-10 gap-y-3 border-b border-stone-300 py-6 md:grid-cols-[14rem_1fr] md:py-7">
                <dt className="font-display text-2xl font-semibold text-brand-700">{name}</dt>
                <dd>
                  <ul className="grid gap-x-10 gap-y-2.5 sm:grid-cols-2">
                    {lines.map((line) => <li key={line} className="flex gap-3"><CheckIcon className="mt-1 h-4 w-4 flex-none text-brand-600" /> {line}</li>)}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="dashboard" className="scroll-mt-4 overflow-hidden bg-brand-900 py-16 text-white sm:py-24">
          <div className={wrap}>
            <h2 className={`${heading} max-w-2xl`}>Run it from your phone</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-brand-100">New orders come first. One tap each: packed, sent, delivered.</p>
            <figure className="mt-10 sm:mt-14">
              <div className="relative pb-10 sm:pb-16 lg:pr-24">
                <Image unoptimized src={reportsPicture} alt="The reports page: sales of the last 30 days as a chart, with the number of orders and the average order" className="w-full rounded-lg max-sm:hidden sm:rounded-xl" />
                <Image unoptimized src={ordersPicture} alt="The orders page on a phone: each order with the customer, the total and a button to mark it packed"
                  className="mx-auto w-64 rounded-3xl border-4 border-stone-900 shadow-2xl shadow-black/50 sm:absolute sm:bottom-0 sm:right-4 sm:w-48 lg:right-0 lg:w-64" />
              </div>
              <figcaption className="mt-4 text-sm text-brand-200">The real dashboard, with sample orders.</figcaption>
            </figure>
          </div>
        </section>

        <section className="bg-brand-50 py-16 sm:py-24">
          <div className={wrap}>
            <h2 className={heading}>Open today, in three steps</h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
              {steps.map(([name, text], i) => (
                <li key={name} className="border-t-2 border-brand-600 pt-5">
                  <p className="font-display text-5xl font-semibold leading-none text-brand-600">{i + 1}</p>
                  <p className="mt-4 text-lg font-semibold">{name}</p>
                  <p className="mt-1 text-stone-700">{text}</p>
                  {i === 0 && <p className="mt-4 inline-block break-all rounded-lg border border-brand-200 bg-white px-3 py-2 text-sm font-semibold text-brand-700">{freeAddress}</p>}
                </li>
              ))}
            </ol>
          </div>
        </section>

        {plans.length > 0 && (
          <section id="price" className={`${wrap} scroll-mt-4 py-16 sm:py-24`}>
            <div className={plans.length === 1 ? "grid items-center gap-10 md:grid-cols-2 md:gap-16" : ""}>
              <div>
                <h2 className={heading}>{plans.length === 2 ? "Two packs, no commission" : "No commission on your sales"}</h2>
                <p className="mt-4 max-w-md text-lg leading-relaxed text-stone-600">Start small. Move up when you grow, and pay only the difference.</p>
              </div>
              <ul className={plans.length === 1 ? "" : "mt-10 grid gap-5 md:grid-cols-2"}>
                {plans.map((plan) => {
                  const limits = getLimits({ plan, planOverrides: {} });
                  const many = (n: number, one: string, more: string) => (n === -1 ? `Unlimited ${more}` : `${n.toLocaleString("en-IN")} ${n === 1 ? one : more}`);
                  return (
                    <li key={plan.name} className="flex flex-col rounded-2xl border border-stone-300 p-6 sm:p-8">
                      <h3 className="font-semibold text-brand-700">{plan.name}</h3>
                      <p className="mt-2"><span className="font-display text-5xl font-semibold">{formatPaise(plan.pricePaise)}</span> <span className="text-stone-600">a month</span></p>
                      <p className="mt-2 text-stone-600">or {formatPaise(feeFor({ plan, planOverrides: {}, paidUntil: null }, 12))} a year: two months free</p>
                      <ul className="mb-8 mt-6 space-y-3">
                        {[many(limits.products, "product", "products"), `${limits.photoMb === -1 ? "Unlimited room" : showMb(limits.photoMb)} for photos`, "All three designs", "Cash on delivery and online payment", `You and ${many(limits.staffLogins, "staff login", "staff logins")}`, ...(limits.fullReports ? ["Sales reports for the whole year"] : [])].map((line) => (
                          <li key={line} className="flex gap-3"><CheckIcon className="mt-1 h-4 w-4 flex-none text-brand-600" /> {line}</li>
                        ))}
                      </ul>
                      <a href={signUp} className="mt-auto block rounded-lg bg-brand-600 px-6 py-3.5 text-center font-semibold text-white hover:bg-brand-700">Open your shop</a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        )}

        <section id="questions" className="scroll-mt-4 bg-stone-50 py-16 sm:py-24">
          <div className={`${wrap} grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16`}>
            <div>
              <h2 className={heading}>Questions</h2>
              {asks.length > 0 && (
                <>
                  <p className="mt-3 text-lg text-stone-600">Ask us anything before you start.</p>
                  <p className="mt-5 flex flex-wrap gap-3">
                    {asks.map(([name, href]) => <a key={name} href={href} target="_blank" rel="noreferrer" className="rounded-lg border border-brand-600 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-white">{name}</a>)}
                  </p>
                </>
              )}
            </div>
            <div className="divide-y divide-stone-200 border-y border-stone-200">
              {questions.map(([question, answer]) => (
                <details key={question} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-semibold [&::-webkit-details-marker]:hidden">
                    {question}<span aria-hidden className="text-2xl font-normal leading-none text-brand-600 transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="max-w-prose pb-5 leading-relaxed text-stone-600">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <section className="bg-brand-600 py-16 text-center text-white sm:py-20">
          <div className={wrap}>
            <h2 className={heading}>Your boutique, open online today</h2>
            <p className="mx-auto mt-4 max-w-md text-lg leading-relaxed text-brand-50">It takes a few minutes, and you can do it on your phone.</p>
            <a href={signUp} className="mt-8 inline-block rounded-lg bg-white px-8 py-3.5 font-semibold text-brand-700 hover:bg-brand-50">Open your shop</a>
          </div>
        </section>
      </main>
      <footer className="bg-stone-50">
        <div className={`${wrap} flex flex-wrap items-start justify-between gap-x-10 gap-y-8 py-12 text-sm`}>
          <div>
            <Wordmark />
            <p className="mt-3 text-stone-600">Online shops for women&apos;s boutiques.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 font-semibold">
            <a href="#features" className="py-2 hover:text-brand-700">What you get</a>
            <a href="#dashboard" className="py-2 hover:text-brand-700">How you run it</a>
            <a href="#price" className="py-2 hover:text-brand-700">Price</a>
            <a href="#questions" className="py-2 hover:text-brand-700">Questions</a>
            <a href={signUp} className="py-2 hover:text-brand-700">Open your shop</a>
            <a href={signIn} className="py-2 hover:text-brand-700">Sign in</a>
            {asks.map(([name, href]) => <a key={name} href={href} target="_blank" rel="noreferrer" className="py-2 hover:text-brand-700">{name}</a>)}
          </nav>
        </div>
      </footer>
    </div>
  );
}
