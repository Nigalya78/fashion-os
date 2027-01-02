import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { policy, policyNames, type PolicyName } from "@/lib/policies";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string; policy: string }> };

async function load(params: Props["params"]) {
  const { host, policy: name } = await params;
  if (!Object.hasOwn(policyNames, name)) notFound();
  return { store: await getStore(host), name: name as PolicyName };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: policyNames[(await load(params)).name] };
}

export default async function Policy({ params }: Props) {
  const { store, name } = await load(params);
  if (store.status === "PAUSED") return null;
  return (
    <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-[13rem_1fr]">
      <nav aria-label="Policies" className="md:order-first">
        <ul className="flex flex-wrap gap-2 md:flex-col">
          {Object.entries(policyNames).map(([key, title]) => (
            <li key={key}>
              <Link href={`/policies/${key}`} aria-current={key === name ? "page" : undefined}
                className={`block rounded-[var(--shop-button-radius)] px-3 py-2 text-sm font-semibold ${key === name ? "bg-[var(--shop-primary)] text-white" : "border border-current/15 hover:border-[var(--shop-primary)]"}`}>{title}</Link>
            </li>
          ))}
        </ul>
      </nav>
      <article>
        <h1 className="shop-heading text-3xl font-semibold">{policyNames[name]}</h1>
        <div className="mt-6 space-y-6">
          {policy(name, store).map((s) => (
            <section key={s.title}>
              {s.title && <h2 className="font-semibold">{s.title}</h2>}
              <p className="mt-1 whitespace-pre-line break-words leading-relaxed opacity-80">{s.text}</p>
            </section>
          ))}
        </div>
        <p className="mt-8 border-t border-current/15 pt-5 text-sm">Questions? <Link href="/contact" className="font-semibold text-[var(--shop-primary)] underline">Contact us</Link></p>
      </article>
    </div>
  );
}
