import type { FooterConfig } from "../types/footerConfig";

export const footerConfig: FooterConfig = {
	// 是否启用Footer HTML注入功能
	enable: true,
	records: [], // Add your own registration links if applicable.
	// 页脚底部那一排角色插画（一排动漫角色），关掉即不渲染
	showAnimals: false,
};

// 直接编辑 config/FooterConfig.html 文件来添加备案号等自定义内容
