import { beforeEach, vi } from "vitest";
import { closeTestDatabase, createTestDatabase, type TestDatabase } from "./test-db";

const testDb = vi.hoisted(() => ({
	current: null as TestDatabase | null,
}));

vi.mock("../src/db", async () => {
	const db = await createTestDatabase();
	testDb.current = db;

	return {
		get db() {
			return testDb.current!.db;
		},
		get schema() {
			return testDb.current!.schema;
		},
		get client() {
			return testDb.current!.client;
		},
	};
});

beforeEach(async () => {
	await closeTestDatabase(testDb.current?.client);
	testDb.current = await createTestDatabase();
});
