# Issue 1: Credential Security Audit & Remediation

## 1. Credential Storage Vulnerability

### What it is

Passwords were hashed with **SHA-256 and a hardcoded static salt** (`password + "salt"`) in `apps/api/src/services/utils.ts`. This is not a password hashing function — it is a fast, deterministic digest.

### How it could be exploited

1. **Database leak → instant offline cracking.** Because every password uses the same salt, an attacker who obtains the `password_hash` column can precompute a rainbow table for common passwords once and match all users simultaneously.
2. **No computational cost.** SHA-256 executes in microseconds on modern hardware. Billions of guesses per second are feasible with GPU/ASIC hardware.
3. **Deterministic output.** Two users with the same password produce identical hashes, revealing password reuse across accounts.

### Severity: **Critical**

This violates OWASP guidance for credential storage. At millions of accounts, a single DB export would expose the majority of user passwords within hours.

### Fix

- New passwords are hashed with **bcrypt** (12 rounds, per-password salt).
- Legacy SHA-256 hashes are detected by format (`/^[a-f0-9]{64}$/i`).
- On successful login with a legacy hash, the password is **transparently re-hashed to bcrypt** — no plaintext password storage or bulk migration required.
- Seeded users (alice@test.com, etc.) retain their existing hashes and migrate on first login.

---

## 2. Trust Establishment Vulnerability

### What it is

Both client apps (`client-user`, `client-admin`) held the **same `GRPC_JWT_SECRET` as the API** and independently minted JWT session tokens via `createGrpcSessionToken()` / `createAdminGrpcSessionToken()` in their `grpc.server.ts` files. The cookie session stored only `{ userId, username }` — the client then fabricated a new JWT for every gRPC call.

### How it could be exploited

1. **Privilege escalation.** Any party with the shared secret (embedded in client source / env defaults) could sign a JWT with `role: "admin"` for any `userId`, bypassing login entirely.
2. **Session forgery.** An attacker could impersonate any user without valid credentials by crafting a JWT with the known secret.
3. **Broken trust boundary.** The API had no way to distinguish tokens it issued from tokens a client forged. Authentication and authorization decisions were based entirely on client-supplied claims.

### Severity: **Critical**

This is equivalent to giving every frontend the server's private signing key. Authentication becomes optional.

### Fix

- **Only the API issues session tokens** (on login/register via `createSessionToken()` in `apps/api/src/middleware/auth.ts`).
- Clients now store the API-issued `sessionToken` in the encrypted cookie session alongside `userId` and `username`.
- `getGrpcSessionToken()` returns the stored API token — **client-side JWT signing has been removed entirely**.
- The `GRPC_JWT_SECRET` is no longer referenced in client code.

---

## 3. Tests

| Test file | What it proves |
|-----------|----------------|
| `apps/api/src/services/password.security.test.ts` | Legacy SHA-256 was deterministic; bcrypt is used for new users; legacy users login and migrate |
| `apps/api/src/middleware/auth.security.test.ts` | Forged JWTs with shared secret were accepted; API-issued tokens work; tampered tokens rejected |
| `apps/client-user/tests/unit/lib/grpc.server.test.ts` | Client forwards API token only; `createGrpcSessionToken` no longer exists |
