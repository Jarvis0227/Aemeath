<script lang="ts">
	import { onMount, untrack } from "svelte";
	import type { ChatMember, ChatMemberPage, ChatSeat, ChatUser } from "@/types/chat";
	import ChatAvatar from "./ChatAvatar.svelte";
	import ChatName from "./ChatName.svelte";
	import { matchesMentionQuery } from "@/utils/chat-mentions";

	let { apiBase, selfId, livePeople = null, liveMatrixMembers = [], roster, initialSection = "all", initialQuery = "", onmention, onclose }: {
		apiBase: string;
		selfId?: string;
		livePeople?: ChatUser[] | null;
		liveMatrixMembers?: ChatUser[];
		roster?: ChatSeat[];
		initialSection?: "all" | "presence";
		initialQuery?: string;
		onmention?: (person: ChatUser) => void;
		onclose: () => void;
	} = $props();
	let dialog: HTMLDialogElement;
	let members = $state<ChatMember[]>([]);
	let query = $state(untrack(() => initialQuery));
	let scope = $state<"all" | "online">("all");
	let section = $state(untrack(() => initialSection));
	let appliedQuery = $state(untrack(() => initialQuery));
	let total = $state(0);
	let allCount = $state(0);
	let onlineCount = $state(0);
	let page = $state(0);
	let hasMore = $state(false);
	let loading = $state(true);
	let error = $state("");
	let alive = false;
	let request: AbortController | undefined;
	const liveIds = $derived(livePeople ? new Set(livePeople.map((person) => person.id)) : null);
	const presenceKey = $derived((livePeople ? livePeople.map((person) => person.id).sort().join(",") : "") + "|" + liveMatrixMembers.map(person => `${person.id}:${person.presence}:${person.matrixRoomRole}`).sort().join(","));
	let previousPresence: string | null | undefined;
	$effect(() => {
		const current = presenceKey;
		const initialized = previousPresence !== undefined;
		previousPresence = current;
		if (!initialized) return;
		const timer = setTimeout(() => { if (alive && section === "all") void load(); }, 250);
		return () => clearTimeout(timer);
	});
	const rosterPageSize = 20;
	const memberPageSize = 50;
	const rosterMembers = $derived((roster ?? []).filter((person) => {
		if (scope === "online" && (!person.online || person.isBridge)) return false;
		return matchesMentionQuery(person, appliedQuery);
	}));
	const directoryTotal = $derived(section === "presence" ? rosterMembers.length : total);
	const directoryPageSize = $derived(section === "presence" ? rosterPageSize : memberPageSize);
	const directoryPageCount = $derived(Math.ceil(directoryTotal / directoryPageSize));
	const directoryAllCount = $derived(section === "presence" ? (roster?.length ?? 0) : allCount);
	const directoryOnlineCount = $derived(section === "presence" ? (roster?.filter(person => person.online && !person.isBridge).length ?? 0) : (livePeople?.length ?? onlineCount));
	const morePages = $derived(section === "presence" ? page + 1 < directoryPageCount : hasMore);
	$effect(() => {
		if (section === "presence") page = Math.min(page, Math.max(0, directoryPageCount - 1));
	});
	const displayMembers = $derived.by(() => {
		if (section === "presence") {
			return rosterMembers.slice(page * rosterPageSize, (page + 1) * rosterPageSize);
		}
		return members.map((person) => {
			const current = { ...person, ...livePeople?.find(live => live.id === person.id), ...liveMatrixMembers.find(member => member.id === person.id) };
			return { ...current,
				matrixRoomRole: person.matrixRoomRole,
				online: current.source ? current.presence === "online" && !current.isBridge : liveIds ? liveIds.has(person.id) : person.online,
			};
		});
	});
	const originLabel = (person: ChatUser) => person.source && person.source.siteName !== "听雨茶室" ? "外站" : "本站";
	function memberLabel(person: ChatUser) {
		if (person.matrixRoomRole === "owner") return "所有者";
		if (person.matrixRoomRole === "admin") return "管理员";
		return originLabel(person);
	}

	async function load(targetPage = 0) {
		request?.abort();
		if (section === "presence") { request = undefined; page = targetPage; loading = false; error = ""; return; }
		const controller = new AbortController(); request = controller;
		loading = true; error = "";
		try {
			const params = new URLSearchParams({ directory: "1", scope, q: appliedQuery, offset: String(targetPage * memberPageSize) });
			const response = await fetch(`${apiBase}/members/?${params}`, { credentials: "same-origin", signal: controller.signal });
			const result: ChatMemberPage & { error?: string } = await response.json();
			if (!response.ok) throw new Error(result.error || "暂时无法读取茶友名单，请重试");
			if (!alive || controller.signal.aborted) return;
			members = result.members; total = result.total; allCount = result.allCount;
			onlineCount = result.onlineCount; hasMore = result.hasMore; page = targetPage;
		} catch (cause) {
			if (alive && !controller.signal.aborted) error = cause instanceof Error ? cause.message : "暂时无法读取茶友名单，请重试";
		} finally { if (alive && request === controller) loading = false; }
	}
	function search() { appliedQuery = query.trim(); void load(); }
	function switchScope(value: "all" | "online") { scope = value; search(); }
	function switchSection(value: "all" | "presence") { section = value; scope = "all"; search(); }
	onMount(() => {
		alive = true; dialog.showModal(); void load();
		const refresh = () => void load();
		window.addEventListener("tingyu:member-deleted", refresh);
		return () => { alive = false; request?.abort(); window.removeEventListener("tingyu:member-deleted", refresh); };
	});
