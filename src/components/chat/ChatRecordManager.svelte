<script lang="ts">
	import { onMount, tick, untrack } from "svelte";
	import type { ChatMessage } from "@/types/chat";
	import { chatDeletionLabel } from "@/utils/chat-deletion";
	import ChatName from "./ChatName.svelte";
	import ChatVoice from "./ChatVoice.svelte";

	let { apiBase, embedded = false, active = true, onclose, ondeleted, onremoved, onbusychange }: { apiBase: string; embedded?: boolean; active?: boolean; onclose: () => void; ondeleted: (ids: number[]) => void; onremoved: (ids: number[]) => void; onbusychange?: (busy: boolean) => void } = $props();
	type RecordPage = { messages: ChatMessage[]; total: number; hasMore: boolean };
	let dialog = $state<HTMLDialogElement>();
	let embeddedPanel = $state<HTMLElement>();
	let records = $state<ChatMessage[]>([]);
	let query = $state("");
	let type = $state("all");
	let recordState = $state<"active" | "deleted">("active");
	const cleaning = $derived(recordState === "deleted");
	let confirmButton = $state<HTMLButtonElement>();
	let appliedQuery = "";
	let appliedType = "all";
	let selected = $state<number[]>([]);
	let pending = $state<number[] | null>(null);
	let total = $state(0);
	let hasMore = $state(false);
	let page = $state(0);
	let cursors: (number | undefined)[] = [undefined];
	let loading = $state(true);
	let deleting = $state(false);
	let error = $state("");
	let notice = $state("");
	let anchor: number | undefined;
	let alive = $state(false);
	let loadRequest: AbortController | undefined;
	let reads = new AbortController();
	// Cache only within this settings session; prefetches and navigation share requests.
	const pages = new Map<string, { result: RecordPage; savedAt: number }>();
	const inFlight = new Map<string, Promise<RecordPage>>();
	const cacheLifetime = 30_000;
	const mutations = new AbortController();
	const allSelected = $derived(records.length > 0 && records.every((record) => selected.includes(record.id)));
	const dateFormatter = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai", hour12: false });
	const date = (timestamp: number) => dateFormatter.format(timestamp);
	$effect(() => { if (pending) void tick().then(() => { if (pending) confirmButton?.focus(); }); });
	$effect(() => { onbusychange?.(deleting || Boolean(pending)); });
	$effect(() => { if (alive && active) untrack(() => { void load(page); }); });

	async function request<T>(path: string, signal: AbortSignal, body?: object): Promise<T> {
		const [pathname, search] = path.split("?");
		const response = await fetch(`${apiBase}${pathname}/${search ? `?${search}` : ""}`, {
			method: body ? "POST" : "GET", credentials: "same-origin", signal,
			headers: body ? { "Content-Type": "application/json" } : undefined,
			body: body ? JSON.stringify(body) : undefined,
		});
		const result = await response.json();
		if (!response.ok) throw new Error(result.error || "记录管理暂时不可用，请重试");
		return result;
	}
	function invalidatePages() {
		loadRequest?.abort(); reads.abort(); reads = new AbortController();
		pages.clear(); inFlight.clear();
	}
	function pageParams(cursor?: number) {
		const params = new URLSearchParams({ q: appliedQuery, type: appliedType, state: recordState });
		if (cursor) params.set("before", String(cursor));
		return params.toString();
	}
	function readPage(key: string): Promise<RecordPage> {
		const cached = pages.get(key);
		if (cached && Date.now() - cached.savedAt < cacheLifetime) return Promise.resolve(cached.result);
		const existing = inFlight.get(key); if (existing) return existing;
		const signal = AbortSignal.any([reads.signal, AbortSignal.timeout(10_000)]);
		const work = request<RecordPage>(`/admin/messages?${key}`, signal).then((result) => {
			if (!signal.aborted) {
				pages.delete(key); pages.set(key, { result, savedAt: Date.now() });
				if (pages.size > 12) pages.delete(pages.keys().next().value!);
			}
			return result;
		}).finally(() => { if (inFlight.get(key) === work) inFlight.delete(key); });
		inFlight.set(key, work); return work;
	}
	async function load(targetPage = page) {
		loadRequest?.abort();
		const controller = new AbortController(); loadRequest = controller;
		const key = pageParams(cursors[targetPage]);
		const apply = (result: RecordPage) => {
			records = result.messages; total = result.total; hasMore = result.hasMore; page = targetPage; anchor = undefined;
		};
		const cached = pages.get(key);
		if (cached) apply(cached.result);
		loading = !cached || Date.now() - cached.savedAt >= cacheLifetime; error = "";
		try {
			const result = await readPage(key);
			if (!alive || controller.signal.aborted) return;
			apply(result);
			if (result.hasMore && result.messages.length) void readPage(pageParams(result.messages[result.messages.length - 1].id)).catch(() => {});
		} catch (cause) { if (alive && !controller.signal.aborted) error = cause instanceof Error && cause.name === "TimeoutError" ? "读取超时，请点击刷新重试。" : cause instanceof Error ? cause.message : "无法读取聊天记录"; }
		finally { if (alive && loadRequest === controller) loading = false; }
	}
	function search(fresh = true) {
		if (fresh) invalidatePages();
		appliedQuery = query.trim(); appliedType = type; cursors = [undefined]; selected = []; pending = null; notice = "";
		records = []; total = 0;
		void load(0);
	}
	function switchState(state: "active" | "deleted") { if (recordState !== state) { recordState = state; search(false); } }
	function refresh() { invalidatePages(); cursors = [undefined]; void load(0); }
	function next() {
		if (!hasMore || loading || !records.length) return;
		cursors = [...cursors.slice(0, page + 1), records[records.length - 1].id]; void load(page + 1);
	}
	function choose(ids: number[], checked: boolean) {
		const updated = checked ? [...new Set([...selected, ...ids])] : selected.filter((id) => !ids.includes(id));
		if (updated.length > 200) { notice = "一次最多选择 200 条，请先删除当前已选记录。"; return; }
		selected = updated; notice = "";
	}
	function selectRow(event: MouseEvent & { currentTarget: HTMLInputElement }, id: number) {
		let ids = [id];
		const start = records.findIndex((record) => record.id === anchor);
		const end = records.findIndex((record) => record.id === id);
		if (event.shiftKey && start >= 0 && end >= 0) ids = records.slice(Math.min(start, end), Math.max(start, end) + 1).map((record) => record.id);
		choose(ids, event.currentTarget.checked); anchor = id;
		event.currentTarget.checked = selected.includes(id);
	}
	function confirm(ids = selected) { if (ids.length && !loading && !deleting) { pending = [...ids]; error = ""; } }
	async function remove() {
		if (!pending || deleting) return;
		deleting = true; error = "";
		try {
			const ids = pending;
			const result = await request<{ deletedIds?: number[]; deletedCount?: number; removedIds?: number[]; removedCount?: number }>(cleaning ? "/admin/messages/remove-deleted" : "/admin/messages/delete", mutations.signal, { ids });
			if (!alive) return;
			if (cleaning) onremoved(result.removedIds ?? []); else ondeleted(result.deletedIds ?? []);
			selected = selected.filter((id) => !ids.includes(id)); pending = null;
			notice = cleaning ? `已移除 ${result.removedCount ?? 0} 条已删除提示` : `已删除 ${result.deletedCount ?? 0} 条聊天记录`;
			invalidatePages(); cursors = [undefined]; await load(0);
		} catch (cause) { if (alive) error = cause instanceof Error ? cause.message : "删除失败，请重试"; }
		finally { if (alive) deleting = false; }
	}
	function shortcut(event: KeyboardEvent) {
		if (!active || !(embedded ? embeddedPanel?.closest("dialog:modal") : dialog?.matches(":modal")) || event.defaultPrevented || event.isComposing) return;
		if (embedded && (!(event.target instanceof Node) || !embeddedPanel?.contains(event.target))) return;
		if (embedded && event.key === "Escape" && pending && !deleting) { event.preventDefault(); pending = null; return; }
		if (loading || deleting || pending) return;
		if (event.target instanceof Element && event.target.closest("input:not([type=checkbox]), textarea, select, [contenteditable=true]")) return;
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") { event.preventDefault(); choose(records.map((record) => record.id), true); }
		else if (event.key === "Delete" && selected.length) { event.preventDefault(); confirm(); }
	}
	onMount(() => {
		alive = true; if (!embedded) dialog?.showModal();
		const memberDeleted = () => { invalidatePages(); records = []; total = 0; selected = []; pending = null; cursors = [undefined]; page = 0; if (active && !deleting) void load(0); };
		window.addEventListener("tingyu:member-deleted", memberDeleted);
		return () => { alive = false; invalidatePages(); mutations.abort(); window.removeEventListener("tingyu:member-deleted", memberDeleted); };
	});
