import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HEALTH_URL = "http://localhost:3001/health";

function run(command, args, options = {}) {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			cwd: root,
			stdio: "inherit",
			shell: true,
			...options,
		});
		child.on("error", reject);
		child.on("close", (code) => {
			if (code === 0) resolve(undefined);
			else reject(new Error(`${command} ${args.join(" ")} exited with code ${code}`));
		});
	});
}

function killProcessTree(child) {
	if (!child?.pid) return;

	if (process.platform === "win32") {
		spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { shell: true, stdio: "ignore" });
		return;
	}

	try {
		process.kill(-child.pid, "SIGTERM");
	} catch {
		child.kill("SIGTERM");
	}
}

async function waitForHealth(timeoutMs = 60_000) {
	const started = Date.now();
	while (Date.now() - started < timeoutMs) {
		try {
			const response = await fetch(HEALTH_URL);
			if (response.ok) return;
		} catch {
			// API still starting
		}
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	throw new Error(`API did not become healthy at ${HEALTH_URL} within ${timeoutMs}ms`);
}

async function main() {
	console.log("Ensuring Playwright Chromium is installed...");
	await run("pnpm", ["exec", "playwright", "install", "chromium"]);

	console.log("Building packages...");
	await run("pnpm", ["run", "build"]);

	console.log("Starting API server...");
	const api = spawn("pnpm", ["--filter", "@chirp/api", "start"], {
		cwd: root,
		stdio: "inherit",
		shell: true,
		detached: process.platform !== "win32",
	});

	let exitCode = 1;
	try {
		await waitForHealth();
		console.log("Running E2E tests...");
		await run("pnpm", ["exec", "turbo", "run", "test:e2e"]);
		exitCode = 0;
	} finally {
		console.log("Stopping API server...");
		killProcessTree(api);
	}

	process.exit(exitCode);
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : error);
	process.exit(1);
});
