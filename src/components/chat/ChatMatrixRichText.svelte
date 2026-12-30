<script lang="ts">
	import { chatLink } from "@/utils/chat-markdown";
	import { displayMatrixMentionLink, matrixMentionLinkUserId } from "@/utils/chat-mentions";
	import ChatMention from "./ChatMention.svelte";
	let { html, images, fallback, mentionUserIds = [], mentionNames = {} }: { html: string; images: { source: string; url: string }[]; fallback: string; mentionUserIds?: readonly string[]; mentionNames?: Readonly<Record<string, string>> } = $props();
	type RichNode = { tag: string; text?: string; url?: string; children?: RichNode[]; width?: number; height?: number; emoticon?: boolean; color?: string };
	const elements = new Set(["p", "div", "span", "br", "strong", "b", "em", "i", "u", "s", "del", "code", "pre", "blockquote", "ol", "ul", "li", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "table", "thead", "tbody", "tr", "th", "td", "details", "summary", "sup", "sub"]);
	const hidden = new Set(["mx-reply", "script", "style", "iframe", "object", "template", "svg", "math"]);
	function imageDimension(value: string | null): number | undefined {
		if (!value || !/^\d{1,4}$/u.test(value)) return;
		const pixels = Number(value);
		return pixels > 0 ? pixels : undefined;
	}
	function parse(source: string, allowedImages: typeof images, allowedMentions: readonly string[], names: Readonly<Record<string, string>>): RichNode[] {
		if (typeof document === "undefined") return [];
		const template = document.createElement("template");
		template.innerHTML = source;
		let budget = 500;
		const parseNode = (node: Node, depth: number): RichNode[] => {
			if (--budget < 0 || depth > 12) return [];
			if (node.nodeType === 3) return [{ tag: "text", text: node.textContent || "" }];
			if (!(node instanceof Element)) return [];
			const tag = node.localName;
			if (hidden.has(tag)) return [];
			if (tag === "img") {
				const url = allowedImages.find(image => image.source === node.getAttribute("src"))?.url;
				const emoticon = node.hasAttribute("data-mx-emoticon");
				const text = node.getAttribute("alt") ?? (emoticon ? "表情" : "图片");
				return url ? [{ tag, url, text, emoticon, width: imageDimension(node.getAttribute("width")), height: imageDimension(node.getAttribute("height")) }] : [{ tag: "text", text }];
			}
			const children = Array.from(node.childNodes).flatMap(child => parseNode(child, depth + 1));
			if (tag === "a") {
				const url = chatLink(node.getAttribute("href") || "");
				const userId = url && matrixMentionLinkUserId(url);
				if (userId && allowedMentions.includes(userId) && children.every(child => child.tag === "text")) {
					const label = children.map(child => child.text).join("").trim();
					const fallbackLabel = label.startsWith("@") ? label : `@${label || userId.slice(1)}`;
					const text = displayMatrixMentionLink(names[userId] || fallbackLabel) ?? userId;
					return [{ tag: "mention", url, text }];
				}
				return url ? [{ tag, url, children }] : children;
			}
			if (tag === "font" || tag === "span") {
				const color = node.getAttribute("data-mx-color") || "";
				return [{ tag: "span", children, color: /^#[\da-f]{6}$/iu.test(color) ? color : undefined }];
			}
			return elements.has(tag) ? [{ tag, children }] : children;
		};
		return Array.from(template.content.childNodes).flatMap(node => parseNode(node, 0));
	}
	const nodes = $derived(parse(html, images, mentionUserIds, mentionNames));
</script>

{#snippet render(nodes: RichNode[])}
	{#each nodes as node}
		{#if node.tag === "text"}{node.text}
		{:else if node.tag === "img"}<img class:matrix-emoticon={node.emoticon} class:matrix-image={!node.emoticon} src={node.url} alt={node.text} width={node.width} height={node.height} loading="lazy" decoding="async" />
		{:else if node.tag === "mention"}<ChatMention label={node.text || ""} href={node.url} />
		{:else if node.tag === "a"}<a class="matrix-link" href={node.url} target="_blank" rel="nofollow noopener noreferrer">{@render render(node.children || [])}</a>
		{:else if node.tag === "br"}<br />
		{:else if node.tag === "hr"}<hr />
		{:else if node.tag === "span"}<span style:color={node.color}>{@render render(node.children || [])}</span>
		{:else}<svelte:element this={node.tag}>{@render render(node.children || [])}</svelte:element>{/if}
	{/each}
{/snippet}

<div class="matrix-rich">{#if nodes.length}{@render render(nodes)}{:else}{fallback}{/if}</div>

<style>
	.matrix-rich { overflow-wrap: anywhere; white-space: normal; line-height: 1.8; }
	.matrix-rich :global(p) { margin: 0; }
	.matrix-rich :global(ul) { list-style: disc; padding-left: 1.5em; }
	.matrix-rich :global(ol) { list-style: decimal; padding-left: 1.5em; }
	.matrix-rich :global(pre) { overflow: auto; }
	.matrix-link { color: var(--tea-accent); text-decoration: underline; }
	.matrix-image { display: inline-block; vertical-align: bottom; max-width: 100%; height: auto; border-radius: 8px; }
	.matrix-emoticon { display: inline-block; vertical-align: middle; width: auto; max-width: 64px; height: 1.7em; object-fit: contain; }
</style>
