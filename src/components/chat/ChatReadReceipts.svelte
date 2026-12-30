<script lang="ts">
	import { onDestroy } from "svelte";
	import type { ChatReader, ChatReadReceipts } from "@/types/chat";
	import { openChatProfile } from "@/utils/chat-profile";
	import { DEFAULT_COMMENT_AVATAR } from "@/utils/comment-avatars";

	let { apiBase, messageId, receipt }: { apiBase: string; messageId: number; receipt: ChatReadReceipts } = $props();
	let trigger: HTMLButtonElement;
	let panel: HTMLElement;
	let closeTimer: ReturnType<typeof setTimeout> | undefined;
	let request: AbortController | undefined;
	let expanded = $state(false);
	let loaded = $state<ChatReader[]>([]);
	let offset = $state(0);
	let hasMore = $state(false);
	let loading = $state(false);
	let error = $state(false);
	const readers = $derived(offset ? loaded : receipt.readers);
	const extra = $derived(Math.max(0, receipt.count - receipt.readers.length));

	async function loadReaders(start: number) {
		if (loading) return;
		const controller = new AbortController();
		request = controller;
		loading = true; error = false;
		try {
			const response = await fetch(`${apiBase}/messages/${messageId}/readers/?offset=${start}`, { credentials: "same-origin", signal: controller.signal });
			if (!response.ok) throw new Error();
			const data = await response.json() as ChatReadReceipts & { hasMore: boolean };
			const unique = new Map((start ? loaded : []).map(reader => [reader.id, reader]));
			for (const reader of data.readers) unique.set(reader.id, reader);
			loaded = [...unique.values()];
			offset = start + data.readers.length;
			hasMore = data.hasMore;
		} catch { if (!controller.signal.aborted) error = true; }
		finally { if (request === controller) { request = undefined; loading = false; } }
	}

	function reveal(focus = false) {
		clearTimeout(closeTimer);
		if (!panel.matches(":popover-open")) {
			const rect = trigger.getBoundingClientRect();
			const width = Math.min(240, innerWidth - 16);
			const above = rect.top - 8, below = innerHeight - rect.bottom - 8;
			const placeAbove = above >= 240 || above > below;
			panel.style.left = `${Math.max(8, Math.min(rect.right - width, innerWidth - width - 8))}px`;
			panel.style.top = placeAbove ? "auto" : `${rect.bottom + 5}px`;
			panel.style.bottom = placeAbove ? `${innerHeight - rect.top + 5}px` : "auto";
			panel.style.maxHeight = `${Math.min(320, placeAbove ? above : below)}px`;
			panel.showPopover();
			if (extra > 0) void loadReaders(0);
		}
		if (focus) panel.querySelector<HTMLButtonElement>(".reader-button")?.focus();
	}

	function dismiss() { clearTimeout(closeTimer); if (panel.matches(":popover-open")) panel.hidePopover(); }
	function showReaderProfile(id: string) {
		dismiss();
		trigger.focus({ preventScroll: true });
		openChatProfile(id);
	}
	function hover(event: PointerEvent) { if (event.pointerType !== "touch" && matchMedia("(hover: hover)").matches) reveal(); }
	function scheduleDismiss(event: PointerEvent) {
		if (event.pointerType === "touch") return;
		closeTimer = setTimeout(() => { if (!panel.contains(document.activeElement)) dismiss(); }, 180);
	}
	function toggle(event: MouseEvent) {
		if (event.detail === 0) { reveal(true); return; }
		if (panel.matches(":popover-open") && !matchMedia("(hover: hover)").matches) { dismiss(); return; }
		reveal();
	}
	function fallback(event: Event) {
		const avatar = event.currentTarget as HTMLImageElement;
		if (avatar.getAttribute("src") !== DEFAULT_COMMENT_AVATAR) avatar.src = DEFAULT_COMMENT_AVATAR;
	}
	onDestroy(() => { clearTimeout(closeTimer); request?.abort(); });
</script>

