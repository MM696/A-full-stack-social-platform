import { describe, expect, it } from "vitest";
import { db, schema } from "../src/db";
import { createTestUser } from "./helpers";

describe("database test isolation", () => {
	it("starts with an empty database", async () => {
		const users = await db.select().from(schema.users);
		expect(users).toHaveLength(0);
		await createTestUser();
	});

	it("does not leak rows from a previous test", async () => {
		const users = await db.select().from(schema.users);
		expect(users).toHaveLength(0);
	});
});
