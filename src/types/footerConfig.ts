export type FooterConfig = {
	enable: boolean; // 是否启用Footer HTML注入功能
	customHtml?: string; // 自定义HTML内容，用于添加备案号等信息
	records?: { label: string; url: string }[];
	// 是否显示页脚底部那一排角色插画（src/assets/images/footer-animals.webp）
	showAnimals?: boolean;
};