</script>

<svelte:document onkeydown={shortcut} />
{#snippet panel()}
	<div class="manager-shell">
		{#if !embedded}<header>
			<div><h2 id="chat-record-title">聊天记录管理</h2><p>听雨茶室 · 管理员</p></div>
			<button class="close-button" type="button" aria-label="关闭聊天记录管理" disabled={deleting} onclick={() => dialog?.close()}>×</button>
		</header>{/if}
		<div class="state-tabs" aria-label="记录状态"><button type="button" class:active={recordState === "active"} aria-pressed={recordState === "active"} disabled={deleting || Boolean(pending)} onclick={() => switchState("active")}>聊天记录</button><button type="button" class:active={cleaning} aria-pressed={cleaning} disabled={deleting || Boolean(pending)} onclick={() => switchState("deleted")}>已删除记录</button></div>
		<form class="filters" onsubmit={(event) => { event.preventDefault(); search(); }}>
			<label class="search"><span>搜索聊天记录</span><input type="search" bind:value={query} maxlength="80" placeholder="昵称或消息内容" disabled={deleting} /></label>
			<label><span>消息类型</span><select bind:value={type} disabled={deleting}><option value="all">全部消息</option><option value="text">文字与表情</option><option value="image">图片</option><option value="voice">语音</option><option value="file">文件</option><option value="poke">拍一拍</option></select></label>
			<button type="submit" class="primary" disabled={deleting}>搜索</button><button type="button" disabled={loading || deleting} onclick={refresh}>刷新</button>
		</form>
		<div class="selection-bar">
			<label><input type="checkbox" checked={allSelected} disabled={!records.length || loading || deleting || Boolean(pending)} onchange={(event) => { choose(records.map((record) => record.id), event.currentTarget.checked); event.currentTarget.checked = allSelected; }} />全选本页</label>
			<span>已选 <strong>{selected.length}</strong> 条</span>
			<button type="button" disabled={!selected.length || deleting || Boolean(pending)} onclick={() => selected = []}>清空选择</button>
			<button type="button" class="danger bulk-delete" disabled={!selected.length || loading || deleting || Boolean(pending)} onclick={() => confirm()}>{cleaning ? "移除所选提示" : "删除所选"}</button>
		</div>
		{#if pending}<div class="delete-confirm" role="alert"><div><strong>确定{cleaning ? "移除" : "删除"} {pending.length} 条{cleaning ? "已删除提示" : "聊天记录"}？</strong><p>{cleaning ? "这些占位提示将从聊天和历史中移除，刷新后也不再显示。此操作无法撤销。" : "正文和图片将无法在茶室中查看，保留已删除提示。可在“已删除记录”中继续移除提示。此操作无法撤销。"}</p></div><button bind:this={confirmButton} type="button" class="danger" disabled={deleting} onclick={remove}>{deleting ? "正在处理…" : cleaning ? "确认移除" : "确认删除"}</button><button type="button" disabled={deleting} onclick={() => pending = null}>取消</button></div>{/if}
		{#if error}<p class="feedback error" role="alert">{error}</p>{/if}
		{#if notice}<p class="feedback" role="status">{notice}</p>{/if}
		<div class="record-list" aria-busy={loading}>
			{#if loading && records.length}<p class="loading-status" role="status">正在更新聊天记录…</p>{/if}
			{#if !records.length}<p class="empty" role="status">{loading ? "正在读取聊天记录…" : error ? "暂时无法读取，请重试。" : "没有符合条件的聊天记录。"}</p>{:else}
				{#each records as message (message.id)}
					<article class:selected={selected.includes(message.id)}>
						<input type="checkbox" checked={selected.includes(message.id)} aria-label={`选择 ${message.author.nick} 的第 ${message.id} 条消息`} disabled={loading || deleting || Boolean(pending)} onclick={(event) => selectRow(event, message.id)} />
						<div class="record-content"><div class="byline"><strong><ChatName person={message.author} interactive={false} /></strong><span>#{message.id}</span><time datetime={new Date(message.createdAt).toISOString()}>{date(message.createdAt)}</time><span class="type-badge">{message.deleted ? message.retractedAt ? "已撤回" : "已删除" : message.image ? "图片" : message.voice ? "语音" : message.file ? "文件" : message.poke ? "拍一拍" : "文字"}</span></div>
							{#if message.deleted}<p class="deleted-placeholder">{chatDeletionLabel(message)}</p>{:else if message.image}<a class="image-preview" href={message.image.url} target="_blank" rel="noopener noreferrer"><img src={message.image.url} width={message.image.width} height={message.image.height} alt={`${message.author.nick}发送的图片`} loading="lazy" /><span>查看图片</span></a>{:else if message.voice}<ChatVoice url={message.voice.url} durationMs={message.voice.durationMs} waveform={message.voice.waveform} />{:else if message.file}<a href={message.file.url} download={message.file.name}>{message.file.name}</a>{:else}<p>{message.text}</p>{/if}
						</div>
						<button type="button" class="row-delete" disabled={loading || deleting || Boolean(pending)} onclick={() => confirm([message.id])}>{cleaning ? "移除提示" : "删除"}</button>
					</article>
				{/each}
			{/if}
		</div>
		<footer><span>共 {total} 条 · 第 {page + 1} 页</span><div><button type="button" disabled={page === 0 || loading || deleting || Boolean(pending)} onclick={() => void load(page - 1)}>上一页</button><button type="button" disabled={!hasMore || loading || deleting || Boolean(pending)} onclick={next}>下一页</button></div></footer>
		<p class="shortcuts">可跨页选择，最多 200 条。Shift + 点击连续多选 · Ctrl / ⌘ + A 全选本页 · Delete {cleaning ? "移除" : "删除"}所选 · Enter 确认</p>
	</div>
{/snippet}
{#if embedded}<section bind:this={embeddedPanel} class="record-manager embedded" aria-label="聊天记录管理">{@render panel()}</section>{:else}<dialog bind:this={dialog} class="record-manager" aria-labelledby="chat-record-title" onclose={onclose} oncancel={(event) => { if (deleting || pending) { event.preventDefault(); if (!deleting) pending = null; } }}>{@render panel()}</dialog>{/if}

<style>
	.record-manager { --manager-text: var(--deep-text, #263044); --manager-muted: var(--content-meta, #687386); --manager-line: color-mix(in srgb, var(--manager-text) 12%, transparent); --manager-soft: color-mix(in srgb, var(--primary) 8%, var(--card-bg)); width: min(1040px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; margin: auto; border: 1px solid var(--manager-line); border-radius: 16px; background: var(--card-bg); color: var(--manager-text); overflow: hidden; box-shadow: 0 24px 90px #0003; }
	:global(.dark) .record-manager { --manager-text: #e7ebf1; }
	.record-manager::backdrop { background: #10172699; backdrop-filter: blur(4px); }
	.manager-shell { display: flex; flex-direction: column; height: min(760px, calc(100dvh - 34px)); }
	button, input, select { font: inherit; }
	button { cursor: pointer; border-radius: 7px; padding: 8px 12px; background: var(--manager-soft); font-size: 12px; }
	button:disabled { opacity: .45; cursor: not-allowed; }
	button:focus-visible, input:focus-visible, select:focus-visible, a:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 24px 14px; }
	h2 { margin: 0; font-size: 20px; font-weight: 650; }
	header p { margin: 4px 0 0; color: var(--manager-muted); font-size: 12px; }
	.close-button { font-size: 25px; line-height: 1; background: transparent; padding: 4px 8px; }
	.state-tabs { display: flex; gap: 8px; padding: 0 24px 14px; }
	.state-tabs button { color: var(--manager-muted); background: transparent; }
	.state-tabs button.active { background: var(--manager-soft); color: var(--primary); }
	.deleted-placeholder { font-style: italic; color: var(--manager-muted); }
	.filters { display: flex; align-items: flex-end; gap: 10px; padding: 0 24px 16px; }
	.filters label { display: flex; flex-direction: column; gap: 6px; font-size: 11px; color: var(--manager-muted); }
	.search { flex: 1; min-width: 80px; }
	.filters input, select { min-width: 0; width: 100%; border: 1px solid var(--manager-line); border-radius: 7px; padding: 8px 10px; background: var(--card-bg); color: var(--manager-text); font-size: 13px; }
	.primary { background: var(--primary); color: var(--card-bg); }
	.selection-bar { display: flex; align-items: center; gap: 12px; padding: 10px 24px; border-block: 1px solid var(--manager-line); font-size: 12px; }
	.selection-bar label { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; }
	input[type=checkbox] { width: 16px; height: 16px; accent-color: var(--primary); flex-shrink: 0; cursor: pointer; }
	.bulk-delete { margin-left: auto; }
	.danger { background: #c63e4820; color: #ce3744; }
	.delete-confirm { display: flex; align-items: center; gap: 10px; padding: 14px 24px; background: #c63e4810; border-bottom: 1px solid var(--manager-line); font-size: 13px; }
	.delete-confirm > div { flex: 1; }
	.delete-confirm p { margin: 4px 0 0; font-size: 11px; color: var(--manager-muted); line-height: 1.7; }
	.feedback { margin: 0; padding: 9px 24px; color: var(--manager-muted); font-size: 12px; }
	.feedback.error { color: #ce3744; }
	.record-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
	.loading-status { position: sticky; top: 0; z-index: 1; margin: 0; padding: 8px 24px; background: var(--card-bg); color: var(--manager-muted); font-size: 12px; border-bottom: 1px solid var(--manager-line); }
	.empty { padding: 60px 16px; text-align: center; color: var(--manager-muted); font-size: 13px; }
	article { display: flex; align-items: flex-start; gap: 12px; padding: 15px 24px; border-bottom: 1px solid var(--manager-line); }
	article.selected { background: var(--manager-soft); }
	article > input { margin-top: 3px; }
	.record-content { flex: 1; min-width: 0; }
	.byline { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; font-size: 11px; color: var(--manager-muted); }
	.byline strong { font-size: 13px; font-weight: 600; color: var(--manager-text); overflow-wrap: anywhere; }
	.type-badge { padding: 1px 5px; border: 1px solid var(--manager-line); border-radius: 4px; font-size: 10px; }
	.record-content > p { margin: 7px 0 0; font-size: 13px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
	.row-delete { background: transparent; color: #ce3744; padding: 3px 0 3px 8px; }
	.image-preview { display: inline-flex; align-items: center; gap: 10px; font-size: 11px; color: var(--manager-muted); margin-top: 8px; }
	.image-preview img { width: auto; height: auto; max-width: 100px; max-height: 70px; border-radius: 6px; object-fit: contain; }
	footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 24px 7px; border-top: 1px solid var(--manager-line); font-size: 12px; color: var(--manager-muted); }
	footer > div { display: flex; gap: 8px; }
	.shortcuts { margin: 0; padding: 0 24px 14px; font-size: 10px; line-height: 1.6; color: var(--manager-muted); }
	@media (max-width: 600px) { .record-manager { width: calc(100vw - 16px); max-height: calc(100dvh - 16px); border-radius: 12px; } .manager-shell { height: calc(100dvh - 18px); } header { padding: 16px; } h2 { font-size: 18px; } .filters { padding: 0 16px 12px; gap: 8px; flex-wrap: wrap; } .search { flex-basis: calc(100% - 130px); } .selection-bar { gap: 8px; padding: 10px 12px; flex-wrap: wrap; } .selection-bar button { padding: 7px 8px; } article { padding: 13px 12px; gap: 9px; } footer { padding: 10px 12px 7px; } .shortcuts { padding: 0 12px 12px; } .delete-confirm { padding: 12px; flex-wrap: wrap; } .delete-confirm > div { flex-basis: 100%; } }
	.record-manager.embedded { width: 100%; height: 100%; min-height: 0; max-height: none; margin: 0; border: 0; border-radius: 0; box-shadow: none; }
	.embedded .manager-shell { height: 100%; min-height: 0; }
	.embedded .state-tabs { padding-top: 18px; }
</style>
