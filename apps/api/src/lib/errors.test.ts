import { describe, expect, it } from "vitest";
import { RpcError } from "@protobuf-ts/runtime-rpc";
import { AppError, classifyError, ErrorCode, TRACE_HEADER } from "./errors";

describe("Error taxonomy", () => {
	it("maps authentication errors to UNAUTHENTICATED", () => {
		const error = classifyError(new Error("Invalid or expired session token"));
		expect(error.code).toBe(ErrorCode.UNAUTHENTICATED);
		expect(error.toRpcError("trace-1").code).toBe("UNAUTHENTICATED");
	});

	it("maps admin errors to PERMISSION_DENIED", () => {
		const error = classifyError(new Error("Admin access required"));
		expect(error.code).toBe(ErrorCode.PERMISSION_DENIED);
	});

	it("maps not found errors to NOT_FOUND", () => {
		const error = classifyError(new Error("Post not found"));
		expect(error.code).toBe(ErrorCode.NOT_FOUND);
	});

	it("maps duplicate errors to ALREADY_EXISTS", () => {
		const error = classifyError(new Error("Username already taken"));
		expect(error.code).toBe(ErrorCode.ALREADY_EXISTS);
	});

	it("maps validation errors to INVALID_ARGUMENT", () => {
		const error = classifyError(new Error("Post content is required"));
		expect(error.code).toBe(ErrorCode.INVALID_ARGUMENT);
	});

	it("maps precondition errors to FAILED_PRECONDITION", () => {
		const error = classifyError(new Error("Edit window has expired (5 minutes)"));
		expect(error.code).toBe(ErrorCode.FAILED_PRECONDITION);
	});

	it("includes trace ID in RpcError metadata", () => {
		const rpcError = AppError.notFound("User not found").toRpcError("abc-trace");
		expect(rpcError.meta[TRACE_HEADER]).toBe("abc-trace");
	});

	it("preserves existing RpcError codes", () => {
		const original = new RpcError("Denied", "PERMISSION_DENIED");
		const classified = classifyError(original);
		expect(classified.code).toBe(ErrorCode.PERMISSION_DENIED);
	});
});
