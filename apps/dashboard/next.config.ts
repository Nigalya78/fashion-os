import { resolve } from "node:path";
import { config } from "dotenv";
import type { NextConfig } from "next";

// One .env at the repository root for all three apps. On Vercel, project env vars are used.
config({ path: resolve(process.cwd(), "../../.env"), quiet: true });

// Online, one address holds all three apps, and DASHBOARD_URL ends in this one's place, such as /app. Here it has a port of its own.
const basePath = new URL(process.env.DASHBOARD_URL || "http://localhost:3001").pathname.replace(/\/+$/, "");

// Everything comes from our own origin. Next.js needs inline scripts, and eval in development.
const dev = process.env.NODE_ENV !== "production";
// Photos come from our own origin, or from the storage bucket's public address.
const media = process.env.MEDIA_PUBLIC_URL ? ` ${new URL(process.env.MEDIA_PUBLIC_URL).origin}` : "";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${media}`,
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Only the pages where an owner pays FashionOS may load Razorpay's payment window.
const payCsp = csp
  .replace("script-src 'self'", "script-src 'self' https://*.razorpay.com")
  .replace("img-src 'self'", "img-src 'self' https://*.razorpay.com")
  .replace("connect-src 'self'", "connect-src 'self' https://*.razorpay.com")
  .replace("form-action 'self'", "form-action 'self' https://*.razorpay.com") + "; frame-src https://*.razorpay.com";

const nextConfig: NextConfig = {
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  transpilePackages: ["@fashionos/core", "@fashionos/db", "@fashionos/themes", "@fashionos/ui"],
  poweredByHeader: false,
  // One photo per upload; the browser shrinks it first.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: csp },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
        ],
      },
      { source: "/:shop/:what(plan|domain)/pay", headers: [{ key: "Content-Security-Policy", value: payCsp }] },
    ];
  },
};

export default nextConfig;
