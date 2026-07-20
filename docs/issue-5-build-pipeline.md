# Issue 5: Build Pipeline & Developer Experience

## Turbo config audit (before → after)

| Task | Issue | Fix |
|------|-------|-----|
| `lint` | `dependsOn: ["^build"]` forced full builds before Biome — slow and unnecessary | Removed dependency; lint is source-only |
| `typecheck` | Only `^build`, no ordering among deps | Added `^typecheck` so dependency packages typecheck before dependents |
| `test:e2e` | Cached despite hitting live servers + shared DB | Set `cache: false` |
| `db:*` | Migrations/seeds cached — stale DB state risk | Set `cache: false` |
| Global | Proto/biome/lockfile changes didn't invalidate cache | Added `globalDependencies` |

## CI pipeline (`.github/workflows/ci.yml`)

Fail-fast single job, ordered by cost:

1. `pnpm install --frozen-lockfile`
2. `pnpm run proto:generate` — generated proto is gitignored
3. `pnpm run proto:generate` — generated proto is gitignored
4. `pnpm exec turbo run routes:generate --filter=@chirp/client-user --filter=@chirp/client-admin`
5. `pnpm run lint` — Turbo Biome in client-user, client-admin, and ui
6. `turbo run typecheck --affected`
7. `turbo run test:unit --affected`
8. `turbo run build --affected`

`TURBO_SCM_BASE` is set to the PR base SHA (or previous commit on push) so only changed packages and dependents run.

## Pre-commit (Husky + lint-staged)

- **Biome** on staged `*.{ts,tsx,js,jsx,json}` — auto-fixes formatting/issues
- **Turbo typecheck** with `--filter=...[HEAD]` — only packages touched by staged changes

Unit tests and builds are left to CI to keep commits fast.

## Root script changes

- `pnpm run lint` → `turbo run lint` (packages with lint scripts; no longer blocked on `^build`)

## Additional fixes uncovered by CI

- **`routes:generate`** — TanStack Router CLI generates `routeTree.gen.ts` (gitignored) before client typecheck
- **Lint** — React `useCallback`/`useEffect` ordering in client routes; hook fixes in FollowButton/BookmarkButton
- **Types** — grpc-client trace interceptor generics; handler-wrapper accepts service interfaces; admin mock user status union

## Files added/changed

| File | Purpose |
|------|---------|
| `.github/workflows/ci.yml` | PR validation pipeline |
| `.husky/pre-commit` | Staged lint + typecheck |
| `turbo.json` | Task graph fixes |
| `docs/DEVELOPMENT.md` | Setup guide (<50 lines) |
| `apps/*/tsr.config.json` | Route generation config |
