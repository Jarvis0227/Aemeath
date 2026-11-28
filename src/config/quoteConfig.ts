// ============================================================================
// 侧栏「今日一言」文案
// 按日期自动轮换：同一天显示同一条，第二天换下一条。
// 想关掉整块内容：清空 quotes 数组，或在 sidebarConfig.ts 里关掉 quoteOfTheDay。
// ============================================================================

export type QuoteOfTheDayItem = {
	// 正文（纯文本）
	text: string;
	// 作者，留空则不显示署名
	author?: string;
};

export const quoteOfTheDayConfig: { quotes: QuoteOfTheDayItem[] } = {
	quotes: [{ text: "慢一点，也是在向前走。", author: "" }],
};
