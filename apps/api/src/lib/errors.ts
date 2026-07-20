import { RpcError } from "@protobuf-ts/runtime-rpc";

/** Unified error codes aligned with gRPC status codes. */
export enum ErrorCode {
	INVALID_ARGUMENT = "INVALID_ARGUMENT",
	NOT_FOUND = "NOT_FOUND",
	ALREADY_EXISTS = "ALREADY_EXISTS",
	PERMISSION_DENIED = "PERMISSION_DENIED",
	UNAUTHENTICATED = "UNAUTHENTICATED",
	FAILED_PRECONDITION = "FAILED_PRECONDITION",
	INTERNAL = "INTERNAL",
}

export const TRACE_HEADER = "x-trace-id";

/**
 * Application error with a gRPC-compatible status code.
 * Throw from services/handlers for unhandled failures; mutation handlers
 * that return `{ success: false, error }` may still catch these locally.
 */
export class AppError extends Error {
	readonly code: ErrorCode;

	constructor(message: string, code: ErrorCode) {
		super(message);
		this.name = "AppError";
		this.code = code;
	}

	toRpcError(traceId: string): RpcError {
		return new RpcError(this.message, this.code, { [TRACE_HEADER]: traceId });
	}

	static unauthenticated(message = "Authentication required"): AppError {
		return new AppError(message, ErrorCode.UNAUTHENTICATED);
	}

	static permissionDenied(message = "Permission denied"): AppError {
		return new AppError(message, ErrorCode.PERMISSION_DENIED);
	}

	static notFound(message = "Resource not found"): AppError {
		return new AppError(message, ErrorCode.NOT_FOUND);
	}

	static alreadyExists(message = "Resource already exists"): AppError {
		return new AppError(message, ErrorCode.ALREADY_EXISTS);
	}

	static invalidArgument(message: string): AppError {
		return new AppError(message, ErrorCode.INVALID_ARGUMENT);
	}

	static failedPrecondition(message: string): AppError {
		return new AppError(message, ErrorCode.FAILED_PRECONDITION);
	}

	static internal(message = "Internal server error"): AppError {
		return new AppError(message, ErrorCode.INTERNAL);
	}
}

/** Map legacy plain Error throws to typed AppError for gRPC propagation. */
export function classifyError(error: unknown): AppError {
	if (error instanceof AppError) {
		return error;
	}

	if (error instanceof RpcError) {
		const code = Object.values(ErrorCode).includes(error.code as ErrorCode)
			? (error.code as ErrorCode)
			: ErrorCode.INTERNAL;
		return new AppError(error.message, code);
	}

	const message = error instanceof Error ? error.message : "Unknown error";

	if (
		message.includes("Authentication required") ||
		message.includes("Invalid or expired session token")
	) {
		return AppError.unauthenticated(message);
	}

	if (
		message.includes("Admin access required") ||
		message.includes("Super admin access required") ||
		message.includes("Access denied")
	) {
		return AppError.permissionDenied(message);
	}

	if (/not found/i.test(message)) {
		return AppError.notFound(message);
	}

	if (/already exists|already taken/i.test(message)) {
		return AppError.alreadyExists(message);
	}

	if (
		message.includes("Account banned") ||
		message.includes("Edit window has expired") ||
		message.includes("only edit your own") ||
		message.includes("only delete your own") ||
		message.includes("Cannot follow yourself")
	) {
		return AppError.failedPrecondition(message);
	}

	if (
		message.includes("required") ||
		message.includes("must be") ||
		message.includes("280 characters") ||
		message.includes("Invalid email or password")
	) {
		return AppError.invalidArgument(message);
	}

	return AppError.internal(message);
}
