import { getPlatformSettings } from "@fashionos/core";

/** What FashionOS wants every seller to know, if anything. Without it the page is still a page. */
export async function PlatformNotice() {
  const notice = await getPlatformSettings().then((s) => s.notice, () => "");
  return notice ? <p role="status" className="whitespace-pre-line break-words rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 print:hidden">{notice}</p> : null;
}
