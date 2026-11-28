import type { FriendLink, FriendsPageConfig } from "../types/friendsConfig";

export const friendsPageConfig: FriendsPageConfig = {
	title: "友链",
	// 友链页副标题，显示在页面标题下方；换成自己的介绍
	description: "欢迎交换友链，一起交流分享。",
	showCustomContent: true,
	showComment: true,
	randomizeSort: false,
};

export const friendsProjects: FriendLink[] = [];
export const friendsConfig: FriendLink[] = [];

export const getEnabledFriends = (): FriendLink[] => {
	const friends = friendsConfig.filter((friend) => friend.enabled);
	return friendsPageConfig.randomizeSort
		? friends.sort(() => Math.random() - 0.5)
		: friends.sort((a, b) => b.weight - a.weight);
};
