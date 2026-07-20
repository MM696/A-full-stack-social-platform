import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { createSessionToken, JWT_SECRET, validateSessionToken } from "./auth";

describe("Trust establishment security", () => {
	describe("legacy vulnerability (client-side JWT minting)", () => {
		it("allowed any party with the shared secret to forge an admin token", () => {
			// Before the fix, clients held GRPC_JWT_SECRET and could sign arbitrary payloads
			const forgedToken = jwt.sign(
				{ userId: "any-user-id", username: "attacker", role: "admin" },
				JWT_SECRET,
				{ expiresIn: 3600 },
			);

			const auth = validateSessionToken(forgedToken);
			expect(auth.userId).toBe("any-user-id");
			expect(auth.role).toBe("admin");
		});

		it("allowed privilege escalation without API authentication", () => {
			// A regular user could mint a token with admin role without ever logging in
			const escalatedToken = jwt.sign(
				{ userId: "regular-user-123", username: "alice", role: "admin" },
				JWT_SECRET,
				{ expiresIn: 3600 },
			);

			const auth = validateSessionToken(escalatedToken);
			expect(auth.role).toBe("admin");
		});
	});

	describe("fix: API-only token issuance", () => {
		it("API-issued tokens embed the role from the authenticated user record", () => {
			const apiToken = createSessionToken({
				userId: "user-123",
				username: "alice",
				role: "user",
			});

			const auth = validateSessionToken(apiToken);
			expect(auth.role).toBe("user");
		});

		it("rejects tampered tokens signed with an unknown secret", () => {
			const tamperedToken = jwt.sign(
				{ userId: "user-123", username: "alice", role: "admin" },
				"wrong-secret-that-attacker-guesses",
				{ expiresIn: 3600 },
			);

			expect(() => validateSessionToken(tamperedToken)).toThrow("Invalid or expired session token");
		});

		it("rejects expired API-issued tokens", () => {
			const expiredToken = jwt.sign(
				{ userId: "user-123", username: "alice", role: "user" },
				JWT_SECRET,
				{ expiresIn: -1 },
			);

			expect(() => validateSessionToken(expiredToken)).toThrow("Invalid or expired session token");
		});
	});
});
