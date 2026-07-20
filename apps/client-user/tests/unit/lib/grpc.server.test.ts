import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/session.server", () => ({
	getSessionData: vi.fn(),
}));

// Avoid pulling in @chirp/grpc-client → @chirp/proto (requires proto:generate)
vi.mock("@chirp/grpc-client", () => ({
	createChirpClient: vi.fn(),
}));

import { getGrpcSessionToken, requireGrpcSessionToken } from "../../../src/lib/grpc.server";
import { getSessionData } from "../../../src/lib/session.server";

describe("Client trust establishment fix", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("forwards the API-issued session token without re-signing", async () => {
		vi.mocked(getSessionData).mockResolvedValue({
			userId: "user-123",
			username: "alice",
			sessionToken: "api-issued-jwt-from-login",
		});

		const token = await getGrpcSessionToken();
		expect(token).toBe("api-issued-jwt-from-login");
	});

	it("returns undefined when no API token is stored", async () => {
		vi.mocked(getSessionData).mockResolvedValue(null);

		const token = await getGrpcSessionToken();
		expect(token).toBeUndefined();
	});

	it("throws when authentication is required but no API token exists", async () => {
		vi.mocked(getSessionData).mockResolvedValue(null);

		await expect(requireGrpcSessionToken()).rejects.toThrow("Authentication required");
	});

	it("does not expose client-side JWT signing (createGrpcSessionToken removed)", async () => {
		const grpcModule = await import("../../../src/lib/grpc.server");
		expect(grpcModule).not.toHaveProperty("createGrpcSessionToken");
	});
});
