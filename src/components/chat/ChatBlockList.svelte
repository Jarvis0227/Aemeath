<script lang="ts">
	import { onMount } from "svelte";
	import type { ChatBlockedUser } from "@/types/chat";
	import ChatAvatar from "./ChatAvatar.svelte";
	let { apiBase }: { apiBase: string } = $props();
	let users = $state<ChatBlockedUser[]>([]), loading = $state(true), busy = $state("");
	let error = $state("");
	const controller = new AbortController();
	async function load() {
		loading = true; error = "";
		try { const response = await fetch(`${apiBase}/blocks/`, { credentials: "same-origin", signal: controller.signal }); const result = await response.json(); if (!response.ok) throw new Error(result.error || "无法读取屏蔽列表"); users = result.users; }
		catch (cause) { if (!controller.signal.aborted) error = (cause as Error).message; }
		finally { loading = false; }
	}
	async function unblock(id: string) {
		busy = id; error = "";
		try {
			const response = await fetch(`${apiBase}/blocks/`, { method: "POST", credentials: "same-origin", signal: controller.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, blocked: false }) });
			const result = await response.json(); if (!response.ok) throw new Error(result.error || "解除屏蔽失败");
			users = result.users; window.dispatchEvent(new CustomEvent("tingyu:blocks", { detail: result }));
		} catch (cause) { if (!controller.signal.aborted) error = (cause as Error).message; }
		finally { busy = ""; }
	}
	onMount(() => { void load(); const changed = (event: Event) => { const result = (event as CustomEvent<{ users?: ChatBlockedUser[] }>).detail; if (result.users) users = result.users; }; window.addEventListener("tingyu:blocks", changed); return () => { controller.abort(); window.removeEventListener("tingyu:blocks", changed); }; });
</script>
<section class="block-list" aria-label="个人屏蔽列表"><h3>屏蔽的茶友 <small>{users.length}/200</small></h3><p class="hint">只影响你的阅读和提醒，不会删除消息，也不会通知对方。可在茶友资料或头像菜单中添加。</p>
	{#if loading}<p class="hint">正在读取…</p>{:else if !users.length && !error}<p class="empty">还没有屏蔽的茶友。</p>{:else}<ul>{#each users as person (person.id)}<li><ChatAvatar {person} round /><span>{person.nick}</span><button type="button" disabled={Boolean(busy)} onclick={() => void unblock(person.id)}>{busy === person.id ? "处理中…" : "解除屏蔽"}</button></li>{/each}</ul>{/if}
	{#if error}<p class="error" role="alert">{error}</p><button type="button" onclick={() => void load()}>重新读取</button>{/if}
</section>
<style>
	.block-list { padding: 16px; margin: 20px 0; border: 1px solid var(--profile-line, #ead7d980); border-radius: 16px; }h3 { display: flex; justify-content: space-between; font-size: 13px; font-weight: 650; }h3 small, .hint, .empty { color: var(--profile-muted, #808397); font-size: 11px; }.hint { margin: 8px 0 12px; line-height: 1.8; }ul { padding: 0; list-style: none; }li { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-top: 1px solid var(--profile-line, #ead7d980); font-size: 12px; }li :global(.chat-avatar) { width: 30px; height: 30px; }li span { flex: 1; }button { padding: 7px 10px; border-radius: 8px; color: var(--primary); background: color-mix(in srgb, var(--primary) 7%, transparent); font-size: 11px; cursor: pointer; }button:disabled { opacity: .5; }.error { color: #bc536d; font-size: 12px; }button:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
</style>
