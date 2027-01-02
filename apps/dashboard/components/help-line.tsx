import { getPlatformSettings, whatsappUrl } from "@fashionos/core";

/** How to reach FashionOS, for people who have no shop yet and so no Help page. Nothing until the details are in the admin settings. */
export async function HelpLine({ message, className = "" }: { message: string; className?: string }) {
  const { supportPhone, supportEmail } = await getPlatformSettings();
  if (!supportPhone && !supportEmail) return null;
  const link = "inline-block py-1 font-semibold text-brand-700 hover:underline";
  return (
    <p className={`text-sm text-stone-500 ${className}`}>
      Need help?{" "}
      {supportPhone && <a href={whatsappUrl(supportPhone, message)} target="_blank" rel="noreferrer" className={link}>WhatsApp us</a>}
      {supportPhone && supportEmail && " or "}
      {supportEmail && <a href={`mailto:${supportEmail}?subject=${encodeURIComponent("Question about FashionOS")}`} className={link}>{supportPhone ? "email" : "Email us"}</a>}
    </p>
  );
}
