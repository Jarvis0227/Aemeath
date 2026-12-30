import { url } from "./url-utils";

const escapeHtml = (value: string): string =>
	value.replace(/[&<>"']/g, (char) => {
		const entities: Record<string, string> = {
			"&": "&amp;",
			"<": "&lt;",
			">": "&gt;",
			'"': "&quot;",
			"'": "&#39;",
		};
		return entities[char] || char;
	});

// Match the plain text before escaping it, so words cannot match HTML entities.
export const highlightKeyword = (value: string, keyword: string): string => {
	const trimmedKeyword = keyword.trim();
	if (!trimmedKeyword) return escapeHtml(value);

	const escapedKeyword = trimmedKeyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return value
		.split(new RegExp(`(${escapedKeyword})`, "gi"))
		.map((part, index) =>
			index % 2 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part),
		)
		.join("");
};

// Pagefind can mark a neighbouring token in Chinese. Prefer the literal phrase
// when it appears, preserving the index's highlights for non-contiguous matches.
export function highlightExcerpt(excerpt: string, query: string): string {
	const template = document.createElement("template");
	template.innerHTML = excerpt;
	// An excerpt can start at the previous sentence's punctuation, or end
	// one character into a new clause. Only trim if the match survives.
	const text = (template.content.textContent || "")
		.replace(/^[\s，。；：、”’》）]+/u, "")
		.trimEnd();
	const trimmed = text.replace(/[，、；：]\s*\p{Script=Han}?$/u, "");
	const phrase = query.toLowerCase();
	const snippet = trimmed.toLowerCase().includes(phrase) ? trimmed : text;
	if (!snippet.toLowerCase().includes(phrase)) return excerpt;
	const ending = /[。！？.!?…][”’》）]?$/u.test(snippet) ? "" : "…";
	return highlightKeyword(snippet, query) + ending;
}

let pagefindPromise: Promise<Window["pagefind"] | undefined> | undefined;

/** Share one index import between the navbar and the dedicated search page. */
export function loadPagefind(): Promise<Window["pagefind"] | undefined> {
	if (import.meta.env.DEV) return Promise.resolve(undefined);
	if (window.pagefind) return Promise.resolve(window.pagefind);
	if (pagefindPromise) return pagefindPromise;

	const scriptUrl = url("/pagefind/pagefind.js");
	pagefindPromise = import(/* @vite-ignore */ scriptUrl)
		.then(async (pagefind) => {
			await pagefind.options({ excerptLength: 20 });
			window.pagefind = pagefind;
			return window.pagefind;
		})
		.catch((error) => {
			// Local metadata remains searchable if the index is unavailable. A later
			// search can retry instead of retaining a permanently empty stub.
			pagefindPromise = undefined;
			console.warn(
				"[Search] Pagefind unavailable; using local metadata.",
				error,
			);
			return undefined;
		});
	return pagefindPromise;
}
