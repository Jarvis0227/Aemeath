<script lang="ts">
	import type { ChatShareOption } from "@/types/chat";
	import FriendRecommendationStar from "@/components/friends/FriendRecommendationStar.svelte";
	import { onMount } from "svelte";

	let { catalog, onsend, onclose }: {
		catalog: ChatShareOption[];
		onsend: (option: ChatShareOption) => Promise<void>;
		onclose: () => void;
	} = $props();

	const tabs = [{ kind: "article", label: "文章" }, { kind: "friend", label: "友链" }] as const;
	let kind = $state<ChatShareOption["kind"]>("article");
	let query = $state("");
	let sending = $state("");
	let error = $state("");
	let search: HTMLInputElement;
	let list: HTMLDivElement;
	let active = false;
	const options = $derived(catalog.filter(item => item.kind === kind));
	const matches = $derived(options.filter(item => {
		const term = query.trim().toLocaleLowerCase();
		return !term || [item.title, item.description, item.category, item.recommendation, ...(item.tags || []), ...(kind === "friend" ? [item.url] : [])]
			.some(value => value?.toLocaleLowerCase().includes(term));
	}));

	onMount(() => {
		active = true;
		if (!matchMedia("(pointer: coarse)").matches) search.focus({ preventScroll: true });
		return () => { active = false; };
	});

	function select(next: ChatShareOption["kind"]) {
		kind = next;
		query = "";
		error = "";
		list?.scrollTo(0, 0);
	}

	async function send(item: ChatShareOption) {
		if (sending) return;
		sending = item.url;
		error = "";
		try {
			await onsend(item);
			if (active) onclose();
		} catch (reason) {
			error = reason instanceof Error ? reason.message : "分享失败，请重试";
		} finally { sending = ""; }
	}
</script>

