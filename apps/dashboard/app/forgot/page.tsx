import { emailReady, whatsappUrl } from "@fashionos/core";
import { AuthShell, buttonClasses } from "@fashionos/ui";
import Link from "next/link";
import { ForgotForm } from "@/components/forgot-form";

// Read on each visit, so it can be changed without building again.
export const dynamic = "force-dynamic";

export default function Forgot() {
  const phone = /^[6-9]\d{9}$/.test(process.env.SUPPORT_WHATSAPP ?? "") ? process.env.SUPPORT_WHATSAPP! : "";
  const email = process.env.SUPPORT_EMAIL ?? "";
  return (
    <AuthShell title="Forgot your password?" subtitle="We send a link to the email you sign in with. You choose a new password there."
      headline="Your boutique, open online." points={["Your own shop address", "Products with sizes, colours and stock", "Orders and payments in one place"]}>
      {emailReady() && <div className="mb-6"><ForgotForm /></div>}
      <p className="text-sm leading-relaxed text-stone-600">{emailReady() ? "No longer have that email? " : ""}Ask FashionOS support for a new password link, and tell us your shop&apos;s name and your sign-in email. Your shop stays open meanwhile.</p>
      {(phone || email) && (
        <div className="mt-5 flex flex-wrap gap-2">
          {phone && <a href={whatsappUrl(phone, "Hello, I forgot my FashionOS password. My shop is: ")} target="_blank" rel="noreferrer" className={buttonClasses()}>Ask on WhatsApp</a>}
          {email && <a href={`mailto:${email}?subject=${encodeURIComponent("Forgot my FashionOS password")}`} className={buttonClasses("secondary")}>Ask by email</a>}
        </div>
      )}
      <p className="mt-6 text-sm"><Link href="/sign-in" className="inline-block py-1 font-semibold text-brand-700 hover:underline">Back to sign in</Link></p>
    </AuthShell>
  );
}
