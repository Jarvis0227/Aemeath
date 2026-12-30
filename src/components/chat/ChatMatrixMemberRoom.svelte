<script lang="ts">
	import { onMount, tick } from "svelte";
	type Message = { id: string; author: string; text: string; createdAt: number; matrixURL?: string };
	let { apiBase, onclose }: { apiBase: string; onclose: () => void } = $props();
	let dialog: HTMLDialogElement;
	let feed: HTMLOListElement;
	let messages = $state<Message[]>([]);
	let before = $state("");
	let history = $state(false);
	let loading = $state(false);
	let sending = $state(false);
	let ready = $state(false);
	let error = $state("");
	let sendError = $state("");
	let draft = $state("");
	let pending: { id: string; text: string } | undefined;
	const requests = new AbortController();
	const endpoint = `${apiBase}/federation/member-messages/`;
	const time = new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Shanghai" });

	async function load(older = false, accessOnly = false) {
		if (loading || requests.signal.aborted || (older && !before)) return;
		loading = true;
		const previousHeight = feed?.scrollHeight ?? 0;
		const stayAtBottom = !feed || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40;
		try {
			const query = accessOnly ? "?access=1" : older ? `?${new URLSearchParams({ before })}` : "";
			const response = await fetch(endpoint + query, { signal: requests.signal, credentials: "same-origin", cache: "no-store" });
			const result = await response.json();
			if (!response.ok) {
				throw new Error(result.error || "暂时无法读取 Matrix 消息");
			}
			if (accessOnly) return;
			if (older) {
				const existing = new Set(messages.map(message => message.id));
				messages = [...result.messages.filter((message: Message) => !existing.has(message.id)), ...messages];
			} else messages = result.messages;
			history = older;
			before = result.before;
			ready = true;
			error = "";
			await tick();
			if (older && feed) feed.scrollTop += feed.scrollHeight - previousHeight;
			else if (stayAtBottom && feed) feed.scrollTop = feed.scrollHeight;
		} catch (cause) {
			if (requests.signal.aborted) return;
			ready = false; messages = []; before = ""; history = false;
			error = (cause as Error).message;
		}
		finally { loading = false; }
	}

	async function send() {
		const text = draft.trim();
		if (!text || sending || !ready) return;
		if (pending?.text !== text) pending = { text, id: crypto.randomUUID() };
		sending = true;
		sendError = "";
		try {
			const response = await fetch(endpoint, { method: "POST", credentials: "same-origin", signal: requests.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId: pending.id, text }) });
			const result = await response.json();
			if (!response.ok) throw new Error(result.error || "发送失败，请重试");
			draft = "";
			pending = undefined;
			void load();
		} catch (cause) { if (!requests.signal.aborted) sendError = (cause as Error).message; }
		finally { sending = false; }
	}

	onMount(() => {
		dialog.showModal();
		void load();
		const timer = setInterval(() => void load(false, history), 8000);
		return () => { clearInterval(timer); requests.abort(); };
	});
</script>

<dialog bind:this={dialog} aria-labelledby="matrix-member-room-title" onclose={onclose}>
	<header><h2 id="matrix-member-room-title">Matrix 成员聊天</h2><button type="button" onclick={() => dialog.close()} aria-label="关闭成员聊天">关闭</button></header>
	{#if error}<p class="notice" role="status">{error}</p>{/if}
	{#if ready}
		<div class="history-actions">
			<button type="button" disabled={!before || loading} onclick={() => void load(true)}>更早消息</button>
			<button type="button" disabled={loading} onclick={() => void load()}>最新消息</button>
		</div>
		<ol bind:this={feed} class="feed" aria-label="Matrix 消息">
			{#each messages as message (message.id)}
				<li><div class="byline"><strong>{message.author}</strong>{#if message.createdAt}<time>{time.format(message.createdAt)}</time>{/if}</div><p>{message.text}</p>{#if message.matrixURL}<a href={message.matrixURL} target="_blank" rel="noreferrer">在 Matrix 查看附件</a>{/if}</li>
			{:else}<li class="notice">暂时没有可见消息</li>{/each}
		</ol>
		<form onsubmit={(event) => { event.preventDefault(); void send(); }}>
			<label for="matrix-member-text">发送到 Matrix 大厅</label>
			<textarea id="matrix-member-text" bind:value={draft} maxlength="1000" rows="2" disabled={sending}></textarea>
			{#if sendError}<p class="notice" role="status">{sendError}</p>{/if}
			<button type="submit" disabled={sending || !draft.trim()}>{sending ? "发送中…" : "发送"}</button>
		</form>
	{:else if loading && !error}<p class="notice" role="status">正在验证房间成员权限…</p>{/if}
</dialog>

<style>
	dialog { width: min(42rem, calc(100% - 24px)); max-height: min(78dvh, 50rem); margin: auto; padding: 18px; border: 1px solid var(--tea-line, #dbe6f2); border-radius: 18px; color: var(--tea-text, #344055); background: var(--card-bg, white); }
	dialog::backdrop { background: #323b5659; backdrop-filter: blur(2px); }
	header, .history-actions, .byline { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	h2 { font-size: 1.05rem; }
	button { padding: 5px 10px; border-radius: 8px; color: var(--tea-accent, #47758c); background: var(--tea-soft, #edf5fb); }
	button:disabled { opacity: .55; }
	.history-actions { padding-block: 10px; }
	.feed { display: grid; gap: 8px; max-height: min(42dvh, 24rem); overflow-y: auto; list-style: none; padding: 0; }
	li { min-width: 0; padding: 9px 12px; border-radius: 10px; background: var(--tea-soft, #edf5fb); }
	.byline, .notice { font-size: .85rem; color: var(--tea-muted, #64738e); }
	p { white-space: pre-wrap; overflow-wrap: anywhere; margin: 4px 0; }
	form { display: grid; gap: 6px; margin-top: 12px; }
	textarea { width: 100%; padding: 8px; border: 1px solid var(--tea-line, #dbe6f2); border-radius: 8px; }
	form button { justify-self: end; }
	a { text-decoration: underline; }
</style>
