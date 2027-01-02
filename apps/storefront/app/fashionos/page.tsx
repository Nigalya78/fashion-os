import { feeFor, formatPaise, getLimits, shopUrl, showMb } from "@fashionos/core";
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

const dashboard = process.env.DASHBOARD_URL ?? "http://localhost:3001";
const signUp = `${dashboard}/sign-up`, signIn = `${dashboard}/sign-in`;

const steps = [
  ["Add what you sell", "Type them in with photos, sizes and colours, or copy your whole list from Excel."],
  ["Choose the look", "Pick a design and your colour. Add your logo, a sale banner and your own words."],
  ["Share your link", "Send it on WhatsApp and Instagram. Orders arrive in your dashboard, ready to pack."],
] as const;

const features = [
  ["Your shop", ["Three designs, with your colour and your logo", "Sale banners that start and stop on the days you choose", "Your own words on the home page", "Search by product name or code", "About, contact, delivery and return pages, ready to use", "Quick on phones, where most people shop"]],
  ["Products", ["Sizes and colours, each with its own price, stock and photos", "Add one in a minute, or copy a whole list from Excel", "Categories you name yourself", "Size charts", "Sold-out sizes show as sold out", "A warning when something runs low"]],
  ["Payment", ["Cash on delivery", "Your own UPI ID", "Cards, UPI and net banking through your own Razorpay account", "You choose which ones to offer", "The money goes to you, not through us"]],
  ["Delivery", ["One charge for everyone, or different charges for different places", "Free delivery above an amount you set", "Shoppers check their pincode before they order", "Courier name and tracking number on every order"]],
  ["Shoppers", ["Order with or without an account", "Follow their order themselves", "Ask for a return", "Save what they like for later", "Discount codes", "Reviews only from people who bought", "A WhatsApp button to ask you anything"]],
  ["Your business", ["Each day's sales, and what sells most", "All your orders as a file for your accountant", "Printed bills", "Logins for your staff, who cannot see payments or settings", "A second step at sign-in, if you want it"]],
] as const;

// The project's name is no secret. The key that changes domains is only for the dashboard.
const ownDomains = !!process.env.DOMAINS_VERCEL_PROJECT;

const questions = [
  ["What do I need to start?", "A phone, your shop's name, and photos of what you sell. Add your UPI ID or Razorpay account if you want to be paid online."],
  ["Do I need to know computers?", "If you can use WhatsApp, you can use this. Everything is a short form, and it all works on your phone."],
  ["When do I pay?", "When you open your shop, for a month or a year ahead. Nothing is taken from your account by itself: we remind you before the time is over."],
  ["Do you take a share of my sales?", "No. You pay for your pack and nothing per order. If you connect Razorpay, they charge their own fee on online payments."],
  ["What will my shop's address be?", ownDomains ? "You choose the name, and it is ready at once. If you own a domain name, your shop can use that too." : "You choose the name, and it is ready at once. Using a domain name you already own is not possible yet; we are working on it."],
  ["Can my staff use it too?", "Yes. Invite them with a link. They can look after products and orders, but not payments or your shop's settings."],
  ["Can I change the design later?", "Any time. Your products, orders and customers stay exactly as they are."],
] as const;

