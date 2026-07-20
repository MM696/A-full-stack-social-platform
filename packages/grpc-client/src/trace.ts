import type { FinishedUnaryCall, RpcInterceptor, RpcMetadata, RpcOptions, UnaryCall } from "@protobuf-ts/runtime-rpc";
import { TRACE_HEADER } from "./trace-constants";

let lastTraceId: string | undefined;

/** Returns the trace ID from the most recent gRPC response, if present. */
export function getLastTraceId(): string | undefined {
	return lastTraceId;
}

/** Extract trace ID from gRPC response metadata. */
export function readTraceId(headers?: RpcMetadata, trailers?: RpcMetadata): string | undefined {
	const fromTrailers = trailers?.[TRACE_HEADER];
	if (typeof fromTrailers === "string") return fromTrailers;
	if (Array.isArray(fromTrailers) && fromTrailers[0]) return fromTrailers[0];

	const fromHeaders = headers?.[TRACE_HEADER];
	if (typeof fromHeaders === "string") return fromHeaders;
	if (Array.isArray(fromHeaders) && fromHeaders[0]) return fromHeaders[0];

	return undefined;
}

function captureTraceId(call: Promise<FinishedUnaryCall<unknown, unknown>>): UnaryCall<unknown, unknown> {
	const wrapped = call.then((finished) => {
		lastTraceId = readTraceId(finished.headers, finished.trailers);
		return finished;
	});
	return wrapped as unknown as UnaryCall<unknown, unknown>;
}

/** Client interceptor that captures x-trace-id from API responses. */
export const traceInterceptor: RpcInterceptor = {
	interceptUnary(next, method, input, options: RpcOptions) {
		return captureTraceId(next(method, input, options));
	},
};

export { TRACE_HEADER } from "./trace-constants";
