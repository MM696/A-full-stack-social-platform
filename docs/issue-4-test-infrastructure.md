# Issue 4: Test Infrastructure & Coverage Audit

## Summary

The test suite mixes solid patterns (handler mocks, query-counter perf tests, Playwright hydration helpers) with structural isolation bugs and large coverage gaps in API services and error paths. This document catalogs findings; isolation fixes are applied in `apps/api/tests/setup.ts` and both Playwright configs.

---

## API Unit Tests

### Test layout

| Layer | Files | Notes |
|-------|-------|-------|
| Service tests | 9 files | auth, posts, comments, likes, follows, post-counts, password.security, query.performance |
| Handler tests | 5 files | auth, posts, comments, likes, admin — all mock services |
| Middleware / lib | 4 files | auth.security, errors, handler-wrapper, logger |
| Infrastructure | 2 files | query-counter helper, db-isolation regression |

**Total:** 18 test files under `apps/api` (173 tests after isolation fix).

### Untested services (no dedicated unit tests)

| Service | Handler test? | E2E coverage? |
|---------|---------------|---------------|
| `feed.service.ts` | No | Yes (feed.spec.ts) |
| `bookmarks.service.ts` | No | Yes (bookmarks.spec.ts) |
| `search.service.ts` | No | Yes (search.spec.ts) |
| `users.service.ts` | No | Yes (profile.spec.ts) |
| `notifications.service.ts` | No | Yes (notifications.spec.ts) |
| `mentions.service.ts` | No | Partial (mentions.spec.ts) |
| `admin.service.ts` | Handler only (mocked) | Yes (client-admin E2E) |

`query.performance.test.ts` exercises feed, bookmarks, and users indirectly via real DB queries. `post-counts.test.ts` covers the shared batch-count utility used by those services.

### Untested handlers

Six of eleven gRPC handlers have no handler-level tests:

- `feed.handler.ts`
- `bookmarks.handler.ts`
- `search.handler.ts`
- `users.handler.ts`
- `notifications.handler.ts`
- `follows.handler.ts`

Existing handler tests mock the service layer entirely, so handler wiring, auth checks, and error-to-response mapping for these six paths are unverified at the unit level.

### Untested error paths

Handler tests cover auth-token and permission errors well for posts, comments, likes, and admin. Gaps remain at the **service layer**:

| Service | Throws / errors | Tested? |
|---------|-----------------|---------|
| `auth.service` | Duplicate email, invalid credentials, banned user | Partial (security + basic happy path) |
| `posts.service` | Author-only edit/delete, edit window, length limit | Yes (handler mocks) |
| `admin.service` | Ban admin, invalid role, delete admin | Handler mocks only |
| `feed.service` | Auth required for home feed | No |
| `bookmarks.service` | Auth required | No |
| `notifications.service` | Ownership / not-found | No |
| `follows.service` | Self-follow, duplicate | No |
| `search.service` | Empty query edge cases | No |
| `users.service` | Profile not found | No |
| `mentions.service` | Parsing edge cases | No |

After Issue 3, unhandled throws are normalized by `handler-wrapper.ts` (`handler-wrapper.test.ts` covers that path). Service-level error semantics remain largely untested for the six services above.

---

## Test Isolation Issues (Fixed)

### API unit tests — shared in-memory database

**Problem:** `apps/api/tests/setup.ts` created a single `:memory:` SQLite client when the `vi.mock` factory ran. Vitest runs test **files** in parallel by default, so all files shared one database. `beforeEach` issued `DELETE FROM …` on that shared instance — one file could wipe or observe another file's rows mid-test.

The comment said "unique per test file" but the implementation was a process-wide singleton.

**Fix:**

1. Extract schema bootstrap to `tests/test-db.ts`.
2. Use `vi.hoisted()` to hold mutable DB state.
3. Mock `../src/db` with getters so imports always resolve to the current instance.
4. `beforeEach` closes the prior client and creates a fresh `:memory:` database with a full schema — true per-test isolation, safe under parallel file execution.
5. Regression test: `tests/db-isolation.test.ts` asserts each test starts with zero rows.

### Client E2E — shared seeded SQLite

**Problem:** Playwright configs used `fullyParallel: true` and `workers: undefined` locally (defaults to ~50% CPU cores). All workers hit the same dev API backed by `chirp.db` seed data. Tests log in as `alice@test.com`, create posts, toggle likes, etc. — parallel workers mutate the same rows and produce order-dependent failures.

