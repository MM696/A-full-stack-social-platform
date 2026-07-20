import { createContext } from "@protobuf-ts/grpc-backend";
import type { ServerCallContext } from "@protobuf-ts/runtime-rpc";
import { classifyError, TRACE_HEADER } from "../lib/errors";
import { logger } from "../lib/logger";
import { generateTraceId, runWithTrace } from "../lib/trace";

type HandlerMethod = (request: unknown, context?: ServerCallContext) => Promise<unknown>;

function resolveTraceId(context?: ServerCallContext): string {
	if (!context) {
		return generateTraceId();
	}

	const fromTrailers = context.trailers[TRACE_HEADER];
	if (typeof fromTrailers === "string") {
		return fromTrailers;
	}

	const fromHeaders = context.headers[TRACE_HEADER];
	if (typeof fromHeaders === "string") {
		return fromHeaders;
	}
	if (Array.isArray(fromHeaders) && fromHeaders[0]) {
		return fromHeaders[0];
	}

	const traceId = generateTraceId();
	context.trailers[TRACE_HEADER] = traceId;
	return traceId;
}

/** Creates gRPC call contexts with trace ID in response trailers. */
export function createTracedContextFactory() {
	return (
		serviceInfo: Parameters<typeof createContext>[0],
		methodInfo: Parameters<typeof createContext>[1],
		call: Parameters<typeof createContext>[2],
	) => {
		const ctx = createContext(serviceInfo, methodInfo, call);
		const incoming = ctx.headers[TRACE_HEADER];
		const traceId =
			typeof incoming === "string"
				? incoming
				: Array.isArray(incoming) && incoming[0]
					? incoming[0]
					: generateTraceId();
		ctx.trailers[TRACE_HEADER] = traceId;
		return ctx;
	};
}

function wrapHandlerMethod(
	serviceName: string,
	methodName: string,
	handler: HandlerMethod,
): HandlerMethod {
	return async (request: unknown, context?: ServerCallContext) => {
		const traceId = resolveTraceId(context);

		return runWithTrace({ traceId, service: serviceName, method: methodName }, async () => {
			const start = Date.now();
			logger.info("grpc.request.start");

			try {
				const result = await handler(request, context);

				if (context) {
					context.trailers[TRACE_HEADER] = traceId;
				}

				logger.info("grpc.request.complete", {
					durationMs: Date.now() - start,
				});

				return result;
			} catch (error) {
				const appError = classifyError(error);

				logger.error("grpc.request.error", {
					durationMs: Date.now() - start,
					errorCode: appError.code,
					errorMessage: appError.message,
				});

				throw appError.toRpcError(traceId);
			}
		});
	};
}

/** Wrap every method on a gRPC handler with tracing, logging, and error normalization. */
export function wrapHandlerService<T extends object>(serviceName: string, handler: T): T {
	const wrapped = {} as T;

	for (const [methodName, method] of Object.entries(handler as Record<string, unknown>)) {
		if (typeof method === "function") {
			wrapped[methodName as keyof T] = wrapHandlerMethod(
				serviceName,
				methodName,
				method.bind(handler),
			) as T[keyof T];
		}
	}

	return wrapped;
}
