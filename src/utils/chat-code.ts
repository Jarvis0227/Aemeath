let highlighter: Promise<typeof import("highlight.js/lib/core").default> | undefined;
export function chatHighlighter(): Promise<typeof import("highlight.js/lib/core").default> {
	return highlighter ??= Promise.all([
		import("highlight.js/lib/core"), import("highlight.js/lib/languages/javascript"),
		import("highlight.js/lib/languages/typescript"), import("highlight.js/lib/languages/json"),
		import("highlight.js/lib/languages/css"), import("highlight.js/lib/languages/xml"),
		import("highlight.js/lib/languages/bash"), import("highlight.js/lib/languages/python"), import("highlight.js/lib/languages/sql"),
	]).then(([core, ...languages]) => {
		const instance = core.default.newInstance();
		["javascript", "typescript", "json", "css", "xml", "bash", "python", "sql"].forEach((name, index) => instance.registerLanguage(name, languages[index].default));
		return instance;
	});
}
