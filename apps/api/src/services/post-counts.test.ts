import { describe, expect, it } from "vitest";
import {
	createTestComment,
	createTestLike,
	createTestPost,
	createTestUser,
} from "../../tests/helpers";
import { attachPostCounts, batchLoadPostCounts, loadPostCounts } from "./post-counts";

describe("post-counts utility", () => {
	it("returns zero counts for posts with no engagement", async () => {
		const user = await createTestUser();
		const postId = await createTestPost(user.id, "Empty post");

		const counts = await loadPostCounts(postId);

		expect(counts).toEqual({ likeCount: 0, commentCount: 0, isLiked: false });
	});

	it("batch-loads counts for multiple posts", async () => {
		const author = await createTestUser();
		const liker = await createTestUser();
		const post1 = await createTestPost(author.id, "Post 1");
		const post2 = await createTestPost(author.id, "Post 2");
		await createTestLike(liker.id, post1);
		await createTestComment(post1, author.id);

		const countsMap = await batchLoadPostCounts([post1, post2], liker.id);

		expect(countsMap.get(post1)).toEqual({ likeCount: 1, commentCount: 1, isLiked: true });
		expect(countsMap.get(post2)).toEqual({ likeCount: 0, commentCount: 0, isLiked: false });
	});

	it("attachPostCounts merges counts onto post objects", async () => {
		const user = await createTestUser();
		const postId = await createTestPost(user.id, "Test");
		const countsMap = await batchLoadPostCounts([postId]);

		const result = attachPostCounts([{ id: postId, content: "Test" }], countsMap);

		expect(result[0]).toMatchObject({
			id: postId,
			content: "Test",
			likeCount: 0,
			commentCount: 0,
			isLiked: false,
		});
	});

	it("returns empty map for empty post ID list", async () => {
		const countsMap = await batchLoadPostCounts([]);
		expect(countsMap.size).toBe(0);
	});
});
