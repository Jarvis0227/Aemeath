import type { ProfileConfig } from "../types/profileConfig";

export const profileConfig: ProfileConfig = {
	avatar: "/favicon/rain-96.gif",
	name: "Aemeath",
	bio: "基于 Astro 和 Svelte 的博客主题",
	links: [
		{ name: "GitHub", url: "https://github.com/Jarvis0227/Aemeath", icon: "simple-icons:github" },
		{ name: "上手指南", url: "/posts/first-post/", icon: "material-symbols:menu-book-outline-rounded" },
		{ name: "相册", url: "/gallery/", icon: "material-symbols:photo-library-outline-rounded" },
		{ name: "留言板", url: "/guestbook/", icon: "fa7-regular:envelope" },
	],
};
