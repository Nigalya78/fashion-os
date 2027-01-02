import type { CSSProperties, ComponentProps, ReactNode } from "react";

export * from "./icons";

const variants = {
  primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-700",
  secondary: "border border-stone-300 bg-white text-stone-800 shadow-sm hover:bg-stone-50",
  danger: "text-red-700 hover:bg-red-50",
  ghost: "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
};

export type ButtonVariant = keyof typeof variants;

/** The button look, for links that should read as buttons. */
export function buttonClasses(variant: ButtonVariant = "primary", className = "") {
  return `inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`;
}

export function Button({ variant, className, ...props }: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button className={buttonClasses(variant, className)} {...props} />;
}

export const controlClasses =
  "mt-1.5 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm font-normal text-stone-900 shadow-sm placeholder:text-stone-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 aria-[invalid=true]:border-red-600 aria-[invalid=true]:ring-red-100";

const labelClasses = "block text-sm font-medium text-stone-700";

function Hint({ children }: { children?: ReactNode }) {
  return children ? <span className="mt-1 block text-xs font-normal text-stone-500">{children}</span> : null;
}

export function Field({ label, hint, ...props }: ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className={labelClasses}>
      {label}
      <input className={controlClasses} {...props} />
      <Hint>{hint}</Hint>
    </label>
  );
}

export function TextArea({ label, hint, ...props }: ComponentProps<"textarea"> & { label: string; hint?: string }) {
  return (
    <label className={labelClasses}>
      {label}
      <textarea className={controlClasses} {...props} />
      <Hint>{hint}</Hint>
    </label>
  );
}

export function Select({ label, ...props }: ComponentProps<"select"> & { label: string }) {
  return (
    <label className={labelClasses}>
      {label}
      <select className={controlClasses} {...props} />
    </label>
  );
}

export function Card({ children, title, description, className = "", flush = false }: {
  children: ReactNode; title?: string; description?: string; className?: string;
  /** No padding, for tables and lists that run to the edges. */
  flush?: boolean;
}) {
  return (
    <section className={`overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm ${className}`}>
      {title && (
        <header className="border-b border-stone-100 px-5 py-4">
          <h2 className="font-semibold text-stone-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-stone-500">{description}</p>}
        </header>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-stone-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-stone-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

const tones = {
  neutral: "bg-stone-100 text-stone-700 ring-stone-200",
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
  blue: "bg-blue-50 text-blue-700 ring-blue-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  red: "bg-red-50 text-red-700 ring-red-200",
};

export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>{children}</span>;
}

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">{icon}</span>
      <h2 className="mt-4 font-semibold text-stone-900">{title}</h2>
      {children && <p className="mt-1 max-w-sm text-sm text-stone-500">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Three or four numbers in a row. Two side by side on a phone, so the page itself is near. */
export function Stats({ children, four }: { children: ReactNode; four?: boolean }) {
  return <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${four ? "xl:grid-cols-4" : "max-sm:[&>:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-3"}`}>{children}</div>;
}

export function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <p className="text-sm text-stone-500">{label}</p>
      <p className="mt-1 break-words text-xl font-semibold tracking-tight text-stone-900 tabular-nums sm:mt-2 sm:text-2xl">{value}</p>
      {detail && <p className="mt-1 text-xs text-stone-500">{detail}</p>}
    </div>
  );
}

/** Column names for a `stack-table`, which shows each row as a card on a phone. */
export const stackLabels = (labels: unknown[]) =>
  Object.fromEntries(labels.map((label, i) => [`--c${i + 1}`, typeof label === "string" && label ? JSON.stringify(label) : "none"])) as CSSProperties;

/** A table that becomes a list of cards on a phone. Style cells with `th` and `td`. */
export function Table({ head, children, amounts, spare = [], className = "" }: { head: ReactNode[]; /** Columns that only a wide screen has room for. Give their cells `stack-skip max-xl:hidden`. */ spare?: number[]; /** Which column holds amounts, counted from 0. Its name sits on the right, over them. */ amounts?: number; children: ReactNode; className?: string }) {
  return (
    <div className="relative overflow-x-auto">
      <table style={stackLabels(["", ...head.slice(1)])} className={`stack-table w-full text-left text-sm [&_td]:px-3 [&_td]:py-3.5 [&_th]:px-3 [&_th]:py-3 xl:[&_td]:px-5 xl:[&_th]:px-5 ${className}`}>
        <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
          <tr>{head.map((h, i) => <th key={i} scope="col" className={`font-semibold ${i === amounts ? "whitespace-nowrap text-right" : ""} ${spare.includes(i) ? "max-xl:hidden" : ""}`}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-stone-100">{children}</tbody>
      </table>
    </div>
  );
}

export function Wordmark({ suffix }: { suffix?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 font-display text-lg font-semibold text-white">F</span>
      <span className="font-display text-xl font-semibold tracking-tight">FashionOS</span>
      {suffix && <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-stone-600">{suffix}</span>}
    </span>
  );
}

/** Split sign-in screen: brand panel beside the form. */
export function AuthShell({ title, subtitle, headline, points, children, suffix }: {
  title: string; subtitle: string; headline: string; points: string[]; children: ReactNode; suffix?: string;
}) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand-900 p-12 text-white lg:flex">
        <div aria-hidden className="absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full border border-white/10" />
        <div aria-hidden className="absolute -right-10 -top-10 h-72 w-72 rounded-full border border-white/10" />
        <div aria-hidden className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <p className="relative font-display text-xl font-semibold">FashionOS</p>
        <div className="relative max-w-md">
          <p className="font-display text-4xl font-semibold leading-tight">{headline}</p>
          <ul className="mt-8 space-y-3 text-brand-100">
            {points.map((point) => (
              <li key={point} className="flex gap-3">
                <span aria-hidden className="mt-2.5 h-1.5 w-1.5 flex-none rounded-full bg-brand-200" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-brand-200">Online stores for women&apos;s boutiques</p>
      </aside>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-10 lg:hidden"><Wordmark suffix={suffix} /></div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mb-8 mt-1.5 text-sm text-stone-500">{subtitle}</p>
          {children}
        </div>
      </section>
    </main>
  );
}
