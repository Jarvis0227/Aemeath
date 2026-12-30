import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";
import { getCollection } from "astro:content";
import { posix } from "node:path";
import { getEnabledFriends, siteConfig } from "@/config";
import avatarColors from "@/constants/friend-avatar-colors.json";
import latencySnapshot from "@/data/friends-latency-snapshot.json";
import type { ChatShareOption } from "@/types/chat";
import type { FriendLatencySnapshot } from "@/types/friendLatency";
import { getFriendLatencyDisplay } from "@/utils/friend-latency";
import { loadFriendRssUpdates, normalizeFriendUrl } from "@/utils/friend-rss-updates";
import { processCoverImageSync } from "@/utils/image-utils";
import { getFileDirFromPath, getPostUrlBySlug, url } from "@/utils/url-utils";

const localImages = import.meta.glob<ImageMetadata>(
	"../content/**/*.{png,jpg,jpeg,webp,avif}",
	{ import: "default" },
);

function absoluteURL(value: string) {
	if (!value) return "";
	try {
		const resolved = new URL(value, siteConfig.site_url);
		return ["http:", "https:"].includes(resolved.protocol) ? resolved.href : "";
	} catch { return ""; }
}

export async function getChatShareCatalog(): Promise<ChatShareOption[]> {
	const posts = await getCollection("posts", ({ data }) => !data.draft && !data.password);
	const enabledFriends = getEnabledFriends();
	const rssUpdatesPromise = loadFriendRssUpdates(enabledFriends);
	const articles = await Promise.all(posts.map(async ({ id, data, filePath }): Promise<ChatShareOption> => {
		const cover = processCoverImageSync(data.image, id);
		const relative = cover && !/^(?:\/|[a-z]+:)/iu.test(cover);
		const local = relative ? localImages[posix.join("../", getFileDirFromPath(filePath || ""), cover)] : undefined;
		const source = local ? await local() : undefined;
		const preview = source
			? (await getImage({ src: source, width: Math.min(source.width, 640), format: "webp" })).src
			: relative || !cover ? "" : url(cover);
		return {
			kind: "article",
			title: data.title,
			description: data.description || "",
			url: absoluteURL(getPostUrlBySlug(id)),
			image: cover && !(local && import.meta.env.DEV) ? absoluteURL(preview) : "",
			preview,
			category: data.category || undefined,
			date: data.published.toISOString().slice(0, 10),
			tags: data.tags,
		};
	}));
	const rssUpdates = await rssUpdatesPromise;
	const ownSite = normalizeFriendUrl(siteConfig.site_url);
	const colors: Record<string, { hue: number; saturation: number }> = avatarColors.colors;
	const friends = enabledFriends
		.filter(item => !item.temporarilyUnavailable && (!item.visibilityStatus || item.visibilityStatus === "normal"))
		.flatMap((item): ChatShareOption[] => {
			const href = absoluteURL(item.siteurl);
			if (!href) return [];
			const image = absoluteURL(item.imgurl);
			const month = item.recommendationMonth;
			const key = normalizeFriendUrl(item.siteurl);
			const isOwnSite = key === ownSite;
			const update = rssUpdates.get(key);
			const date = update?.date.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
			const color = colors[item.imgurl];
			return [{
				kind: "friend",
				title: item.title,
				description: item.desc || "",
				url: href,
				image,
				preview: item.imgurl,
				tags: item.tags,
				recommendation: item.recommended && !isOwnSite
					? month && month !== 8 ? `${month}月份推荐友链` : "推荐友链" : undefined,
				friendDetails: {
					ownSite: isOwnSite,
					avatarColor: color && `--friend-avatar-hue: ${color.hue}; --friend-avatar-saturation: ${color.saturation}%;`,
					latency: getFriendLatencyDisplay(latencySnapshot as FriendLatencySnapshot, item.siteurl),
					rss: update && date ? {
						datetime: update.date.toISOString(),
						date,
						label: `${update.stale ? "RSS 缓存" : "RSS"} 最近文章时间：${date}，${update.title}`,
					} : undefined,
				},
			}];
		});
	return [...articles.sort((a, b) => (b.date || "").localeCompare(a.date || "")), ...new Map(friends.map(item => [item.url, item])).values()];
}
