import { Lexer, type Token, type Tokens } from "marked";

export interface ChatInlineNode {
	type: "text" | "code" | "strong" | "em" | "del" | "link" | "image" | "br";
	text?: string;
	href?: string;
	src?: string;
	children?: ChatInlineNode[];
}
export interface ChatMarkdownBlock {
	type: "paragraph" | "heading" | "quote" | "list" | "code" | "hr" | "table";
	inline?: ChatInlineNode[];
	children?: ChatMarkdownBlock[];
	items?: ChatMarkdownBlock[][];
	ordered?: boolean;
	start?: number;
	depth?: number;
	text?: string;
	language?: string;
	header?: ChatInlineNode[][];
	rows?: ChatInlineNode[][][];
}
function references(value: string): string {
	return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/giu, (raw, name: string) => {
		const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
		if (!name.startsWith("#")) return named[name.toLowerCase()] ?? raw;
		const code = name.toLowerCase().startsWith("#x") ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
		return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "�";
	});
}
export function chatLink(value: string): string | undefined {
	try {
		const decoded = references(value);
		if (/[\u0000-\u0020\u007f]/u.test(decoded)) return;
		const url = new URL(decoded);
		if (["https:", "http:"].includes(url.protocol) && url.hostname && !url.username && !url.password) return url.href;
	} catch { /* Unsupported links remain ordinary text. */ }
}
/** Render nodes instead of HTML; external Markdown images become links. */
export function parseChatMarkdown(source: string): ChatMarkdownBlock[] {
	const plain = (text: string): ChatInlineNode => ({ type: "text", text });
	const fallback = (): ChatMarkdownBlock[] => [{ type: "paragraph", inline: [plain(source)] }];
	if (source.length > 5000) return fallback();
	let remaining = 600;
	function inline(tokens: Token[], depth = 0): ChatInlineNode[] {
		if (depth > 8) throw new Error("Markdown nesting limit");
		return tokens.flatMap((token): ChatInlineNode[] => {
			if (--remaining < 0) throw new Error("Markdown token limit");
			switch (token.type) {
				case "br": return [{ type: "br" }];
				case "codespan": return [{ type: "code", text: token.text }];
				case "strong": case "em": case "del": return [{ type: token.type, children: inline(token.tokens || [], depth + 1) }];
				case "link": {
					const href = chatLink(token.href);
					return href ? [{ type: "link", href, children: inline(token.tokens || [], depth + 1) }] : [plain(token.raw)];
				}
				case "image": {
					const src = chatLink(token.href);
					return src ? [{ type: "image", src, text: references(token.text) || "Markdown 图片" }] : [plain(token.raw)];
				}
				case "escape": return [plain(token.text)];
				case "text": return token.tokens ? inline(token.tokens, depth + 1) : [plain(references(token.text))];
				default: return [plain(token.raw)];
			}
		});
	}
	function blocks(tokens: Token[], depth = 0): ChatMarkdownBlock[] {
		if (depth > 8) throw new Error("Markdown nesting limit");
		return tokens.flatMap((token): ChatMarkdownBlock[] => {
			if (--remaining < 0) throw new Error("Markdown token limit");
			switch (token.type) {
				case "space": return [];
				case "hr": return [{ type: "hr" }];
				case "code": return [{ type: "code", text: token.text, language: /^[\w#+.-]{1,32}$/u.test(token.lang || "") ? token.lang : "text" }];
				case "heading": return [{ type: "heading", depth: Math.min(6, Math.max(1, token.depth)), inline: inline(token.tokens || []) }];
				case "blockquote": return [{ type: "quote", children: blocks(token.tokens || [], depth + 1) }];
				case "list": return [{ type: "list", ordered: token.ordered, start: typeof token.start === "number" ? Math.min(999999, Math.max(1, token.start)) : 1, items: token.items.map((item: Tokens.ListItem) => blocks(item.tokens, depth + 1)) }];
				case "table": return [{ type: "table", header: token.header.map((cell: Tokens.TableCell) => inline(cell.tokens)), rows: token.rows.map((row: Tokens.TableCell[]) => row.map((cell) => inline(cell.tokens))) }];
				case "paragraph": case "text": return [{ type: "paragraph", inline: token.tokens ? inline(token.tokens) : [plain(references(token.text))] }];
				default: return [{ type: "paragraph", inline: [plain(token.raw)] }];
			}
		});
	}
	try { return blocks(Lexer.lex(source, { gfm: true, breaks: true })); }
	catch { return fallback(); }
}
