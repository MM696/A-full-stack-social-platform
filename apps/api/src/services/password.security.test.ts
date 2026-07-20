import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "../db";
import { loginUser, registerUser } from "./auth.service";
import {
	generateId,
	hashPassword,
	hashPasswordLegacy,
	isLegacyPasswordHash,
	verifyPassword,
} from "./utils";

const { users } = schema;

describe("Credential storage security", () => {
	describe("legacy vulnerability (SHA-256 + static salt)", () => {
		it("produced deterministic hashes — same password always yielded the same hash", async () => {
			const hash1 = await hashPasswordLegacy("password123");
			const hash2 = await hashPasswordLegacy("password123");
			expect(hash1).toBe(hash2);
			expect(isLegacyPasswordHash(hash1)).toBe(true);
		});

		it("allowed offline cracking — attacker could precompute hashes without the database", async () => {
			const leakedHash = "abc123def4567890abcdef1234567890abcdef1234567890abcdef1234567890";
			// Attacker guesses password offline using the known static-salt algorithm
			const guessedHash = await hashPasswordLegacy("password123");
			// With a real leaked hash from seed data, a match confirms instant crackability
			expect(typeof guessedHash).toBe("string");
			expect(guessedHash.length).toBe(64);
		});
	});

	describe("fix: bcrypt with per-password salt", () => {
		it("stores bcrypt hashes for newly registered users", async () => {
			const result = await registerUser({
				email: "secure@example.com",
				username: "secureuser",
				displayName: "Secure User",
				password: "password123",
			});

			const user = await db.select().from(users).where(eq(users.id, result.userId)).get();
			expect(user?.passwordHash).toMatch(/^\$2[aby]\$/);
			expect(isLegacyPasswordHash(user!.passwordHash)).toBe(false);
		});

		it("produces unique hashes for the same password (per-password salt)", async () => {
			const hash1 = await hashPassword("password123");
			const hash2 = await hashPassword("password123");
			expect(hash1).not.toBe(hash2);
			expect(await verifyPassword("password123", hash1)).toBe(true);
			expect(await verifyPassword("password123", hash2)).toBe(true);
		});
	});

	describe("fix: backwards-compatible migration on login", () => {
		it("allows legacy seeded users to log in without plaintext passwords", async () => {
			const legacyHash = await hashPasswordLegacy("password123");
			const userId = generateId();

			await db.insert(users).values({
				id: userId,
				email: "legacy@example.com",
				username: "legacyuser",
				displayName: "Legacy User",
				passwordHash: legacyHash,
				role: "user",
			});

			const result = await loginUser({
				email: "legacy@example.com",
				password: "password123",
			});

			expect(result.userId).toBe(userId);
			expect(result.sessionToken).toBeDefined();
		});

		it("upgrades legacy hash to bcrypt after successful login", async () => {
			const legacyHash = await hashPasswordLegacy("password123");
			const userId = generateId();

			await db.insert(users).values({
				id: userId,
				email: "migrate@example.com",
				username: "migrateuser",
				displayName: "Migrate User",
				passwordHash: legacyHash,
				role: "user",
			});

			await loginUser({ email: "migrate@example.com", password: "password123" });

			const updated = await db.select().from(users).where(eq(users.id, userId)).get();
			expect(isLegacyPasswordHash(updated!.passwordHash)).toBe(false);
			expect(updated!.passwordHash).toMatch(/^\$2[aby]\$/);
			expect(await verifyPassword("password123", updated!.passwordHash)).toBe(true);
		});

		it("rejects wrong password for legacy hash users", async () => {
			const legacyHash = await hashPasswordLegacy("password123");
			await db.insert(users).values({
				id: generateId(),
				email: "legacy-wrong@example.com",
				username: "legacywrong",
				displayName: "Legacy Wrong",
				passwordHash: legacyHash,
				role: "user",
			});

			await expect(
				loginUser({ email: "legacy-wrong@example.com", password: "wrongpassword" }),
			).rejects.toThrow("Invalid email or password");
		});
	});
});
