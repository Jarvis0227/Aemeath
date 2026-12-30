import type { FriendLink, FriendsPageConfig } from "../types/friendsConfig";

export const friendsPageConfig: FriendsPageConfig = {
	title: "友链",
	description:
		"这里列出 Aemeath 参考的三个开源项目。点击「推荐友链评选规范」可查看推荐理由和收录条件。",
	showCustomContent: true,
	showComment: true,
	randomizeSort: false,
};

export const friendsProjects: FriendLink[] = [];

// 将下列示例替换为自己的友链。头像路径以 public/ 为根目录。
// rss: [] 让资源卡片跳过订阅探测。个人博客可填写 RSS 地址或省略该字段。
export const friendsConfig: FriendLink[] = [
	{
		title: "Firefly",
		siteurl: "https://github.com/CuteLeaf/Firefly",
		imgurl: "/images/demo/friends/firefly.svg",
		desc: "Aemeath 的上游博客主题。",
		tags: ["Astro", "主题", "个性化"],
		recommended: true,
		recommendationMonth: 5,
		recommendationReason:
			"Aemeath 基于 Firefly 开发。对照它的首页，可以看到壁纸、侧栏和文章列表在原主题中的布局。",
		rss: [],
		weight: 30,
		enabled: true,
	},
	{
		title: "Astro Theme Pure",
		siteurl: "https://github.com/cworld1/astro-theme-pure",
		imgurl: "/images/demo/friends/pure.svg",
		desc: "兼顾博客和文档的简洁布局。",
		tags: ["Astro", "排版", "文档"],
		recommended: true,
		recommendationMonth: 9,
		recommendationReason:
			"Aemeath 的 Pure 布局参考了这个项目。它的文档页和博客文章使用不同的导航，适合同时维护教程和个人博客。",
		rss: [],
		weight: 20,
		enabled: true,
	},
	{
		title: "Fuwari",
		siteurl: "https://github.com/saicaca/fuwari",
		imgurl: "/images/demo/friends/fuwari.svg",
		desc: "使用 Astro 和 Markdown 的博客模板。",
		tags: ["Astro", "主题", "写作"],
		rss: [],
		weight: 10,
		enabled: true,
	},
];

export const getEnabledFriends = (): FriendLink[] => {
	const friends = friendsConfig.filter((friend) => friend.enabled);
	return friendsPageConfig.randomizeSort
		? friends.sort(() => Math.random() - 0.5)
		: friends.sort((a, b) => b.weight - a.weight);
};
