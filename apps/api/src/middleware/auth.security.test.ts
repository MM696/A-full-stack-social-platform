import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { createSessionToken, JWT_SECRET, validateSessionToken } from "./auth";

describe("Session tokens", () => {
	it("embeds the authenticated user's role in API-issued tokens", () => {
		const apiToken = createSessionToken({
			userId: "user-123",
			username: "alice",
			role: "user",
		});

		const auth = validateSessionToken(apiToken);
		expect(auth.userId).toBe("user-123");
		expect(auth.username).toBe("alice");
		expect(auth.role).toBe("user");
	});

	it("rejects tokens signed with an unknown secret", () => {
		const tamperedToken = jwt.sign(
			{ userId: "user-123", username: "alice", role: "admin" },
			"wrong-secret-that-attacker-guesses",
			{ expiresIn: 3600 },
		);

		expect(() => validateSessionToken(tamperedToken)).toThrow("Invalid or expired session token");
	});

	it("rejects expired tokens", () => {
		const expiredToken = jwt.sign(
			{ userId: "user-123", username: "alice", role: "user" },
			JWT_SECRET,
			{ expiresIn: -1 },
		);

		expect(() => validateSessionToken(expiredToken)).toThrow("Invalid or expired session token");
	});
});
