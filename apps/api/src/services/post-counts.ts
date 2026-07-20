import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "../db";

const { likes, comments } = schema;

export interface PostCounts {
	likeCount: number;
	commentCount: number;
	isLiked: boolean;
}

const DEFAULT_COUNTS: PostCounts = { likeCount: 0, commentCount: 0, isLiked: false };

/**
 * Batch-load like/comment counts and like-status for multiple posts.
 *
 * Uses 2–3 queries total regardless of post count, replacing the N+1 pattern
 * of calling per-post count queries inside a loop.
 */
export async function batchLoadPostCounts(
	postIds: string[],
	userId?: string,
): Promise<Map<string, PostCounts>> {
	const countsMap = new Map<string, PostCounts>();
	if (postIds.length === 0) {
		return countsMap;
	}

	for (const id of postIds) {
		countsMap.set(id, { ...DEFAULT_COUNTS });
	}

	const [likeCountRows, commentCountRows, userLikeRows] = await Promise.all([
		db
			.select({ postId: likes.postId, count: sql<number>`count(*)` })
			.from(likes)
			.where(inArray(likes.postId, postIds))
			.groupBy(likes.postId),
		db
			.select({ postId: comments.postId, count: sql<number>`count(*)` })
			.from(comments)
			.where(inArray(comments.postId, postIds))
			.groupBy(comments.postId),
		userId
			? db
					.select({ postId: likes.postId })
					.from(likes)
					.where(and(inArray(likes.postId, postIds), eq(likes.userId, userId)))
			: Promise.resolve([] as { postId: string | null }[]),
	]);

	for (const row of likeCountRows) {
		if (row.postId) {
			const existing = countsMap.get(row.postId)!;
			countsMap.set(row.postId, { ...existing, likeCount: row.count || 0 });
		}
	}

	for (const row of commentCountRows) {
		if (row.postId) {
			const existing = countsMap.get(row.postId)!;
			countsMap.set(row.postId, { ...existing, commentCount: row.count || 0 });
		}
	}

	for (const row of userLikeRows) {
		if (row.postId) {
			const existing = countsMap.get(row.postId)!;
			countsMap.set(row.postId, { ...existing, isLiked: true });
		}
	}

	return countsMap;
}

/** Attach batch-loaded counts to an array of posts. */
export function attachPostCounts<T extends { id: string }>(
	items: T[],
	countsMap: Map<string, PostCounts>,
): Array<T & PostCounts> {
	return items.map((item) => ({
		...item,
		...(countsMap.get(item.id) ?? DEFAULT_COUNTS),
	}));
}

/** Single-post convenience wrapper — uses the same batch code path. */
export async function loadPostCounts(postId: string, userId?: string): Promise<PostCounts> {
	const countsMap = await batchLoadPostCounts([postId], userId);
	return countsMap.get(postId) ?? DEFAULT_COUNTS;
}
