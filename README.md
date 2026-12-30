# FashionOS

Online stores for women's boutiques, each on its own domain, run from one backend.
"FashionOS" is a working name taken from the folder.

- [Architecture](docs/ARCHITECTURE.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)

## Run it locally

Needs Node 22.12+ (npm comes with it). No Docker or Postgres install is needed.

```sh
npm install
cp .env.example .env      # skip if .env exists; set BETTER_AUTH_SECRET
npm run db:generate
npm run db:start          # keep this terminal open
npm run db:setup          # second terminal: migrations, app role, plans, two demo shops
npm run dev
```

| URL | What |
| --- | --- |
| http://priya.localhost:3000 and http://meena.localhost:3000 | Demo shops |
| http://localhost:3001 | Shop dashboard: sign up, create a shop |
| http://localhost:3002 | Platform admin. Sign up on the dashboard first, then `npm run admin:grant -- you@example.com`. The first sign-in sets up two-step login |

## Checks

```sh
npm run typecheck
npm test        # starts its own throwaway Postgres
npm run build
```

## Adding a shop-owned table

Give it `storeId`, relate it with `(storeId, id)`, and enable RLS for it in a new migration.
`packages/db/test/isolation.test.ts` fails if RLS is missed.
