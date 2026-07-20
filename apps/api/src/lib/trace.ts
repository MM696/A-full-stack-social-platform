import { randomUUID } from "crypto";
import { AsyncLocalStorage } from "node:async_hooks";

export interface TraceContext {
	traceId: string;
	service?: string;
	method?: string;
}

const traceStorage = new AsyncLocalStorage<TraceContext>();

export function generateTraceId(): string {
	return randomUUID();
}

export function runWithTrace<T>(context: TraceContext, fn: () => T): T {
	return traceStorage.run(context, fn);
}

export function getTraceContext(): TraceContext | undefined {
	return traceStorage.getStore();
}

export function getTraceId(): string | undefined {
	return traceStorage.getStore()?.traceId;
}
