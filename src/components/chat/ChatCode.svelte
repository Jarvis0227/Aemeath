<script lang="ts">
	import { chatHighlighter } from "@/utils/chat-code";
	let { text, language = "text" }: { text: string; language?: string } = $props();
	let highlighted = $state("");
	let feedback = $state("");
	$effect(() => {
		const source = text, lang = language.toLowerCase();
		let alive = true;
		highlighted = "";
		if (lang !== "text" && lang !== "plaintext") void chatHighlighter().then((highlighter) => {
			if (alive && highlighter.getLanguage(lang)) highlighted = highlighter.highlight(source, { language: lang, ignoreIllegals: true }).value;
		}).catch(() => {});
		return () => { alive = false; };
	});
	async function copy() {
		try { await navigator.clipboard.writeText(text); feedback = "已复制"; }
		catch { feedback = "请选中代码复制"; }
	}
</script>
<div class="chat-code"><div class="code-toolbar"><span>{language}</span><button type="button" onclick={copy}>{feedback || "复制代码"}</button></div><pre><code>{#if highlighted}{@html highlighted}{:else}{text}{/if}</code></pre></div>
<style>
	.chat-code { margin: 7px 0; overflow: hidden; border: 1px solid var(--tea-line, #ced9e8); border-radius: 10px; background: #f5f7fb; color: #35445e; font-size: 12px; white-space: normal; }
	.code-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 5px 10px; border-bottom: 1px solid var(--tea-line, #ced9e8); color: #7c879a; font: 10px/1.6 var(--font-active-sans); }
	button { padding: 3px 5px; border-radius: 5px; cursor: pointer; color: var(--tea-accent, #507dab); }button:focus-visible { outline: 2px solid var(--primary); }
	pre { overflow-x: auto; margin: 0; padding: 10px 12px; max-width: 100%; white-space: pre; }code { font-family: "JetBrains Mono", Consolas, monospace; line-height: 1.7; }
	code :global(.hljs-keyword), code :global(.hljs-selector-tag) { color: #9460ad; }code :global(.hljs-string), code :global(.hljs-attr) { color: #38856d; }code :global(.hljs-comment) { color: #8692a5; }code :global(.hljs-number), code :global(.hljs-literal) { color: #b46c34; }code :global(.hljs-title) { color: #427eac; }
	:global(.dark) .chat-code { background: #182538; color: #d4e0ef; }:global(.dark) .code-toolbar { color: #a2b0c6; }:global(.dark) code :global(.hljs-keyword) { color: #d5a1eb; }:global(.dark) code :global(.hljs-string) { color: #8fceb3; }:global(.dark) code :global(.hljs-title) { color: #93c8f0; }
</style>
