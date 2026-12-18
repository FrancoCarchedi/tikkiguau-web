# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

TikkiGuau: custom dog/cat collars and leashes (Argentina). One Next.js 16 (App Router, React 19, TS) app containing the public site (landing + `/disenar` designer + `/mayorista` wholesale) and the admin CMS (`/admin`). Deploys to Vercel. UI copy is Spanish (Argentina); code identifiers are English. `openspec/config.yaml` holds the detailed project context and the OpenSpec workflow rules (specs in `openspec/specs/`, changes in `openspec/changes/`). Read it before proposing larger changes.

The sibling repo `tikkiguau-tiendas` shares the same Neon database (`users`, `Order`, `Store` tables). It is out of scope: don't modify it, and be careful with schema changes to shared tables.

## Commands

```bash
npm run dev              # next dev
npm run build            # prisma generate && next build
npm run lint             # eslint
npm test                 # vitest run (only lib/**/*.test.ts, node env)
npx vitest run lib/gallery/plan-gallery-save.test.ts   # single test file
npx vitest run -t "name"                               # single test by name
npm run seed             # admin user (needs ADMIN_NAME/EMAIL/PASSWORD)
npm run seed:wholesale   # wholesale price rules/settings
npm run seed:gallery     # initial gallery images
npx prisma migrate dev   # after editing prisma/schema.prisma
```

The Prisma client is generated into `app/generated/prisma` (not `node_modules`); run `npx prisma generate` after schema changes. `prisma.config.ts` reads `DATABASE_URL` via `lib/env.ts`.

## Architecture

- **Env**: all env vars are validated with zod in `lib/env.ts` (throws at import on invalid values). Add new vars there. MP, Resend and Vercel Blob vars are optional, so features degrade when they are missing.
- **Data layer**: Prisma 7 with the Neon adapter (`lib/prisma.ts`). Auth is Better Auth (email/password, Prisma adapter) at `app/api/auth/[...all]`. There is a single admin user.
- **Layering convention** (follow it for new CMS features): Prisma schema + migration → seed → API route in `app/api/<resource>` → TanStack Query + Axios hook in `app/admin/(protected)/hooks/use-<resource>.ts` → admin UI under `app/admin/(protected)/` → public consumers in `components/web/` / `components/designer/`.
- **API auth**: admin write routes must check the session (`auth.api.getSession({ headers: await headers() })`; `lib/catalog/require-admin.ts` has a helper). Validate payloads with zod. Public POST `/api/orders` is guest checkout.
- **Catalog is CMS-driven**: colors, letters (A–Z fixed, only colors configurable), emojis (metadata in DB, SVG components by key in `components/designer/custom-emojis/`), product and shipping prices. UI reads it through `CatalogProvider` / `lib/catalog/`. Don't hardcode prices or colors. `lib/catalog/static-fallback.ts` and `types/collar.ts` hold fallbacks and seed values.
- **Orders**: guest checkout, `storeId: null`, status `PENDING → APPROVED → REJECTED → DELIVERED`, order number `TK-XXXX`. Each order stores a snapshot in `orderItems` (JSON) and `totalAmount`; these are never recalculated when the catalog changes. Totals are computed on the server (`lib/orders/`). Payment is either `TRANSFER` or `MERCADOPAGO` (Checkout Pro, +10% on products and shipping; the webhook is in `app/api/mercadopago/webhook` and `/pago/success` syncs the result). Emails use Resend + React Email (`emails/`), and failures to send never fail the order.
- **Wholesale** (`/mayorista`, `/admin/mayorista`): isolated tables (`wholesale_price_rules`, `wholesale_settings`, `wholesale_orders`, number `WH-<n>`). The server recalculates the snapshot. Pure logic with tests lives in `lib/wholesale/`. The page is not linked from the home.
- **Gallery** (`/admin/galeria`): images in Vercel Blob through client upload (`app/api/gallery/upload`) and read through the proxy `/api/gallery/media/...`. Blob prefixes are `gallery/production/` and `gallery/development/` (store shared across environments; `GALLERY_STORAGE_ENV` forces one). Table `gallery_images`. Rules: rows of 3 active images, 3–12 active, 18 total. Atomic save (`plan-gallery-save`), dnd-kit drag and drop, draft state via a reducer. All of it is pure, tested logic in `lib/gallery/`.
- **Testing scope**: vitest only includes `lib/**/*.test.ts`. Put testable logic in `lib/` as pure functions rather than in components or hooks.

## OpenSpec workflow

Changes follow spec-driven development with the `openspec` CLI (v1.4.1). The project rules and context are in `openspec/config.yaml`. Slash commands (`.claude/commands/`) and skills (`.claude/skills/openspec-*`) were copied from `.cursor/`:

- `/opsx-explore`: think through an idea or problem; no code is written.
- `/opsx-propose`: create a change in `openspec/changes/<name>/` with proposal, design, specs and tasks.
- `/opsx-apply`: implement the change's tasks and tick them off in `tasks.md`.
- `/opsx-sync`: merge a change's delta specs into `openspec/specs/` without archiving.
- `/opsx-archive`: finish a change and move it to `openspec/changes/archive/`.

Proposals must include "Non-goals" and "Impacto en datos existentes", and must state whether the shared DB with `tikkiguau-tiendas` is touched. Task order is schema → migration → seed → API → hooks → admin UI → consumers.

## Conventions

- Path alias `@/` maps to the repo root. Strict TS, avoid `any`.
- Admin UI: react-hook-form + zod, shadcn/ui components (`components/ui`), sonner toasts. Query keys live in `lib/<domain>/query-keys.ts`.
- Brand color `#C70F11`; theme variables `--brand-*` in `app/globals.css`.
- `README.md` is a Spanish product brief and is Windows-1252 encoded. Don't rewrite it with tools that assume UTF-8.
