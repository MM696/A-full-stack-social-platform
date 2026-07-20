import { beforeEach, describe, expect, it } from "vitest";
import { client } from "../db";
import {
	createTestBookmark,
	createTestComment,
	createTestFollow,
	createTestLike,
	createTestPost,
	createTestUser,
} from "../../tests/helpers";
import { createQueryCounter } from "../../tests/query-counter";
import { getBookmarkedPosts } from "./bookmarks.service";
import { getHomeFeed } from "./feed.service";
import { batchLoadPostCounts } from "./post-counts";
import { getUser } from "./users.service";

let queryCounter: ReturnType<typeof createQueryCounter>;

/** Documented pre-fix query counts (N+1 per-post pattern) */
const BEFORE_QUERY_COUNTS = {
	homeFeed10: 32, // 1 follows + 1 posts + 10×(2 counts + 1 like check)
	userProfile: 5, // 1 user + 3 separate counts + 1 follow check
	bookmarks10: 41, // 1 bookmarks + 10×(1 post + 2 counts + 1 like check)
} as const;

/** Expected post-fix query counts (batch loading) */
const AFTER_QUERY_COUNTS = {
	homeFeed10: 5, // 1 follows + 1 posts + 3 batch count queries
	userProfile: 5, // 1 user + 3 parallel count queries + 1 follow check (fixed, not N+1)
	bookmarks10: 5, // 1 bookmarks + 1 posts batch + 3 batch count queries
} as const;

describe("Query performance", () => {
	beforeEach(() => {
		queryCounter = createQueryCounter(client as Parameters<typeof createQueryCounter>[0]);
	});

	describe("documented query counts", () => {
		it(`home feed (10 posts): ${AFTER_QUERY_COUNTS.homeFeed10} queries (was ${BEFORE_QUERY_COUNTS.homeFeed10})`, async () => {
			const viewer = await createTestUser();
			const author = await createTestUser();
			await createTestFollow(viewer.id, author.id);

			for (let i = 0; i < 10; i++) {
				const postId = await createTestPost(author.id, `Feed post ${i}`);
				await createTestLike(viewer.id, postId);
				await createTestComment(postId, author.id);
			}

			queryCounter.reset();
			const feed = await getHomeFeed(viewer.id, { limit: 10 });

			expect(feed).toHaveLength(10);
			expect(queryCounter.getCount()).toBe(AFTER_QUERY_COUNTS.homeFeed10);
		});

		it(`user profile page: ${AFTER_QUERY_COUNTS.userProfile} queries (unchanged — not N+1, counts parallelized)`, async () => {
			const profileUser = await createTestUser();
			const requester = await createTestUser();
			await createTestFollow(requester.id, profileUser.id);
			await createTestPost(profileUser.id, "Profile post");

			queryCounter.reset();
			const profile = await getUser(profileUser.username, requester.id);

			expect(profile.username).toBe(profileUser.username);
			expect(profile.followerCount).toBe(1);
			expect(profile.isFollowing).toBe(true);
			expect(queryCounter.getCount()).toBe(AFTER_QUERY_COUNTS.userProfile);
		});

		it(`bookmarks page (10 posts): ${AFTER_QUERY_COUNTS.bookmarks10} queries (was ${BEFORE_QUERY_COUNTS.bookmarks10})`, async () => {
			const user = await createTestUser();
			const author = await createTestUser();

			for (let i = 0; i < 10; i++) {
				const postId = await createTestPost(author.id, `Bookmarked post ${i}`);
				await createTestBookmark(user.id, postId);
				await createTestLike(user.id, postId);
			}

			queryCounter.reset();
			const bookmarked = await getBookmarkedPosts(user.id, user.id, 10, 0);

			expect(bookmarked).toHaveLength(10);
			expect(queryCounter.getCount()).toBe(AFTER_QUERY_COUNTS.bookmarks10);
		});
	});

	describe("batchLoadPostCounts utility", () => {
		it("uses at most 3 queries regardless of post count", async () => {
			const user = await createTestUser();
			const author = await createTestUser();
			const postIds: string[] = [];

			for (let i = 0; i < 10; i++) {
				const postId = await createTestPost(author.id, `Post ${i}`);
				postIds.push(postId);
				await createTestLike(user.id, postId);
			}

			queryCounter.reset();
			const countsMap = await batchLoadPostCounts(postIds, user.id);

			expect(countsMap.size).toBe(10);
			expect(countsMap.get(postIds[0])?.isLiked).toBe(true);
			expect(queryCounter.getCount()).toBeLessThanOrEqual(3);
		});
	});
});