<div class="receipts">
	<button class="receipt-trigger" type="button" bind:this={trigger} aria-label={`已读 ${receipt.count} 人，查看名单`} aria-haspopup="dialog" aria-expanded={expanded} aria-controls={`tea-readers-${messageId}`} onpointerenter={hover} onpointerleave={scheduleDismiss} onclick={toggle}>
		{#each receipt.readers as reader (reader.id)}<img src={reader.avatar} alt="" width="17" height="17" loading="lazy" onerror={fallback} />{/each}
		{#if extra > 0}<span>+{extra}</span>{/if}
	</button>
	<section class="readers" popover="auto" role="dialog" aria-labelledby={`tea-readers-title-${messageId}`} tabindex="-1" id={`tea-readers-${messageId}`} bind:this={panel} ontoggle={() => expanded = panel.matches(":popover-open")} onpointerenter={() => clearTimeout(closeTimer)} onpointerleave={scheduleDismiss} onfocusout={(event) => { if (event.relatedTarget instanceof Node && !panel.contains(event.relatedTarget) && event.relatedTarget !== trigger) dismiss(); }}>
		<header><strong id={`tea-readers-title-${messageId}`}>已读成员</strong><span>{receipt.count} 人</span></header>
		<ul>
			{#each readers as reader (reader.id)}
				<li><button class="reader-button" type="button" aria-haspopup="dialog" aria-label={`查看 ${reader.nick} 的资料`} onclick={() => showReaderProfile(reader.id)}>
					<img src={reader.avatar} alt="" width="24" height="24" loading="lazy" onerror={fallback} />
					<span class="reader-name">{reader.nick}{#if reader.siteName}<small>{reader.siteName}</small>{/if}</span>
					<span class="arrow" aria-hidden="true">›</span>
				</button></li>
			{/each}
		</ul>
		{#if loading}<p role="status">正在加载…</p>
		{:else if error || hasMore}<button class="more" type="button" onclick={() => void loadReaders(offset)}>{error ? "加载失败，点击重试" : "查看更多"}</button>{/if}
	</section>
</div>

<style>
	.receipts { width: fit-content; }
	.receipt-trigger { --receipt-avatar-size: 17px; display: flex; align-items: center; box-sizing: border-box; min-height: var(--tea-receipt-height, 24px); padding: 1px 4px; border: 0; border-radius: 10px; background: transparent; color: var(--tea-muted); font-size: 11px; cursor: pointer; }
	.receipt-trigger:hover, .receipt-trigger[aria-expanded="true"] { background: var(--tea-soft); }
	.receipt-trigger img + img { margin-inline-start: calc(var(--receipt-avatar-size) / -3); }
	.receipt-trigger img { box-sizing: border-box; width: var(--receipt-avatar-size); height: var(--receipt-avatar-size); border: 1px solid var(--card-bg); }
	.receipt-trigger span { margin-inline-start: 4px; }
	img { flex: none; border-radius: 50%; object-fit: cover; background: var(--tea-soft); }
	.readers { position: fixed; inset: auto; width: min(240px, calc(100vw - 16px)); box-sizing: border-box; margin: 0; padding: 0; overflow-y: auto; overscroll-behavior: contain; border: 1px solid var(--tea-line); border-radius: 13px; background: var(--card-bg, white); color: var(--tea-text); box-shadow: 0 8px 24px #0003; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--tea-line); font-size: 12px; }
	header span, small, .arrow { color: var(--tea-muted); }
	ul { margin: 0; padding: 4px; list-style: none; }
	.reader-button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border: 0; border-radius: 8px; background: transparent; color: inherit; font-size: 12px; text-align: start; cursor: pointer; }
	.reader-button:hover, .reader-button:focus-visible { background: var(--tea-soft); }
	.reader-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	small { display: block; font-size: 10px; }
	.arrow { font-size: 18px; }
	p, .more { margin: 0; padding: 7px 12px 10px; color: var(--tea-muted); font-size: 12px; }
	.more { width: 100%; background: transparent; }
	@media (pointer: coarse) { .reader-button { min-height: 42px; } }
</style>
