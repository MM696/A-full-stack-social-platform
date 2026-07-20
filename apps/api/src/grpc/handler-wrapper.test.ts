import { ServerCallContextController } from "@protobuf-ts/runtime-rpc";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRACE_HEADER } from "../lib/errors";
import { wrapHandlerService } from "./handler-wrapper";

describe("handler wrapper", () => {
	beforeEach(() => {
		vi.spyOn(console, "log").mockImplementation(() => {});
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("sets trace ID on response trailers", async () => {
		const handler = wrapHandlerService("TestService", {
			async echo() {
				return { ok: true };
			},
		});

		const context = new ServerCallContextController(
			{ typeName: "test.Test", methods: [], options: {} },
			{ [TRACE_HEADER]: "incoming-trace" },
			new Date(Date.now() + 60_000),
			() => {},
		);

		await handler.echo({}, context);
		expect(context.trailers[TRACE_HEADER]).toBe("incoming-trace");
	});

	it("generates trace ID when none is provided", async () => {
		const handler = wrapHandlerService("TestService", {
			async echo() {
				return { ok: true };
			},
		});

		const context = new ServerCallContextController(
			{ typeName: "test.Test", methods: [], options: {} },
			{},
			new Date(Date.now() + 60_000),
			() => {},
		);

		await handler.echo({}, context);
		expect(typeof context.trailers[TRACE_HEADER]).toBe("string");
		expect((context.trailers[TRACE_HEADER] as string).length).toBeGreaterThan(0);
	});

	it("converts unhandled errors to RpcError with trace metadata", async () => {
		const handler = wrapHandlerService("TestService", {
			async fail() {
				throw new Error("Post not found");
			},
		});

		const context = new ServerCallContextController(
			{ typeName: "test.Test", methods: [], options: {} },
			{},
			new Date(Date.now() + 60_000),
			() => {},
		);

		await expect(handler.fail({}, context)).rejects.toMatchObject({
			code: "NOT_FOUND",
			message: "Post not found",
			meta: { [TRACE_HEADER]: expect.any(String) },
		});
	});

	it("preserves success:false response contracts for handled errors", async () => {
		const handler = wrapHandlerService("TestService", {
			async create() {
				try {
					throw new Error("Invalid or expired session token");
				} catch (error) {
					return {
						success: false,
						error: error instanceof Error ? error.message : "Failed",
					};
				}
			},
		});

		const result = await handler.create({});
		expect(result).toEqual({
			success: false,
			error: "Invalid or expired session token",
		});
	});
});
