# Issue 3: Error Handling & Observability Audit

## Handler Error Strategy Catalogue (Pre-Fix)

| Handler | Method | Strategy |
|---------|--------|----------|
| **auth** | register, login | try/catch → `{ success: false, error }` |
| **auth** | getCurrentUser | try/catch → **throw** Error |
| **auth** | validateSession | try/catch → `{ valid: false }` |
| **auth** | logout | no error handling |
| **posts** | create/update/delete | try/catch → `{ success: false, error }` |
| **posts** | getPost/getPosts/getUserPosts | unhandled throw; optional token silently ignored |
| **comments** | create/delete | try/catch → `{ success: false, error }` |
| **comments** | getPostComments | unhandled throw; optional token ignored |
| **likes** | toggle* | try/catch → `{ success: false, liked: false }` |
| **likes** | get*Status | try/catch → default `{ liked: false }` |
| **follows** | toggleFollow | try/catch → `{ success: false, error }` |
| **follows** | get* | try/catch → default counts/status |
| **feed** | getHomeFeed | **unhandled throw** on auth failure |
| **feed** | getExploreFeed | optional token ignored |
| **search** | searchPosts | optional token ignored; service throw propagates |
| **search** | searchUsers | unhandled throw |
| **users** | getUser | unhandled throw; optional token ignored |
| **users** | updateProfile | try/catch → `{ success: false, error }` |
| **bookmarks** | toggle | try/catch → `{ success: false, error }` |
| **bookmarks** | getBookmarkedPosts | try/catch → `{ posts: [] }` on auth failure |
| **bookmarks** | getBookmarkStatus | try/catch → `{ bookmarked: false }` |
| **notifications** | get*/mark*/delete | try/catch → empty defaults or `{ success: false }` |
| **admin** | list*/get* (reads) | **unhandled throw** on auth failure |
| **admin** | ban/unban/delete/review | try/catch → `{ success: false, error }` |

### Problems Identified

1. **Inconsistent strategies** — same failure type handled via throw, success flag, or silent default depending on handler.
2. **No gRPC status mapping** — unhandled throws became generic `INTERNAL` (code 13).
3. **No request tracing** — impossible to correlate logs across a request.
4. **Unstructured logging** — no JSON logs, no trace IDs, no timing.

---

## Unified Error Taxonomy

Defined in `apps/api/src/lib/errors.ts`:

| AppError Code | gRPC Status | When Used |
|---------------|-------------|-----------|
| `INVALID_ARGUMENT` | 3 | Validation failures, bad input |
| `NOT_FOUND` | 5 | Missing resources |
| `ALREADY_EXISTS` | 6 | Duplicate email/username |
| `PERMISSION_DENIED` | 7 | Admin/moderator required |
| `UNAUTHENTICATED` | 16 | Missing/invalid session token |
| `FAILED_PRECONDITION` | 9 | Banned user, edit window expired |
| `INTERNAL` | 13 | Unexpected errors |

Legacy `throw new Error("...")` from services is automatically classified by message pattern via `classifyError()`.

**Contract preservation:** Handlers that catch errors and return `{ success: false, error }` are unchanged. The wrapper only normalizes **unhandled** throws into typed `RpcError` responses.

---

## Request Tracing

Each gRPC call receives a unique **`x-trace-id`**:

1. Reuses incoming `x-trace-id` header if client sends one
2. Otherwise generates a UUID
3. Stored in `AsyncLocalStorage` for the request lifetime
4. Included in all structured log entries
5. Returned to client via **gRPC response trailers** (no proto message changes)

Client-side: `packages/grpc-client` includes a `traceInterceptor` that captures the trace ID from responses via `getLastTraceId()`.

---

## Structured Logging

`apps/api/src/lib/logger.ts` emits JSON lines:

```json
{
  "timestamp": "2026-07-20T12:00:00.000Z",
  "level": "info",
  "event": "grpc.request.complete",
  "traceId": "550e8400-e29b-41d4-a716-446655440000",
  "service": "PostsService",
  "method": "getPost",
  "durationMs": 12
}
```

Events logged per request: `grpc.request.start`, `grpc.request.complete`, `grpc.request.error`.

---

## Implementation

| Component | Purpose |
|-----------|---------|
| `lib/errors.ts` | AppError taxonomy + classifyError |
| `lib/trace.ts` | AsyncLocalStorage trace context |
| `lib/logger.ts` | Structured JSON logger |
| `grpc/handler-wrapper.ts` | Wraps all handlers with tracing/logging/error normalization |
| `grpc/server.ts` | Registers wrapped handlers + traced context factory |
| `middleware/auth.ts` | Throws AppError instead of plain Error |
| `grpc-client/trace.ts` | Client interceptor captures trace ID |

---

## Tests

| File | Validates |
|------|-----------|
| `lib/errors.test.ts` | Taxonomy mapping + trace in RpcError metadata |
| `grpc/handler-wrapper.test.ts` | Trailers, RpcError conversion, contract preservation |
| `lib/logger.test.ts` | Trace context in structured logs |
