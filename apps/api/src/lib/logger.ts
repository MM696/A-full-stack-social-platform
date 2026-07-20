import { getTraceContext } from "./trace";

type LogLevel = "info" | "warn" | "error";

function writeLog(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
	const ctx = getTraceContext();
	const entry = {
		timestamp: new Date().toISOString(),
		level,
		event,
		...(ctx?.traceId ? { traceId: ctx.traceId } : {}),
		...(ctx?.service ? { service: ctx.service } : {}),
		...(ctx?.method ? { method: ctx.method } : {}),
		...fields,
	};
	const line = JSON.stringify(entry);
	if (level === "error") {
		console.error(line);
	} else if (level === "warn") {
		console.warn(line);
	} else {
		console.log(line);
	}
}

export const logger = {
	info(event: string, fields?: Record<string, unknown>): void {
		writeLog("info", event, fields);
	},
	warn(event: string, fields?: Record<string, unknown>): void {
		writeLog("warn", event, fields);
	},
	error(event: string, fields?: Record<string, unknown>): void {
		writeLog("error", event, fields);
	},
};