</script>

<dialog bind:this={dialog} class="member-directory" aria-labelledby="chat-member-title" onclose={onclose}>
	<div class="directory-shell">
		<header>
			<div><h2 id="chat-member-title">{section === "presence" ? "在线列表" : "茶友名册"}</h2>{#if onmention}<p>点击成员旁的 @，即可在输入框中提及。</p>{/if}</div>
			<button type="button" class="close-button" aria-label="关闭茶友名册" onclick={() => dialog.close()}>×</button>
		</header>
		{#if roster}
			<div class="scope-buttons" aria-label="名单类型">
				<button type="button" class:active={section === "presence"} aria-pressed={section === "presence"} onclick={() => switchSection("presence")}>在线列表</button>
				<button type="button" class:active={section === "all"} aria-pressed={section === "all"} onclick={() => switchSection("all")}>茶友名册</button>
			</div>
		{/if}
		<div class="scope-buttons" aria-label="在线状态筛选">
			<button type="button" class:active={scope === "all"} aria-pressed={scope === "all"} onclick={() => switchScope("all")}>全部茶友 <span>{directoryAllCount}</span></button>
			<button type="button" class:active={scope === "online"} aria-pressed={scope === "online"} onclick={() => switchScope("online")}>当前在线 <span>{directoryOnlineCount}</span></button>
		</div>
		<form class="search-bar" onsubmit={(event) => { event.preventDefault(); search(); }}>
			<label class="search"><span class="sr-only">搜索茶友</span><input type="search" bind:value={query} maxlength={255} placeholder="输入昵称或 Matrix ID…" /></label>
			<button type="submit" class="search-button">搜索</button>{#if section === "all"}<button type="button" disabled={loading} onclick={() => void load()}>刷新</button>{/if}
		</form>
		{#if error}<p class="feedback" role="alert">{error}<button type="button" onclick={() => void load(page)}>重试</button></p>{/if}
		<div class="directory-list" aria-busy={loading} aria-live="polite">
			{#if loading}<p class="empty">正在翻开茶友名册…</p>{:else if error}<p class="empty">暂时无法读取茶友名单。</p>{:else if !displayMembers.length}<p class="empty">{appliedQuery ? "没有找到这位茶友，换个昵称试试。" : scope === "online" ? "此刻还没有茶友落座。" : "茶已备好，等第一位茶友开口。"}</p>{:else}
				<ul>{#each displayMembers as person (person.id)}
					<li>
						<div class="member-avatar">
							<ChatAvatar {person} small round linked plain />
							{#if person.online && !person.isBridge}<span class="member-online" role="img" aria-label="在线"></span>{/if}
						</div>
						<div class="member-info">
							<strong class="member-name"><ChatName {person} plain /></strong>
							{#if person.matrixUserId}<span class="member-matrix-id" title={person.matrixUserId}>{person.matrixUserId}</span>{/if}
						</div>
						<span class="member-label" class:room-role={Boolean(person.matrixRoomRole)} title={originLabel(person)}>{memberLabel(person)}</span>
						{#if onmention && person.id !== selfId}<button type="button" class="mention-member" aria-label={`在输入框中提及 ${person.nick}`} title={`提及 ${person.nick}`} onclick={() => { dialog.close(); onmention?.(person); }}>@</button>{/if}
					</li>
				{/each}</ul>
			{/if}
		</div>
		<footer>
			<div class="pagination-summary" aria-live="polite">
				<span>共 {directoryTotal} 人</span>
				<span>每页 {directoryPageSize} 人</span>
				<span>{directoryPageCount ? `第 ${page + 1} / ${directoryPageCount} 页` : "共 0 页"}</span>
			</div>
			<div class="pagination-actions">
				<button type="button" disabled={page === 0 || loading} onclick={() => void load(page - 1)}>上一页</button>
				<button type="button" disabled={!morePages || loading} onclick={() => void load(page + 1)}>下一页</button>
			</div>
		</footer>
	</div>
</dialog>

<style>
	.member-directory { --directory-ink: #465570; --directory-muted: #7a7d91; --directory-line: #ead7d980; --directory-soft: #f6e9ee80; width: min(720px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; margin: auto; border: 2px solid #ffffffe6; border-radius: 22px; background: linear-gradient(150deg, #fffafcf5, #f9fbfff5); color: var(--directory-ink); box-shadow: 0 20px 80px #283b5a38; backdrop-filter: blur(20px); }
	.member-directory::backdrop { background: #27334e66; backdrop-filter: blur(5px); }
	.directory-shell { display: flex; flex-direction: column; height: min(700px, calc(100dvh - 36px)); }
	button, input { font: inherit; }
	button { cursor: pointer; min-height: 36px; padding: 7px 13px; border-radius: 999px; background: var(--directory-soft); color: var(--directory-ink); font-size: 12px; }
	button:disabled { opacity: .4; cursor: not-allowed; }
	button:focus-visible, input:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 24px 24px 18px; }
	h2 { margin: 0; font-size: 21px; font-weight: 650; letter-spacing: .08em; }
	header p { margin: 6px 0 0; color: var(--directory-muted); font-size: 12px; line-height: 1.6; }
	.close-button { flex-shrink: 0; font-size: 26px; line-height: 1; width: 36px; padding: 0; background: transparent; }
	.scope-buttons { display: flex; gap: 8px; padding: 0 24px 16px; }
	.scope-buttons button { background: transparent; color: var(--directory-muted); }
	.scope-buttons button.active { color: var(--directory-ink); background: var(--directory-soft); }
	.scope-buttons span { margin-left: 5px; font-size: 11px; opacity: .75; font-variant-numeric: tabular-nums; }
	.search-bar { display: flex; align-items: center; gap: 8px; padding: 0 24px 16px; }
	.search { flex: 1; min-width: 0; }
	.search input { display: block; width: 100%; min-width: 0; padding: 9px 14px; border: 1px solid var(--directory-line); border-radius: 999px; background: var(--card-bg, #fff); color: var(--directory-ink); font-size: 13px; }
	.search-button { background: #dcecff; color: #456f9f; }
	.directory-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; border-block: 1px solid var(--directory-line); }
	ul { list-style: none; padding: 0; margin: 0; }
	li { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 24px; border-bottom: 1px solid var(--directory-line); }
	li:last-child { border-bottom: 0; }
	.member-avatar { position: relative; display: flex; flex: none; }
	.member-online { position: absolute; inset: auto 0 0 auto; width: 9px; height: 9px; border: 2px solid var(--card-bg, #fff); border-radius: 50%; background: #43a784; pointer-events: none; }
	.member-info { display: grid; flex: 1; min-width: 0; gap: 2px; }
	.member-name { min-width: 0; font-size: 14px; font-weight: 600; line-height: 1.35; }
	.member-matrix-id { overflow: hidden; color: var(--directory-muted); font-size: 12px; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; user-select: text; }
	.member-label { flex: none; color: var(--directory-muted); font-size: 12px; white-space: nowrap; }
	.member-label.room-role { color: var(--directory-ink); }
	.mention-member { flex-shrink: 0; width: 36px; height: 36px; display: grid; place-items: center; padding: 0; border: 1px solid var(--directory-line); background: var(--directory-soft); color: #b87591; font-size: 16px; font-weight: 700; }
	.empty { padding: 64px 20px; margin: 0; text-align: center; color: var(--directory-muted); font-size: 13px; line-height: 1.8; }
	.feedback { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 24px; margin: 0; color: #bc536d; font-size: 12px; }
	footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 14px 24px 8px; font-size: 12px; color: var(--directory-muted); }
	.pagination-summary { display: flex; flex-wrap: wrap; gap: 2px 8px; min-width: 0; font-variant-numeric: tabular-nums; }
	.pagination-summary span { white-space: nowrap; }
	.pagination-actions { display: flex; flex: none; gap: 8px; }
	.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
	:global(.dark) .member-directory { --directory-ink: #dedcec; --directory-muted: #aba4bb; --directory-line: #d9b9d030; --directory-soft: #d0a8c019; background: linear-gradient(150deg, #2c2d41f5, #293348f5); border-color: #c6d5ef35; }
	:global(.dark) .search-button { background: #3b547a; color: #d2e5ff; }
	@media (max-width: 520px) { .member-directory { width: calc(100vw - 16px); max-height: calc(100dvh - 16px); border-radius: 18px; } .directory-shell { height: min(700px, calc(100dvh - 20px)); } header { padding: 18px 16px 14px; } h2 { font-size: 19px; } .scope-buttons { padding: 0 16px 12px; } .search-bar { padding: 0 16px 14px; } li { gap: 8px; padding-inline: 16px; } .member-name { font-size: 13px; } footer { padding: 12px 16px 8px; } footer button { padding-inline: 11px; } .feedback { padding-inline: 16px; } button { min-height: 44px; } }
</style>
