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

describe("Password hashing", () => {
	describe("bcrypt (current)", () => {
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

	describe("legacy SHA-256 hashes", () => {
		it("detects legacy hash format", async () => {
			const hash = await hashPasswordLegacy("password123");
			expect(isLegacyPasswordHash(hash)).toBe(true);
			expect(hash).toHaveLength(64);
		});

		it("accepts login for users still on a legacy hash", async () => {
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

		it("upgrades legacy hashes to bcrypt after a successful login", async () => {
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

		it("rejects wrong passwords for legacy-hash users", async () => {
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
