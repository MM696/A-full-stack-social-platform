import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runWithTrace } from "./trace";
import { logger } from "./logger";

describe("structured logger", () => {
	beforeEach(() => {
		vi.spyOn(console, "log").mockImplementation(() => {});
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("includes trace context in log output", () => {
		runWithTrace({ traceId: "trace-abc", service: "PostsService", method: "getPost" }, () => {
			logger.info("service.query", { postId: "p1" });
		});

		expect(console.log).toHaveBeenCalledOnce();
		const entry = JSON.parse(String(vi.mocked(console.log).mock.calls[0][0]));
		expect(entry).toMatchObject({
			level: "info",
			event: "service.query",
			traceId: "trace-abc",
			service: "PostsService",
			method: "getPost",
			postId: "p1",
		});
		expect(entry.timestamp).toBeDefined();
	});
});
