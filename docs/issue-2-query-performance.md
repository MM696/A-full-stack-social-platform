# Issue 2: Query Performance Audit & Remediation

## Anti-Pattern Identified: N+1 Queries

Multiple services fetched a list of posts, then looped over each post executing 2–3 additional SQL queries for like count, comment count, and like-status. At scale this becomes **1 + N×3 queries** per request.

The same `getPostCounts()` logic was duplicated across `feed.service.ts`, `posts.service.ts`, `search.service.ts`, and inline in `bookmarks.service.ts`.

---

## Profiled Query Counts

### Home feed — 10 posts (authenticated user)

| Phase | Queries | Breakdown |
|-------|---------|-----------|
| **Before** | **32** | 1 follows + 1 posts + 10×(1 like count + 1 comment count + 1 like check) |
| **After** | **5** | 1 follows + 1 posts + 3 batch count queries |

### User profile page (authenticated viewer)

| Phase | Queries | Breakdown |
|-------|---------|-----------|
| **Before** | **5** | 1 user + 3 sequential COUNT queries + 1 follow check |
| **After** | **5** | 1 user + 3 parallel COUNT queries + 1 follow check |

The profile page was **not N+1** (query count does not scale with list size). The three count queries are now executed in parallel via `Promise.all` for lower latency, but the query count remains fixed at 5.

### Bookmarks page — 10 bookmarked posts

| Phase | Queries | Breakdown |
|-------|---------|-----------|
| **Before** | **41** | 1 bookmarks + 10×(1 post + 1 like count + 1 comment count + 1 like check) |
| **After** | **5** | 1 bookmarks + 1 batch posts fetch + 3 batch count queries |

---

## Fix

### Reusable utility: `post-counts.ts`

All post-list endpoints now use:

- **`batchLoadPostCounts(postIds, userId?)`** — loads like/comment counts and like-status for any number of posts in 2–3 queries (3 when `userId` is provided).
- **`attachPostCounts(posts, countsMap)`** — merges counts onto post objects without additional queries.
- **`loadPostCounts(postId, userId?)`** — single-post wrapper using the same batch code path.

### Refactored services

| Service | Change |
|---------|--------|
| `feed.service.ts` | Replaced per-post loop with `batchLoadPostCounts` |
| `bookmarks.service.ts` | Batch-fetch posts via `inArray`, then batch-load counts |
| `posts.service.ts` | Replaced duplicated `getPostCounts` with shared utility |
| `search.service.ts` | Replaced duplicated `getPostCounts` with shared utility |
| `users.service.ts` | Parallelized follower/following/post count queries with `Promise.all` |

### Prevention

**Rule:** Never call a per-item count/status query inside a `map()` or `Promise.all` over a list. Always collect IDs first, then call `batchLoadPostCounts()`.

Enforced by:
1. Centralized utility in `post-counts.ts`
2. Query-count regression tests in `query.performance.test.ts`
3. Removal of all private `getPostCounts` duplicates

---

## Tests

| File | Purpose |
|------|---------|
| `post-counts.test.ts` | Unit tests for batch loader correctness |
| `query.performance.test.ts` | Asserts exact query counts match documented after-fix targets |

API response shapes are unchanged — only the number of SQL round-trips differs.