const freeAddress = shopUrl("meenakshi").replace(/^https?:\/\//, "");

const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const heading = "text-balance font-display text-3xl font-semibold tracking-tight sm:text-4xl";

export default async function Website() {
  const plans = await getPlans();
  return (
    <div className="bg-white font-[family-name:var(--font-ui)] text-stone-900">
      <header className="bg-brand-50">
        <div className={`${wrap} flex items-center justify-between gap-3 py-4`}>
          <Wordmark />
          <nav aria-label="Main" className="flex items-center gap-1 text-sm font-semibold sm:gap-2">
            <a href="#dashboard" className="px-3 py-2 hover:text-brand-700 max-lg:hidden">How you run it</a>
            <a href="#features" className="px-3 py-2 hover:text-brand-700 max-md:hidden">What you get</a>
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
              <p className="mt-5 max-w-md text-lg leading-relaxed text-stone-700">For sarees, kurtis, lehengas and everything you stitch or stock. See yours now.</p>
            </TryDesigns>
          </div>
        </section>

        <section className={`${wrap} py-16 sm:py-24`}>
          <h2 className={heading}>Open in three steps</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
            {steps.map(([name, text], i) => (
              <li key={name} className="border-t-2 border-brand-600 pt-5">
                <p className="text-lg font-semibold"><span className="text-brand-600">{i + 1}.</span> {name}</p>
                <p className="mt-2 leading-relaxed text-stone-600">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="dashboard" className="scroll-mt-4 overflow-hidden bg-brand-900 py-16 text-white sm:py-24">
          <div className={wrap}>
            <h2 className={`${heading} max-w-2xl`}>Run it from your phone, between customers</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-brand-100">New orders wait at the top with one button each: packed, sent, delivered. Open the same dashboard on a computer when you want the whole picture.</p>
            <figure className="mt-10 sm:mt-14">
              <div className="relative pb-10 sm:pb-16 lg:pr-24">
                <Image unoptimized src={reportsPicture} alt="The reports page: sales of the last 30 days as a chart, with the number of orders and the average order" className="w-full rounded-lg max-sm:hidden sm:rounded-xl" />
                <Image unoptimized src={ordersPicture} alt="The orders page on a phone: each order with the customer, the total and a button to mark it packed"
                  className="mx-auto w-64 rounded-3xl border-4 border-stone-900 shadow-2xl shadow-black/50 sm:absolute sm:bottom-0 sm:right-4 sm:w-48 lg:right-0 lg:w-64" />
              </div>
              <figcaption className="mt-4 text-sm text-brand-200">The real dashboard, with a sample shop&apos;s orders.</figcaption>
            </figure>
          </div>
        </section>

        <section id="features" className={`${wrap} scroll-mt-4 py-16 sm:py-24`}>
          <h2 className={`${heading} max-w-2xl`}>Everything a clothes shop needs, and nothing to install</h2>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-stone-600">All of this is in both packs.</p>
          <div className="mt-10 grid gap-x-12 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([name, lines]) => (
              <div key={name}>
                <h3 className="border-b border-stone-300 pb-3 font-display text-2xl font-semibold text-brand-700">{name}</h3>
                <ul className="mt-4 space-y-2.5 leading-snug text-stone-700">
                  {lines.map((line) => <li key={line}>{line}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-brand-50 py-16 sm:py-24">
          <div className={`${wrap} grid items-center gap-8 md:grid-cols-2 md:gap-16`}>
            <div>
              <h2 className={heading}>An address with your name in it</h2>
              <p className="mt-4 max-w-md text-lg leading-relaxed text-stone-700">{ownDomains
                ? "Every shop gets a free address at once. If you own a domain name, your shop can use that instead."
                : "Every shop gets a free address at once. Put it on your bags, your bills and your Instagram page."}</p>
            </div>
            <ul className="divide-y divide-brand-200 rounded-2xl border border-brand-200 bg-white text-lg font-semibold">
              <li className="break-all px-5 py-5 sm:px-6">{freeAddress}<span className="mt-0.5 block text-sm font-normal text-stone-600">Free, with every pack</span></li>
              {ownDomains && <li className="break-all px-5 py-5 sm:px-6">meenakshiboutique.in<span className="mt-0.5 block text-sm font-normal text-stone-600">Your own domain name, if you have one</span></li>}
            </ul>
          </div>
        </section>

        {plans.length > 0 && (
          <section id="price" className={`${wrap} scroll-mt-4 py-16 sm:py-24`}>
            <div className={plans.length === 1 ? "grid items-center gap-10 md:grid-cols-2 md:gap-16" : ""}>
              <div>
                <h2 className={heading}>{plans.length === 1 ? "One price, every month" : "Prices"}</h2>
                <p className="mt-4 max-w-md text-lg leading-relaxed text-stone-600">No commission on your sales, however much you sell. You pay ahead, and nothing is taken by itself.</p>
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
                        {[many(limits.products, "product", "products"), `${limits.photoMb === -1 ? "Unlimited room" : showMb(limits.photoMb)} for photos`, "All three designs", "Cash on delivery, UPI and Razorpay", `You and ${many(limits.staffLogins, "staff login", "staff logins")}`, ...(limits.fullReports ? ["Sales reports for the whole year"] : [])].map((line) => (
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
            <h2 className={heading}>Questions boutique owners ask</h2>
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
            <p className="mx-auto mt-4 max-w-md text-lg leading-relaxed text-brand-50">Choose a name, pick a pack, and add your first product.</p>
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
            <a href="#dashboard" className="py-2 hover:text-brand-700">How you run it</a>
            <a href="#features" className="py-2 hover:text-brand-700">What you get</a>
            <a href="#price" className="py-2 hover:text-brand-700">Price</a>
            <a href="#questions" className="py-2 hover:text-brand-700">Questions</a>
            <a href={signUp} className="py-2 hover:text-brand-700">Open your shop</a>
            <a href={signIn} className="py-2 hover:text-brand-700">Sign in</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
