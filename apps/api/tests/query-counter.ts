type ExecutableClient = {
	execute: (...args: unknown[]) => Promise<unknown>;
	batch?: (statements: unknown[]) => Promise<unknown>;
};

/**
 * Wraps a libSQL client to count SQL statements executed during a test.
 * Use to verify batch-loading eliminates N+1 query patterns.
 */
export function createQueryCounter(client: ExecutableClient) {
	let count = 0;

	const originalExecute = client.execute.bind(client);
	client.execute = async (...args: unknown[]) => {
		count++;
		return originalExecute(...args);
	};

	if (client.batch) {
		const originalBatch = client.batch.bind(client);
		client.batch = async (statements: unknown[]) => {
			count += Array.isArray(statements) ? statements.length : 1;
			return originalBatch(statements);
		};
	}

	return {
		getCount: () => count,
		reset: () => {
			count = 0;
		},
	};
}
