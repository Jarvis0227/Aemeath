<script lang="ts">
	import type { ChatEmoji } from "@/utils/chat-emojis";
	import { parseChatMarkdown, type ChatInlineNode, type ChatMarkdownBlock } from "@/utils/chat-markdown";
	import { collapseRepeatedChatMention } from "@/utils/chat-mentions";
	import ChatPlainText from "./ChatPlainText.svelte";
	import ChatCode from "./ChatCode.svelte";
	let { text, emojis, onlink, mentionAll = false, mentionLabels = [], collapseRepeatedMention = false }: { text: string; emojis: Map<string, ChatEmoji>; mentionAll?: boolean; mentionLabels?: readonly string[]; collapseRepeatedMention?: boolean; onlink?: (href: string) => boolean } = $props();
	function followLink(event: MouseEvent, href?: string) {
		if (href && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && onlink?.(href)) event.preventDefault();
	}
	const content = $derived(parseChatMarkdown(text));
</script>
{#snippet inline(nodes: ChatInlineNode[], interactive = true)}
	{#each nodes as node}
		{#if node.type === "text"}<ChatPlainText text={interactive && collapseRepeatedMention ? collapseRepeatedChatMention(node.text || "") : node.text || ""} {emojis} {interactive} {mentionAll} {mentionLabels} />
		{:else if node.type === "br"}<br />
		{:else if node.type === "code"}<code class="inline-code">{node.text}</code>
		{:else if node.type === "image"}<a class="chat-markdown-image" href={node.src} target="_blank" rel="nofollow noopener noreferrer"><img src={node.src} alt={node.text || "Markdown 图片"} loading="lazy" decoding="async" referrerpolicy="no-referrer" /></a>
		{:else if node.type === "link"}<a href={node.href} target="_blank" rel="nofollow noopener noreferrer" onclick={(event) => followLink(event, node.href)}>{@render inline(node.children || [], false)}</a>
		{:else if node.type === "strong"}<strong>{@render inline(node.children || [], interactive)}</strong>
		{:else if node.type === "em"}<em>{@render inline(node.children || [], interactive)}</em>
		{:else if node.type === "del"}<del>{@render inline(node.children || [], interactive)}</del>{/if}
	{/each}
{/snippet}
{#snippet blocks(items: ChatMarkdownBlock[])}
	{#each items as block}
		{#if block.type === "code"}<ChatCode text={block.text || ""} language={block.language} />
		{:else if block.type === "quote"}<blockquote>{@render blocks(block.children || [])}</blockquote>
		{:else if block.type === "list"}
			{#if block.ordered}<ol start={block.start}>{#each block.items || [] as item}<li>{@render blocks(item)}</li>{/each}</ol>
			{:else}<ul>{#each block.items || [] as item}<li>{@render blocks(item)}</li>{/each}</ul>{/if}
		{:else if block.type === "table"}<div class="table-scroll"><table><thead><tr>{#each block.header || [] as cell}<th>{@render inline(cell)}</th>{/each}</tr></thead><tbody>{#each block.rows || [] as row}<tr>{#each row as cell}<td>{@render inline(cell)}</td>{/each}</tr>{/each}</tbody></table></div>
		{:else if block.type === "hr"}<hr />
		{:else if block.type === "heading"}<div class="message-heading" role="heading" aria-level={block.depth}>{@render inline(block.inline || [])}</div>
		{:else}<p>{@render inline(block.inline || [])}</p>{/if}
	{/each}
{/snippet}
<div class="chat-rich-text">{@render blocks(content)}</div>
<style>
	.chat-rich-text { min-width: 0; overflow-wrap: anywhere; white-space: normal; line-height: 1.8; }p { margin: 0; white-space: pre-wrap; }p + p { margin-top: .6em; }
	a { color: var(--tea-accent, #507dab); text-decoration: underline; text-underline-offset: 3px; }a:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	.inline-code { padding: .13em .35em; border-radius: 5px; background: color-mix(in srgb, var(--primary) 11%, transparent); font-family: "JetBrains Mono", Consolas, monospace; font-size: .92em; white-space: pre-wrap; }
	.chat-markdown-image { display: block; width: fit-content; max-width: 100%; margin: .45em 0; text-decoration: none; }
	.chat-markdown-image img { display: block; width: auto; max-width: min(100%, 280px); max-height: 240px; height: auto; border: 1px solid var(--tea-line, #ced9e8); border-radius: 10px; background: color-mix(in srgb, var(--primary) 4%, transparent); object-fit: contain; }
	blockquote { margin: .5em 0; padding: .3em .7em; border-left: 2px solid #779ac4; border-radius: 6px; background: #eef3fa; color: var(--tea-text, #263044); }
	:global(.dark) blockquote { border-left-color: #86aad8; background: #2c3b54; }
	ul, ol { margin: .4em 0; padding-left: 1.6em; }ul { list-style: disc; }ol { list-style: decimal; }li + li { margin-top: .15em; }
	.message-heading { margin: .5em 0 .2em; font-weight: 700; font-size: 1.08em; }hr { border: 0; border-top: 1px solid var(--tea-line, #ced9e8); margin: .7em 0; }
	.table-scroll { overflow-x: auto; margin: .5em 0; }table { border-collapse: collapse; font-size: .94em; white-space: normal; }th, td { padding: .3em .6em; border: 1px solid var(--tea-line, #ced9e8); }th { background: color-mix(in srgb, var(--primary) 7%, transparent); }
	@media (max-width: 600px) { .chat-markdown-image img { max-width: min(100%, 220px); max-height: 200px; } }
</style>
