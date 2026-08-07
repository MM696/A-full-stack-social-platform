# Developer Setup

## Prerequisites

Node.js 22+, pnpm 9 (`corepack enable`), Git.

## First-time setup

```bash
git clone <repo-url> && cd chirp
corepack enable && pnpm install
pnpm exec playwright install chromium
pnpm run proto:generate
pnpm exec turbo run routes:generate --filter=@chirp/client-user --filter=@chirp/client-admin
pnpm run db:generate && pnpm run db:migrate && pnpm run db:seed
```

Husky installs the pre-commit hook automatically via `pnpm install`.

## Daily development

```bash
pnpm run dev          # API (3001) + user (3000) + admin (3002)
pnpm run dev:api      # API only | dev:user | dev:admin for single apps
```

Seed logins: `alice@test.com` / `password123`, admin `admin@chirp.com` / `admin123`.

## Validation

```bash
pnpm run lint && pnpm run typecheck && pnpm run test:unit && pnpm run build
pnpm run test:e2e     # Playwright (requires services or the e2e runner)
pnpm exec turbo run build --affected   # changed packages + dependents only
```

Pre-commit: Biome on staged files + typecheck for affected packages.

## CI

PRs and pushes to `main` run install → proto/routes generate → lint → typecheck → unit tests → build (`--affected`).

## Reset

```bash
pnpm run clean && rm -f chirp.db* && pnpm install && pnpm run proto:generate
pnpm run db:migrate && pnpm run db:seed
```
