import type { FriendLink } from "@/types/friendsConfig";
import { loadFriendsFeed } from "@/utils/friends-feed";

export interface FriendRssUpdate {
	date: Date;
	title: string;
	stale: boolean;
}

export const normalizeFriendUrl = (url: string): string =>
	url
		.trim()
		.replace(/^https?:\/\//i, "")
		.replace(/^www\./i, "")
		.replace(/\/+$/, "")
		.toLowerCase();

export async function loadFriendRssUpdates(
	friends: FriendLink[],
): Promise<Map<string, FriendRssUpdate>> {
	const feed = await loadFriendsFeed(friends, {
		cachedOnly: import.meta.env.DEV,
	});
	const rssUpdates = new Map<string, FriendRssUpdate>();
	const staleFeeds = new Set(
		feed.sources
			.filter((source) => source.stale)
			.map((source) => normalizeFriendUrl(source.friendUrl)),
	);
	for (const entry of feed.items) {
		if (!entry.publishedAt) continue;
		const key = normalizeFriendUrl(entry.friendUrl);
		const previous = rssUpdates.get(key);
		if (!previous || entry.publishedAt > previous.date) {
			rssUpdates.set(key, {
				date: entry.publishedAt,
				title: entry.title,
				stale: staleFeeds.has(key),
			});
		}
	}
	return rssUpdates;
}
