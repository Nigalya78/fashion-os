import { resolve } from "node:path";
import { config } from "dotenv";
import type { NextConfig } from "next";

// One .env at the repository root for all three apps. On Vercel, project env vars are used.
config({ path: resolve(process.cwd(), "../../.env"), quiet: true });

// Online, one address holds all three apps, and ADMIN_URL ends in this one's place, such as /app. Here it has a port of its own.
const basePath = new URL(process.env.ADMIN_URL || "http://localhost:3002").pathname.replace(/\/+$/, "");

// Everything comes from our own origin. Next.js needs inline scripts, and eval in development.
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  transpilePackages: ["@fashionos/core", "@fashionos/db", "@fashionos/themes", "@fashionos/ui"],
  poweredByHeader: false,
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
    ];
  },
};

export default nextConfig;