CI already forced `workers: 1`; local runs did not.

**Fix:** Both `apps/client-user/playwright.config.ts` and `apps/client-admin/playwright.config.ts` now set `workers: 1` and `fullyParallel: false`, with comments explaining the shared-database constraint.

**Remaining E2E limitations (documented, not fixed in this task):**

- `reuseExistingServer: true` can attach to a stale dev server with accumulated mutations.
- Most specs use hardcoded seed users instead of `uniqueId()`-scoped data.
- Admin and user helper files duplicate overlay/hydration logic (`waitForHydration`, vite-error-overlay CSS) with slightly different login flows.

---

## Test Helper Patterns

### API (`apps/api/tests/helpers.ts`)

**Encourages good testing:**

- Factory functions (`createTestUser`, `createTestPost`, …) generate unique IDs by default — no hardcoded emails.
- Covers all major join tables including bookmarks.

**Discourages / gaps:**

- No helper for notifications, reports, or audit logs — tests that need them must inline inserts.
- `createTestUser` does not expose the plaintext password in the return value (callers must remember the default `"password123"`).
- No shared JWT/session helper for authenticated service calls (handler tests mock auth instead).

### API (`apps/api/tests/query-counter.ts`)

Good pattern: wraps Drizzle `client.execute` to count SQL statements — enabled targeted performance regression tests in Issue 2.

**Coupling note (fixed):** `query.performance.test.ts` originally wrapped `client` at module load. Per-test DB resets required re-binding the counter in `beforeEach` so counts attach to the active client.

### Client user E2E (`tests/e2e/fixtures/test-helpers.ts`)

**Encourages good testing:**

- `uniqueId()` for registration tests.
- `waitForHydration` + vite overlay suppression handles TanStack/Nitro dev quirks.
- `loginAs` verifies session via logout button visibility.

**Discourages good testing:**

- `TEST_USERS` hardcodes seed credentials — most specs depend on shared DB state rather than creating isolated users.
- `createPost` asserts content visible on page but returns nothing (no post ID for follow-up navigation).
- `loginAs` always reloads after login — masks session timing bugs but adds latency to every test.

### Client admin E2E (`tests/e2e/fixtures/test-helpers.ts`)

Near-duplicate of user helpers with `ADMIN_USERS` / `REGULAR_USERS` instead of `TEST_USERS`. Same overlay/hydration patterns duplicated rather than shared from a package.

---

## Client Test Coverage Overview

### client-user

| Type | Count | Coverage |
|------|-------|----------|
| E2E specs | 18 | Auth, feed, posts, comments, bookmarks, profile, search, notifications, mentions |
| Unit (components) | 7 | PostCard, CommentCard, PostForm, FollowButton, etc. |
| Unit (lib) | 2 | grpc.server, utils |

E2E happy paths are broad; explicit error-path E2E (network failures, validation errors beyond auth) is thin outside `auth.spec.ts`.

### client-admin

| Type | Count | Coverage |
|------|-------|----------|
| E2E specs | 11 | Dashboard, users, posts, reports, moderation workflow, audit |

No client-admin unit tests. Admin authorization is exercised only via E2E against seed admin accounts.

---

## Recommendations (future work)

1. Add service-level tests for feed, bookmarks, search, users, notifications, and follows — at least auth-guard and not-found paths.
2. Add handler tests for the six untested handlers (can follow existing mock-service pattern).
3. Extract shared Playwright helpers (`waitForHydration`, overlay suppression) into `packages/test-utils` or similar.
4. For E2E, prefer per-test registration (as in `auth.spec.ts`) or a dedicated test DB reset in global setup instead of relying on serial workers.
5. Extend `helpers.ts` with notification/report factories for admin and notification service tests.

---

## Changes Made (Issue 4)

| File | Change |
|------|--------|
| `apps/api/tests/test-db.ts` | New — schema bootstrap and DB factory |
| `apps/api/tests/setup.ts` | Per-test fresh in-memory DB via `vi.hoisted()` |
| `apps/api/tests/db-isolation.test.ts` | Regression test for row leakage |
| `apps/api/src/services/query.performance.test.ts` | Re-bind query counter after each DB reset |
| `apps/client-user/playwright.config.ts` | `workers: 1`, `fullyParallel: false` |
| `apps/client-admin/playwright.config.ts` | `workers: 1`, `fullyParallel: false` |
