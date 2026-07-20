import bcrypt from "bcrypt";
import { createHash } from "crypto";

const BCRYPT_ROUNDS = 12;

/**
 * Generate a simple ID
 */
export function generateId(): string {
	return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Legacy SHA-256 password hash (vulnerable — kept only for migration verification).
 * Used a static salt, making hashes deterministic and trivially crackable via rainbow tables.
 */
export async function hashPasswordLegacy(password: string): Promise<string> {
	const hash = createHash("sha256");
	hash.update(password + "salt");
	return hash.digest("hex");
}

/**
 * Returns true if the stored hash uses the legacy SHA-256 format (64-char hex).
 */
export function isLegacyPasswordHash(hashedPassword: string): boolean {
	return /^[a-f0-9]{64}$/i.test(hashedPassword);
}

/**
 * Hash password using bcrypt with a per-password salt.
 */
export async function hashPassword(password: string): Promise<string> {
	return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/**
 * Verify password against hash. Supports legacy SHA-256 hashes for backwards-compatible migration.
 */
export async function verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
	if (isLegacyPasswordHash(hashedPassword)) {
		const legacyHash = await hashPasswordLegacy(password);
		return legacyHash === hashedPassword;
	}
	return bcrypt.compare(password, hashedPassword);
}

/**
 * Convert Date to protobuf Timestamp
 */
export function toProtoTimestamp(date: Date): { seconds: bigint; nanos: number } {
	const ms = date.getTime();
	return {
		seconds: BigInt(Math.floor(ms / 1000)),
		nanos: (ms % 1000) * 1000000,
	};
}

/**
 * Convert protobuf Timestamp to Date
 */
export function fromProtoTimestamp(timestamp: { seconds: bigint; nanos: number }): Date {
	return new Date(Number(timestamp.seconds) * 1000 + timestamp.nanos / 1000000);
}
