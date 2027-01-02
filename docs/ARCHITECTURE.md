# Architecture

FashionOS (working name) is a multi-tenant store platform for women's boutiques: one codebase,
one backend, one database, and a separate domain for every shop. This document records how the
"Boutique Commerce SaaS" blueprint is implemented, and where the code differs from it.

## System

```mermaid
flowchart TD
  S[Shoppers<br/>shop domains] --> SF[apps/storefront :3000]
  O[Shop owners and staff] --> DB_APP[apps/dashboard :3001]
  P[Platform admin] --> AD[apps/admin :3002]
  SF --> CORE[packages/core]
  DB_APP --> CORE
  AD --> CORE
  CORE --> DBPKG[packages/db]
  DBPKG --> PG[(Postgres / Neon)]
```

| Part | Responsibility | Must not |
| --- | --- | --- |
| `apps/*` | HTTP, pages, sessions | Contain business rules |
| `packages/core` | Shops, plans, hosts, money, auth setup; later cart, orders, payments | Import Next.js |
| `packages/db` | Schema, migrations, row-level security, `withStore()` | Know about HTTP |
| `packages/themes` | Theme settings; later the section registry | Accept scripts, CSS or HTML from owners |
| `packages/ui` | Shared components | Fetch data |

## Request flow (storefront)

1. `proxy.ts` normalises the `Host` header and rewrites to `/s/<host>/...`.
2. `findStoreByHost` resolves `<slug>.ROOT_DOMAIN`, or a custom domain whose status is `VERIFIED`.
3. An unknown host is a 404. A paused shop shows a holding message.
4. The theme is applied as CSS variables from validated settings.

## Cart and checkout

- The cart is a per-shop cookie holding only variant ids and quantities.
- The shop site uses route handlers, **not server actions**: a server action's redirect is
  fetched internally under the wrong host, so the proxy loses the shop. Every new POST handler
  must call `isSameOrigin`.
- `placeCodOrder` runs in one transaction: conditional stock update, totals from the database,
  order and items. A checkout key makes a repeated submit return the same order.
- A phone number can place 5 orders an hour. This is a brake, not real rate limiting.

## Products, sizes and variants

A **variant** is a different look: a colour, or the seller's own kind of choice (`Variant.extra`,
named by `Product.optionName`). A **size** is the same item, so it does not count as a variant; the
shop shows the stack icon only for two or more looks (`variantCount`). Each row of the `Variant`
table is one thing that can be in stock: one look in one size. Plan limits count these rows.

`Variant.isActive` hides a combination from shoppers. `Product.minPricePaise` is kept by a
database trigger so listings can sort and filter by price. A photo lists the looks it shows
(`ProductImage.variants`); an empty list means all of them.

## What a shopper's browser remembers

No shopper accounts: cart, wishlist, discount code and (if ticked) delivery details are
`httpOnly` cookies, one set per shop domain. An order is found again with its number and the
phone number it was placed with, limited to 10 tries in 10 minutes.

## Tenant isolation

Layers, each of which holds if the one above has a bug:

1. **Where `storeId` comes from:** the host (storefront) or the signed-in membership (dashboard).
   Never the request body.
2. **`withStore(storeId, fn)`:** sets `app.store_id` for one transaction. It is the only way to
   query shop-owned tables, and it refuses a database role that bypasses RLS.
3. **Row-level security,** forced, on all 15 shop-owned tables. No context means no rows.
4. **Composite foreign keys** `(storeId, id)`: a row cannot point at another shop's row.
   Foreign-key checks ignore RLS, so this closes that gap in the database itself.
5. **A test** that fails if a new table with `storeId` is added without RLS.

Platform tables (Plan, Store, Domain, User, Membership, Invite, WebhookEvent, AuditLog and the
login tables) have no RLS. They are guarded in code. **Any new query on them needs an explicit
membership or admin check.** In the database, `app_user` also cannot edit plans, change or delete
audit entries, or make anyone a platform admin.

## Roles and connections

| Variable | Role | Used by |
| --- | --- | --- |
| `DATABASE_URL` | `app_user` (RLS applies) | All three apps |
| `DATABASE_ADMIN_URL` | Owner | Migrations, seed, `admin:grant`. Never set this on a deployed app |

## Data rules

- Money is whole paise (`Int`).
- `OrderItem` copies title and price, so old orders survive edits.
- Stock cannot go below zero (database check). Checkout will use a conditional `UPDATE`.
- Plan limits are rows in `Plan`, with per-shop `planOverrides`. Seeding never overwrites them.
- An account can own one shop; each shop has its own plan.
- Two packs, Starter and Growth, paid a month or a year ahead; a year costs ten months. The owner chooses
  one while opening the shop, and can move up by paying the difference for the time left.

## Differences from the blueprint

| Blueprint | Here | Reason |
| --- | --- | --- |
| Prisma Neon adapter | `@prisma/adapter-pg` | One driver for local, CI and Neon (use Neon's pooled connection string) |
| Load `categoryId` first to check ownership | Composite foreign keys as well | The database enforces it even if code forgets |
| `schema.prisma`, `rls.sql` supplied | Written for this repo; RLS is a migration | The files were not attached |
| pnpm | npm workspaces | The team uses npm |
| TypeScript (no version) | 5.9 | TypeScript 7 is out but has not been tried with this stack |

## Deployment (not done yet)

Three Vercel projects from this repository, each with its app folder as root directory. Only the
storefront holds shop domains. Product photos need a Cloudflare R2 bucket (see `.env.example`). Neon project with `dev` and `production` branches. Wildcard
subdomains need the brand domain on Vercel nameservers.

## Known gaps before any real user

- No email verification or password reset.
- Admin accounts must use two-step login. An admin who has not set it up yet does so at first
  sign-in, so grant admin only just before that person signs in.
- Rate limits (login, cart, checkout) are counted per server instance; Upstash is still to be added.
- The Content-Security-Policy still allows inline scripts, which Next.js needs without nonces.
- Caching is a 30-second per-instance cache of listings and categories; product pages are not cached.

## The home page

`Store.home` holds what a seller puts on their home page: an announcement, up to six banners
and which sections show. Sellers choose words, pictures and switches, never HTML or CSS, and a
banner can only link to a page of their own shop. A banner with first and last days shows only
between them (Indian time). Live banners replace the standard top picture.

## Small screens

Below 1024px the dashboard shows a top bar, a bottom tab bar and a menu. Below 640px a table with
the `stack-table` class shows each row as a card; `stackLabels` gives the cards their column names.
