import { siteUrl } from "@/lib/site";

export async function GET() {
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL("/sitemap.xml", await siteUrl()).href}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
