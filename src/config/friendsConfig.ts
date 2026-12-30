import type { FriendLink, FriendsPageConfig } from "../types/friendsConfig";

export const friendsPageConfig: FriendsPageConfig = {
	title: "友链",
	description:
		"从这里出发，看看 Aemeath 借鉴过的开源项目。以下卡片用于演示资源推荐，不代表双方已交换友链。",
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
			"想给博客换一种气质，可以从 Firefly 的首页开始，看看壁纸、侧栏和文章卡片怎样搭配。",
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
			"排长文时，试着对照它的博客和文档页面，观察标题层级、目录和正文宽度。",
		rss: [],
		weight: 20,
		enabled: true,
	},
	{
		title: "Fuwari",
		siteurl: "https://github.com/saicaca/fuwari",
		imgurl: "/images/demo/friends/fuwari.svg",
		desc: "从一篇 Markdown 开始搭博客。",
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
