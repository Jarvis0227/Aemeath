<script lang="ts">
	import { onMount } from "svelte";
	import type { ChatMessage } from "@/types/chat";
	import ChatName from "./ChatName.svelte";
	let { apiBase, onclose, onjump }: { apiBase: string; onclose: () => void; onjump: (id: number) => void } = $props();
	let dialog: HTMLDialogElement;
	let query = $state(""); let nick = $state(""); let from = $state(""); let to = $state("");
	let records = $state<ChatMessage[]>([]); let total = $state(0); let hasMore = $state(false);
	let loading = $state(false); let error = $state(""); let searched = $state(false);
	let applied = new URLSearchParams(); let controller: AbortController | undefined;
	const date = (value: number) => new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai" }).format(value);
	async function search(more = false) {
		controller?.abort(); const request = new AbortController(); controller = request;
		loading = true; error = "";
		if (!more) applied = new URLSearchParams({ q: query.trim(), nick: nick.trim(), from, to });
		const params = new URLSearchParams(applied);
		if (more && records.length) params.set("before", String(records[records.length - 1].id));
		try {
			const response = await fetch(`${apiBase}/messages/search/?${params}`, { credentials: "same-origin", signal: request.signal });
			const result = await response.json();
			if (!response.ok) throw new Error(result.error || "暂时无法搜索，请重试");
			if (request.signal.aborted) return;
			records = more ? [...records, ...result.messages] : result.messages; total = result.total; hasMore = result.hasMore; searched = true;
		} catch (cause) { if (!request.signal.aborted) error = (cause as Error).message; }
		finally { if (!request.signal.aborted) loading = false; }
	}
	onMount(() => { dialog.showModal(); return () => { controller?.abort(); dialog.close(); }; });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (The native dialog backdrop dismisses search.) -->
<dialog bind:this={dialog} class="chat-search" aria-labelledby="tea-search-title" onclose={onclose} onclick={(event) => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } }}>
	<header><div><h2 id="tea-search-title">翻翻茶室往事</h2><p>找到那句话，回到聊天的那一刻。</p></div><button class="close" type="button" aria-label="关闭聊天记录搜索" onclick={() => dialog.close()}>×</button></header>
	<form onsubmit={(event) => { event.preventDefault(); void search(); }}>
		<label class="keyword"><span>关键词</span><input type="search" bind:value={query} maxlength="80" placeholder="还记得聊过什么吗…" /></label>
		<label><span>茶友昵称</span><input bind:value={nick} maxlength="40" placeholder="所有茶友" /></label>
		<div class="dates"><label><span>开始日期</span><input type="date" bind:value={from} max={to || undefined} /></label><label><span>结束日期</span><input type="date" bind:value={to} min={from || undefined} /></label></div>
		<button type="submit" class="primary" disabled={loading}>{loading ? "正在寻找…" : "搜索聊天记录"}</button>
	</form>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<div class="results" aria-busy={loading}>
		{#if !searched}<div class="empty"><span aria-hidden="true">🍵</span><p>输入关键词或昵称，也可以按日期查找。</p></div>{:else if !records.length}<p class="empty">没有找到相关消息，换个条件试试。</p>{:else}
			<p class="count">找到 {total} 条消息 · 点击可回到原处</p>
			{#each records as message (message.id)}<button class="result" type="button" onclick={() => onjump(message.id)}><span class="byline"><strong><ChatName person={message.author} interactive={false} /></strong><time>{date(message.createdAt)}</time></span><span class="excerpt">{message.inThread || message.threadRootId ? "讨论串回复 · 点开查看" : message.image ? "🖼️ [图片]" : message.file ? message.file.name : message.text}</span><span class="jump">回到这条消息 ↗</span></button>{/each}
			{#if hasMore}<button class="more" type="button" disabled={loading} onclick={() => void search(true)}>{loading ? "正在翻阅…" : "再看看更早的"}</button>{/if}
		{/if}
	</div>
</dialog>

<style>
	.chat-search { display: none; flex-direction: column; width: min(620px, calc(100vw - 28px)); height: min(720px, calc(100dvh - 40px)); margin: auto; padding: 0; color: var(--deep-text, #42546d); border: 1px solid #e8d7e580; border-radius: 28px; background: var(--card-bg, #fff); box-shadow: 0 24px 80px #25385530; }
	.chat-search[open] { display: flex; }
	.chat-search::backdrop { background: #25334c55; backdrop-filter: blur(7px); }
	header { display: flex; align-items: flex-start; justify-content: space-between; padding: 24px 26px 16px; }
	h2 { margin: 0; font-size: 20px; font-weight: 700; } p { margin: 6px 0 0; font-size: 12px; color: var(--content-meta, #8390a5); }
	button { font: inherit; cursor: pointer; transition: background .18s, transform .18s; } button:disabled { opacity: .5; cursor: wait; } button:active { transform: scale(.98); }
	button:focus-visible, input:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	.close { width: 34px; height: 34px; border-radius: 50%; background: #b4a0b510; font-size: 25px; }
	form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 0 26px 20px; border-bottom: 1px solid #cfb4c525; }
	label { display: flex; flex-direction: column; min-width: 0; gap: 6px; font-size: 11px; } input { min-width: 0; width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cfb4c535; border-radius: 14px; background: transparent; font: inherit; font-size: 13px; color: inherit; }
	.dates { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
	.primary { grid-column: 1 / -1; padding: 10px; border-radius: 999px; color: var(--primary); background: color-mix(in srgb, var(--primary) 12%, transparent); font-size: 12px; }
	.results { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 16px 26px 24px; } .empty { display: grid; place-content: center; text-align: center; min-height: 130px; font-size: 12px; } .empty > span { font-size: 32px; }
	.count { margin: 0 0 14px; } .result { display: block; width: 100%; text-align: left; padding: 14px; margin-bottom: 10px; border-radius: 18px; border: 1px solid #cfb4c525; background: #a8bfd508; } .result:hover { background: color-mix(in srgb, var(--primary) 7%, transparent); }
	.byline { display: flex; align-items: center; gap: 12px; font-size: 12px; } time { margin-left: auto; color: var(--content-meta); font-size: 10px; white-space: nowrap; } .excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; white-space: pre-wrap; font-size: 13px; line-height: 1.8; margin: 8px 0; } .jump { font-size: 10px; color: var(--primary); } .more { display: block; margin: 16px auto 0; padding: 9px 18px; border-radius: 999px; background: #a8bfd518; font-size: 12px; } .error { padding: 0 26px 12px; color: #c85976; }
	@media (max-width: 480px) { header { padding: 20px 18px 16px; } form { padding: 0 18px 16px; } .results { padding: 14px 18px 20px; } }
	@media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
