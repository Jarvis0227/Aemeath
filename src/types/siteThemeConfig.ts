export type SiteTheme = "aemeath" | "pure";

export interface SiteThemeConfig {
	enabled: boolean;
	defaultTheme: SiteTheme;
}

// 主题选项：外观设置面板与导航入口共用同一份描述
export interface SiteThemeOption {
	value: SiteTheme;
	name: string;
	detail: string;
	hint: string;
}