<section id="tea-share-picker" class="share-picker" role="dialog" aria-label="分享文章或友链">
	<header>
		<div class="categories" role="group" aria-label="分享类型">
			{#each tabs as tab}
				<button type="button" aria-pressed={kind === tab.kind} disabled={Boolean(sending)} onclick={() => select(tab.kind)}>
					{tab.label}<span>{catalog.filter(item => item.kind === tab.kind).length}</span>
				</button>
			{/each}
		</div>
		<button type="button" class="close" aria-label="关闭分享菜单" onclick={onclose}>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
		</button>
	</header>
	<label class="search">
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></svg>
		<input type="search" bind:this={search} bind:value={query} aria-label={kind === "article" ? "搜索文章" : "搜索友链"} placeholder={kind === "article" ? "搜索文章标题或分类…" : "搜索友链名称或网址…"} oninput={() => list?.scrollTo(0, 0)} />
	</label>
	<div class="entries" bind:this={list}>
		{#each matches as item (item.url)}
			<button class="entry" class:friend={kind === "friend"} type="button" disabled={Boolean(sending)} onclick={() => void send(item)}>
				<span class="thumbnail">
					{#if item.preview}<img src={item.preview} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror={(event) => { event.currentTarget.hidden = true; }} />
					{:else}<span aria-hidden="true">▤</span>{/if}
				</span>
				<span class="entry-copy">
					<span class="entry-heading">
						<strong>{item.title}</strong>
						{#if item.recommendation}<span class="recommended"><FriendRecommendationStar />{item.recommendation}</span>{/if}
					</span>
					{#if item.description}<span class="description">{item.description}</span>{/if}
					<span class="metadata">
						{#if item.kind === "friend"}
							<span class="domain" title={item.url}>{new URL(item.url).hostname}</span>
						{:else}
							{#if item.category}<span class="tag">{item.category}</span>{/if}
							{#if item.date}<time datetime={item.date}>{item.date}</time>{/if}
						{/if}
						<span class="share-action">{sending === item.url ? "发送中…" : "分享 ↗"}</span>
					</span>
				</span>
			</button>
		{:else}
			<p class="empty">没有找到{kind === "article" ? "文章" : "友链"}</p>
		{/each}
	</div>
	<footer>
		{#if error}<span role="alert" class="error">{error}</span>
		{:else}<span>{matches.length} / {options.length} {kind === "article" ? "篇文章" : "个友链"}</span><span>点击卡片直接分享</span>{/if}
	</footer>
</section>

<style>
	.share-picker { position: absolute; z-index: 10; inset: auto auto calc(100% + 10px) 0; display: flex; flex-direction: column; width: min(420px, calc(100vw - 36px)); max-height: min(560px, 65dvh); overflow: hidden; background: var(--card-bg); border: 1px solid var(--tea-line); border-radius: 16px; color: var(--tea-text); box-shadow: 0 10px 30px #233b5d38; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px 7px; }
	.categories { display: flex; gap: 2px; padding: 3px; border: 1px solid var(--tea-line); border-radius: 999px; background: var(--tea-soft); }
	.categories button { display: flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 650; }
	.categories button[aria-pressed="true"] { background: var(--card-bg); box-shadow: 0 1px 4px #0002; }
	.categories button span { padding: 0 4px; border-radius: 8px; background: var(--tea-soft); font-size: 10px; }
	.close { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; }
	.close:hover { background: var(--tea-soft); }
	.search { display: flex; align-items: center; gap: 7px; margin: 0 12px 8px; padding: 0 9px; border: 1px solid var(--tea-line); border-radius: 8px; color: var(--tea-muted); }
	.search:focus-within { border-color: var(--primary); }
	input { min-width: 0; width: 100%; padding: 6px 0; color: var(--tea-text); outline: none; font-size: 12px; }
	.entries { min-height: 0; overflow: auto; overscroll-behavior: contain; display: grid; gap: 5px; padding: 8px 10px; border-block: 1px solid var(--tea-line); scrollbar-width: thin; }
	.entry { display: grid; grid-template-columns: 78px minmax(0, 1fr); align-items: center; gap: 10px; text-align: start; padding: 7px 8px; min-height: 65px; border: 1px solid var(--tea-line); border-radius: 11px; }
	.entry.friend { grid-template-columns: 48px minmax(0, 1fr); padding-block: 8px; }
	.entry:is(:hover, :focus-visible) { border-color: var(--primary); background: var(--tea-soft); }
	.entry:disabled { cursor: progress; }
	.thumbnail { display: grid; place-items: center; width: 100%; height: 48px; overflow: hidden; border-radius: 7px; color: var(--tea-muted); background: var(--tea-soft); }
	img { width: 100%; height: 100%; object-fit: cover; }
	.entry-copy { display: grid; min-width: 0; gap: 2px; font-size: 12px; }
	.friend .entry-copy { line-height: 1.25; }
	.entry-heading { display: flex; align-items: center; min-width: 0; gap: 6px; }
	.entry-heading strong, .description, .domain { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.description, .metadata, footer, .empty { color: var(--tea-muted); }
	.metadata { display: flex; align-items: center; gap: 6px; font-size: 10px; }
	.tag, .recommended { padding: 0 4px; border-radius: 4px; background: var(--tea-soft); color: var(--tea-text); }
	.recommended { --friend-recommendation-star-size: 0.65rem; display: inline-flex; flex: none; align-items: center; gap: 3px; color: #865100; background: #ffefbc; font-size: 10px; line-height: 1.4; white-space: nowrap; }
	.share-action { flex: none; margin-inline-start: auto; opacity: 0; }
	.entry:is(:hover, :focus-visible, :disabled) .share-action { opacity: 1; }
	.empty { padding: 22px 0; text-align: center; font-size: 12px; }
	footer { display: flex; justify-content: space-between; gap: 8px; padding: 6px 12px; font-size: 11px; }
	.error { color: var(--tea-text); }
	@media (hover: none) { .share-action { opacity: 1; } }
</style>
