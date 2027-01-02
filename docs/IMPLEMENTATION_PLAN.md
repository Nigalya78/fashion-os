# Implementation plan

Follows the blueprint's 14 weeks. Week numbers assume two developers working steadily.

## Gaps found in the blueprint's schedule

These are in its "Phase 1: launch" feature map or plan table but in **no week** of its build plan.
They are placed below (marked **+**). Expect 14 weeks to be tight, more so for one developer.

Coupons, shipping rates, collections, CSV import, size charts, SEO, Tamil and English, staff
invites, order tracking and cancel, sales reports, low-stock alerts, password reset, admin two-step
login, rate limiting.

The schema also has nowhere yet to keep shipping rates or subscription state (Razorpay ids, grace
period). Both need migrations (weeks 4 and 12).

## Schedule

| Week | Build | Done when | Status |
| --- | --- | --- | --- |
| 1 | Monorepo, login, stores, RLS, CI, subdomain storefront | Two test shops cannot see each other's data | **Done locally.** CI written, not yet run on GitHub |
| 2–3 | Categories, **+**collections, products, variants, R2 image upload, **+**CSV import, **+**size charts, first theme, cursor pagination, cache tags and signed refresh endpoint, **+**SEO | 1,000-product shop loads quickly on a phone | Categories and products done. Photos, CSV import (up to 500 products at a time), size charts, SEO and a photo storage limit for each plan done too. Collections and the 1,000-product check to do. |
| 4–5 | Cart, server-side totals, COD, orders, stock, **+**coupons, **+**shipping rates, **+**rate limiting | Two people buy the last item: one succeeds | Cart, COD, orders, stock and flat/free-above delivery done. Coupons, pincode rates, GST and IP rate limiting to do |
| 6 | Razorpay (shop's own keys for pilot), webhooks, unpaid-order job, invoices, messages, **+**tracking and cancel, **+**low-stock alert | A repeated webhook changes nothing | Razorpay with own keys, webhook, unpaid-order job, refunds, tracking and cancel done. Messages to do |
| 7 | Custom domains (Vercel API, DNS records, verification job) | A real domain goes live from the dashboard | **Built.** Works once the `DOMAINS_VERCEL_*` keys are set. Not yet tried with a real domain. |
| 8–9 | Theme settings, section registry, 15 sections, menus, **+**Tamil and English | Two shops look different without code | Palettes and styles done early. Own colour, heading letters, menu links, logo, banners, sections and policy words done; Tamil to do. |
| 10–11 | Editor: drag, preview token, draft, publish, restore | An owner rebuilds the home page unaided | |
| 12 | Billing, plan enforcement, platform admin actions, **+**staff invites, **+**sales reports, **+**password reset, **+**admin two-step login | You can change a limit or pause a shop in one click | Plan limits, platform admin actions, staff invites, sales reports and admin two-step login done. The monthly fee (`BILLING_RAZORPAY_*`) and emails (`EMAIL_*`) are built and start once their keys are set. Not yet tried with real keys. |
| 13–14 | Restore test, monitoring, pilot with 3 boutiques | Each pilot shop takes a real paid order | FashionOS's own website at the root address done. |

## Weeks 2–3 in order

1. `core/catalogue`: category and product services, all through `withStore`, enforcing the plan's
   product limit at save time.
2. Dashboard screens: categories, then products with variants.
3. R2 presigned upload with type and size limits, WebP resize.
4. Storefront: collection and product pages, 24 per page by cursor.
5. CSV import as a background job.
6. Caching with per-shop and per-product tags, plus the dashboard-to-storefront refresh endpoint.
7. Seed 1,000 products and measure on a throttled phone profile.

## Needs you, not code

Start these now; they depend on other people.

- [ ] 3 boutiques agree to a paid pilot (the blueprint's gate before week 1).
- [ ] Ask Razorpay what an unregistered business needs for Technology Partner KYC.
- [ ] WhatsApp Business number and message templates.
- [ ] CA advice on GST, plus terms, privacy policy and data deletion steps.
- [ ] Choose the brand name and domain.
- [ ] Accounts: GitHub, Neon, Vercel, Cloudflare R2 (needed from week 2).
