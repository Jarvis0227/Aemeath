import type { SiteThemeConfig, SiteThemeOption } from "@/types/siteThemeConfig";

// 主题选择的本地存储键。启动脚本是内联脚本，无法读取模块常量，
// 因此统一在这里定义，再由模板通过 define:vars 注入。
export const SITE_THEME_STORAGE_KEY = "site-theme.v1";

// 站点布局主题，与浅色 / 深色模式分别保存。访客选择优先于默认值。
export const siteThemeConfig: SiteThemeConfig = {
	enabled: true,
	defaultTheme: "aemeath",
};

// 可选主题清单，供外观设置面板与主题切换入口共用
export const siteThemeOptions: SiteThemeOption[] = [
	{
		value: "aemeath",
		name: "GleanBlog",
		detail: "壁纸 · 卡片 · 侧栏",
		hint: "横幅壁纸与侧栏卡片，信息密度高",
	},
	{
		value: "pure",
		name: "Pure",
		detail: "简洁导航 · 专注阅读",
		hint: "去掉壁纸与侧栏，单栏专注长文",
	},
];
