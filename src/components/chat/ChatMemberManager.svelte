<script lang="ts">
	import { onMount } from "svelte";
	import type { ChatManagedMember, ChatMemberPage, ChatMemberChange, ChatProfile, ChatUser, ChatUserDeletion } from "@/types/chat";
	import ChatSelect from "./ChatSelect.svelte";
	import { CHAT_BIO_LIMIT, chatBioLength, openChatProfile } from "@/utils/chat-profile";
	import ChatAvatar from "./ChatAvatar.svelte";
	import ChatBadges from "./ChatBadges.svelte";
	import ChatName from "./ChatName.svelte";
	import ChatConfirmDialog from "./ChatConfirmDialog.svelte";
	let { apiBase, embedded = false, onclose, onupdated, ondeleted, onbusychange }: { apiBase: string; embedded?: boolean; onclose: () => void; onupdated: (person: ChatUser) => void; ondeleted: (result: ChatUserDeletion) => void; onbusychange?: (busy: boolean) => void } = $props();
	let dialog = $state<HTMLDialogElement>();
	let members = $state<ChatManagedMember[]>([]);
	let selected = $state<ChatManagedMember | null>(null);
	let primary = $state("");
	let fixedNickname = $state("");
	let originalNick = $state("");
	let email = $state("");
	let website = $state("");
	let bio = $state("");
	const bioLength = $derived(chatBioLength(bio));
	const bioTooLong = $derived(bioLength > CHAT_BIO_LIMIT && bio.trim() !== selected?.bio);
	let bindingFilter = $state("all");
	let loadingDetail = $state(false);
	let detailRequest: AbortController | undefined;
	const bindingLabels = { unbound: "未确认", pending: "待确认", approved: "已确认", rejected: "已拒绝" };
	const bindingOptions = [{ value: "all", label: "全部绑定状态" }, ...Object.entries(bindingLabels).map(([value, label]) => ({ value, label }))];
	const actionLabels: Record<string, string> = { save: "修改资料", approve: "确认绑定", reject: "拒绝绑定", revoke: "撤销绑定", "waline-email": "Waline 邮箱同步" };
	const fieldLabels: Record<string, string> = { email: "邮箱", nick: "昵称", fixedNickname: "固定昵称", website: "展示网站", requestedWebsite: "申请网站", bindingStatus: "审核状态", bindingApproved: "有效绑定", bio: "简介", primaryLabel: "主标签", extraLabels: "附加标签" };
	const date = (timestamp: number) => new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short", hour12: false, timeZone: "Asia/Shanghai" }).format(timestamp);
	const displayValue = (value: string | boolean | string[] | undefined) => typeof value === "boolean" ? value ? "已确认" : "未确认" : Array.isArray(value) ? value.join("、") || "（空）" : bindingLabels[value as keyof typeof bindingLabels] || value || "（空）";
	const changedFields = (change: ChatMemberChange) => Object.keys(change.after).filter((key) => JSON.stringify(change.before[key]) !== JSON.stringify(change.after[key]));
	let extras = $state<string[]>([]);
	let query = $state("");
	let appliedQuery = "";
	let page = $state(0);
	let total = $state(0);
	let hasMore = $state(false);
	let loading = $state(true);
	let saving = $state(false);
	let matrixMemberOnly = $state(false);
	let error = $state("");
	let notice = $state("");
	let pendingUser = $state<ChatManagedMember | null>(null);
	let deleteError = $state("");
	let alive = false;
	let readRequest: AbortController | undefined;
	const mutation = new AbortController();
	$effect(() => { onbusychange?.(saving || loadingDetail || Boolean(pendingUser)); });
	async function request<T>(path: string, signal: AbortSignal, body?: object): Promise<T> {
		const [pathname, search] = path.split("?");
		const response = await fetch(`${apiBase}${pathname}/${search ? `?${search}` : ""}`, { method: body ? "POST" : "GET", credentials: "same-origin", signal, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
		const result = await response.json();
		if (!response.ok) throw new Error(result.error || "暂时无法读取茶友管理");
		return result;
	}
	async function load(targetPage = 0) {
		readRequest?.abort();
		const controller = new AbortController(); readRequest = controller;
		loading = true; error = "";
		try {
			const result = await request<ChatMemberPage & { members: ChatManagedMember[] }>(`/admin/members?${new URLSearchParams({ q: appliedQuery, binding: bindingFilter, offset: String(targetPage * 50) })}`, controller.signal);
			if (!alive || controller.signal.aborted) return;
			members = result.members; page = targetPage; total = result.total; hasMore = result.hasMore;
		} catch (cause) { if (alive && !controller.signal.aborted) error = (cause as Error).message; }
		finally { if (alive && readRequest === controller) loading = false; }
	}
	function fill(person: ChatManagedMember) {
		selected = person; originalNick = person.originalNick; email = person.email; bio = person.bio;
		website = person.bindingStatus === "pending" || person.bindingStatus === "rejected" ? person.requestedWebsite : person.website || "";
		fixedNickname = person.fixedNickname || ""; primary = person.primaryLabelOverride; extras = [...person.extraLabels ?? []];
	}
	async function choose(person: ChatManagedMember) {
		detailRequest?.abort();
		const controller = new AbortController(); detailRequest = controller;
		fill(person); error = ""; notice = ""; loadingDetail = true;
		try {
			const result = await request<{ member: ChatManagedMember }>(`/admin/members/detail?id=${encodeURIComponent(person.id)}`, controller.signal);
			if (alive && !controller.signal.aborted && selected?.id === person.id) fill(result.member);
		} catch (cause) { if (alive && !controller.signal.aborted) error = (cause as Error).message; }
		finally { if (detailRequest === controller) loadingDetail = false; }
	}
	async function save(action: "save" | "approve" | "reject" | "revoke" = "save") {
		if (!selected || saving || loadingDetail) return;
		if (bioTooLong) { error = `简介最多 ${CHAT_BIO_LIMIT} 个字`; return; }
		const id = selected.id;
		saving = true; error = ""; notice = "";
		try {
			const result = await request<{ profile: ChatProfile; member: ChatManagedMember }>("/admin/members/update", mutation.signal, { id, revision: selected.revision, action, nick: originalNick.trim(), email: email.trim(), website: website.trim(), bio: bio.trim(), fixedNickname: fixedNickname.trim(), primaryLabel: primary.trim(), extraLabels: extras.map((label) => label.trim()).filter(Boolean) });
			if (!alive) return;
			onupdated(result.profile); notice = action === "save" ? "资料已保存，原用户与聊天记录保留" : action === "approve" ? "已确认邮箱与网站绑定" : action === "reject" ? "已拒绝本次绑定申请" : "已撤销绑定，资料与聊天记录保留";
			fill(result.member);
			await load(page);
		} catch (cause) { if (alive) error = (cause as Error).message; }
		finally { if (alive) saving = false; }
	}
	function confirmDelete(person: ChatManagedMember) { if (!saving && person.kind !== "admin") { pendingUser = person; deleteError = ""; } }
	async function inviteToMatrix() {
		if (!selected || saving || loadingDetail) return;
		saving = true; error = ""; notice = "";
		try {
			const result = await request<{ userId: string }>("/admin/members/matrix-invite", mutation.signal, { id: selected.id });
			if (alive) notice = `已加入 Matrix 大厅（${result.userId}）`;
		} catch (cause) { if (alive) error = (cause as Error).message; }
		finally { if (alive) saving = false; }
	}
	async function deleteUser() {
		if (!pendingUser || saving) return;
		const target = pendingUser;
		saving = true; deleteError = ""; notice = "";
		try {
			const result = await request<ChatUserDeletion>("/admin/members/delete", mutation.signal, { id: target.id });
			if (!alive) return;
			ondeleted(result); pendingUser = null;
			if (selected?.id === target.id) selected = null;
			notice = `已删除 ${target.nick} 及 ${result.deletedMessageCount} 条相关聊天记录`;
			await load();
		} catch (cause) { if (alive) deleteError = (cause as Error).message; }
		finally { if (alive) saving = false; }
	}
	onMount(() => {
		alive = true; if (!embedded) dialog?.showModal(); void load();
		void request<{ memberOnly?: boolean }>("/federation", mutation.signal).then(result => { if (alive) matrixMemberOnly = result.memberOnly === true; }).catch(() => {});
		const refresh = (event: Event) => {
			if (saving) return;
			const result = (event as CustomEvent<ChatUserDeletion>).detail;
			if (selected?.id === result.id) selected = null;
			if (pendingUser?.id === result.id) pendingUser = null;
			void load();
		};
		window.addEventListener("tingyu:member-deleted", refresh);
		return () => { alive = false; readRequest?.abort(); detailRequest?.abort(); mutation.abort(); window.removeEventListener("tingyu:member-deleted", refresh); };
	});
</script>

{#snippet panel()}
	<div class="manager-shell">
		{#if !embedded}<header><div><h2 id="chat-member-manager-title">茶友管理</h2><p>站长后台 · 身份标签与用户管理</p></div><button class="close-button" type="button" aria-label="关闭茶友管理" disabled={saving} onclick={() => dialog?.close()}>×</button></header>{/if}
		<form class="search-bar" onsubmit={(event) => { event.preventDefault(); appliedQuery = query.trim(); void load(); }}><label><span class="sr-only">查找茶友</span><input type="search" bind:value={query} maxlength="254" placeholder="搜索昵称、邮箱或网站…" disabled={saving} /></label><button type="submit" disabled={saving}>搜索</button><button type="button" disabled={loading || saving} onclick={() => { if (selected) void choose(selected); void load(page); }}>刷新</button><div class="binding-filter"><ChatSelect bind:value={bindingFilter} options={bindingOptions} label="绑定状态筛选" disabled={saving} onValueChange={() => void load()} /></div></form>
		{#if error}<p class="feedback error" role="alert">{error}</p>{/if}{#if notice}<p class="feedback" role="status">{notice}</p>{/if}
		<div class="manager-content" class:editing={Boolean(selected)}>
			<div class="list-column"><div class="member-list" aria-busy={loading}>
				{#if loading}<p class="empty">正在读取茶友…</p>{:else if !members.length}<p class="empty">{error ? "暂时无法读取，请重试。" : "没有找到这位茶友。"}</p>{:else}<ul>{#each members as person (person.id)}<li class:selected={selected?.id === person.id}><ChatAvatar {person} small round linked /><div class="member-info"><strong><ChatName {person} /></strong><ChatBadges {person} compact /><span class="private-email">{person.email}</span><span class="binding-state">{bindingLabels[person.bindingStatus]}</span><span class="presence">{person.online ? "● 在线" : "暂未在线"}</span></div><div class="row-actions"><button type="button" class="row-delete" aria-label={`删除用户 ${person.nick} 及其全部聊天记录`} title={person.kind === "admin" ? "站长账号不可删除" : "删除用户及全部记录"} disabled={saving || person.kind === "admin"} onclick={() => confirmDelete(person)}>删除</button><button type="button" class="choose-button" aria-label={`管理 ${person.nick} 的资料`} disabled={saving} onclick={() => choose(person)}>管理资料</button></div></li>{/each}</ul>{/if}
			</div><footer><span>共 {total} 位 · 第 {page + 1} 页</span><div><button type="button" disabled={!page || loading || saving} onclick={() => void load(page - 1)}>上一页</button><button type="button" disabled={!hasMore || loading || saving} onclick={() => void load(page + 1)}>下一页</button></div></footer></div>
			<div class="editor-column">{#if selected}<form class="label-editor" onsubmit={(event) => { event.preventDefault(); void save(); }}>
				<div class="editor-heading"><h3>{selected.nick}</h3><button type="button" disabled={saving} onclick={() => selected = null}>返回名单</button></div><button type="button" class="profile-link" aria-haspopup="dialog" onclick={() => openChatProfile(selected!.id)}>查看茶友资料</button>
				<div class="member-summary"><span>{bindingLabels[selected.bindingStatus]}</span><span>{selected.walineLinked ? "Waline 账号" : "游客资料"}</span><span>{selected.lastMessageAt ? `最近发言 ${date(selected.lastMessageAt)}` : "尚未发言"}</span></div>
				{#if matrixMemberOnly && selected.walineLinked && selected.kind !== "guest" && !selected.source}<div class="binding-actions"><button type="button" disabled={saving || loadingDetail} onclick={() => void inviteToMatrix()}>邀请加入 Matrix 大厅</button></div>{/if}
				{#if loadingDetail}<p class="hint">正在读取完整资料与修改记录…</p>{/if}
				{#if selected.source}<p class="hint">这是来自 {selected.source.siteName} 的 Matrix 身份，资料由来源站管理。可在本站禁言或从名单删除。</p>{/if}
				<fieldset disabled={Boolean(selected.source)}>
				<label>茶室昵称<input bind:value={originalNick} maxlength="6" required disabled={saving || loadingDetail} /></label>
				<label>邮箱<input type="email" bind:value={email} maxlength="254" required disabled={saving || loadingDetail || selected.walineLinked} /></label><p class="hint">{selected.walineLinked ? "Waline 登录邮箱只读，请在 Waline 修改后重新登录同步。" : "修改后保留原用户与全部聊天记录，后续用新邮箱进入；旧绑定转为待确认。邮箱已被使用时会提示冲突，不会合并。"}</p>
				<label>网站 / 申请绑定的网站<input bind:value={website} maxlength="1000" inputmode="url" placeholder="https://你的博客地址（可留空）" disabled={saving || loadingDetail} /></label>
				{#if selected.bindingApproved}<p class="hint">当前已确认：{selected.website || "仅邮箱身份，未填写网站"}。更换申请通过前保留原绑定。</p>{/if}
				<div class="binding-actions"><button type="button" disabled={saving || loadingDetail} onclick={() => void save("approve")}>保存并确认绑定</button><button type="button" disabled={saving || loadingDetail || selected.bindingStatus !== "pending"} onclick={() => void save("reject")}>拒绝申请</button><button type="button" disabled={saving || loadingDetail || !selected.bindingApproved} onclick={() => void save("revoke")}>撤销绑定</button></div><p class="hint">所有网站都需要站长确认；推荐友链、普通友链按现有友链名单匹配。没有网站也可以确认邮箱身份。</p>
				<label>简介（{bioLength}/{CHAT_BIO_LIMIT}）<textarea bind:value={bio} aria-invalid={bioTooLong} rows="3" disabled={saving || loadingDetail}></textarea></label>
				<label>管理员固定昵称<input bind:value={fixedNickname} maxlength="80" placeholder="留空允许茶友自行设置" disabled={saving} /></label><p class="hint">最多 40 个字符，可超过普通昵称的 6 字限制。保存在原用户资料中，改邮箱、换设备或重新登录也不会覆盖；清空后恢复茶友原昵称。</p>
				<label>主标签<input bind:value={primary} maxlength="12" placeholder={`自动：${selected.automaticLabel}`} disabled={saving} /></label><p class="hint">留空恢复自动身份。已确认的网站匹配友链名单时显示“推荐友链”或“普通友链”。</p>
				<div class="extra-heading"><span>附加标签</span><button type="button" disabled={extras.length >= 3 || saving} onclick={() => extras = [...extras, ""]}>＋ 添加</button></div>
				{#each extras as _, index}<div class="extra-input"><input bind:value={extras[index]} aria-label={`第 ${index + 1} 个附加标签`} maxlength="12" placeholder={index === 0 ? "例如：摄影爱好者" : "其他称呼"} disabled={saving} /><button type="button" aria-label={`移除第 ${index + 1} 个附加标签`} disabled={saving} onclick={() => extras = extras.filter((_, current) => current !== index)}>×</button></div>{/each}<p class="hint">每个标签最多 12 个字，可附加 3 个。标签只用于展示，不改变管理权限。</p>
				<div class="preview"><span>展示预览</span><strong>{fixedNickname.trim() || originalNick}</strong><ChatBadges person={{ ...selected, primaryLabel: primary.trim() || selected.automaticLabel, extraLabels: extras.map((label) => label.trim()).filter(Boolean) }} /></div><button type="submit" class="save-button" disabled={saving || loadingDetail}>{saving ? "保存中…" : "保存资料与标签"}</button>
				<details class="change-history"><summary>最近修改记录（{selected.changes?.length || 0}）</summary>{#each selected.changes || [] as change (change.id)}<article><strong>{actionLabels[change.action] || change.action}</strong><time>{date(change.createdAt)}</time>{#each changedFields(change) as key}<p><span>{fieldLabels[key] || key}</span><del>{displayValue(change.before[key])}</del><ins>{displayValue(change.after[key])}</ins></p>{/each}{#if !changedFields(change).length}<p>已保存，资料内容未变化。</p>{/if}</article>{:else}<p>尚无后台修改记录。</p>{/each}</details>
				{#if selected.kind !== "admin"}<div class="danger-zone"><button type="button" class="row-delete" disabled={saving} onclick={() => confirmDelete(selected!)}>删除用户及全部记录</button><p>同时清除资料、头像、会话、图片和全部聊天记录。</p></div>{/if}
				</fieldset>
			</form>{:else}<p class="empty editor-empty">选择一位茶友，<br />为这场相逢加个特别的称呼。</p>{/if}</div>
		</div>
	</div>
{/snippet}
{#if embedded}<section class="member-manager embedded" aria-label="茶友管理">{@render panel()}</section>{:else}<dialog bind:this={dialog} class="member-manager" aria-labelledby="chat-member-manager-title" onclose={onclose} oncancel={(event) => { if (saving) event.preventDefault(); }}>{@render panel()}</dialog>{/if}
{#if pendingUser}<ChatConfirmDialog title={`删除“${pendingUser.nick}”？`} description="将彻底删除这位茶友的资料、头像、会话、图片和全部聊天记录，包括已删除消息的占位，并立即退出其在线连接。此操作无法撤销。" confirmLabel="删除用户及记录" busy={saving} error={deleteError} onconfirm={() => void deleteUser()} oncancel={() => pendingUser = null} />{/if}

<style>
	fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
	.member-manager { --manager-ink: #465570; --manager-muted: #7a7d91; --manager-line: #ead7d980; --manager-soft: #f6e9ee80; width: min(920px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; margin: auto; border: 2px solid #ffffffe6; border-radius: 22px; background: var(--card-bg); color: var(--manager-ink); box-shadow: 0 20px 80px #283b5a38; }
	.member-manager::backdrop { background: #27334e66; backdrop-filter: blur(5px); }.manager-shell { display: flex; flex-direction: column; height: min(730px, calc(100dvh - 36px)); }
	button, input { font: inherit; }button { cursor: pointer; min-height: 34px; padding: 7px 12px; border-radius: 999px; font-size: 12px; background: var(--manager-soft); color: var(--manager-ink); }button:disabled { opacity: .45; cursor: not-allowed; }button:focus-visible, input:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 22px 24px 16px; }h2 { font-size: 20px; font-weight: 650; margin: 0; }header p { margin: 5px 0 0; color: var(--manager-muted); font-size: 12px; }.close-button { background: transparent; font-size: 26px; line-height: 1; padding: 0; width: 36px; }
	.search-bar { display: flex; align-items: center; gap: 8px; padding: 0 24px 16px; }.search-bar label { flex: 1; min-width: 0; }.search-bar input, .label-editor input { width: 100%; min-width: 0; padding: 9px 12px; border: 1px solid var(--manager-line); border-radius: 10px; font-size: 13px; background: var(--card-bg); color: var(--manager-ink); }.search-bar input { border-radius: 999px; }
	.manager-content { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(280px, .9fr) minmax(0, 1.1fr); border-top: 1px solid var(--manager-line); }.list-column { min-width: 0; min-height: 0; display: flex; flex-direction: column; }.member-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }ul { list-style: none; margin: 0; padding: 0; }li { display: flex; align-items: center; gap: 10px; padding: 14px 20px; border-bottom: 1px solid var(--manager-line); }li.selected { background: var(--manager-soft); }.member-info { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }.member-info strong { max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; font-weight: 600; }.presence { color: var(--manager-muted); font-size: 10px; }.choose-button { flex-shrink: 0; background: transparent; padding-inline: 4px; color: #7590b9; font-size: 11px; }
	footer { display: flex; align-items: center; justify-content: space-between; gap: 6px; border-top: 1px solid var(--manager-line); padding: 12px 16px; color: var(--manager-muted); font-size: 11px; }footer > div { display: flex; gap: 5px; }footer button { padding: 7px 10px; }
	.editor-column { border-left: 1px solid var(--manager-line); background: var(--manager-soft); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }.label-editor { padding: 20px; }.editor-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; }h3 { font-size: 15px; font-weight: 600; margin: 0; overflow-wrap: anywhere; }.editor-heading button { display: none; }.profile-link { display: inline-flex; font-size: 11px; color: #7590b9; margin-bottom: 22px; }.label-editor label { display: block; font-size: 12px; }.label-editor label input { margin-top: 8px; }.hint { color: var(--manager-muted); font-size: 11px; line-height: 1.8; margin: 8px 0 20px; }.extra-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; font-size: 12px; }.extra-heading button { padding-inline: 8px; background: transparent; color: #7590b9; }.extra-input { display: flex; gap: 8px; margin-bottom: 8px; }.extra-input button { padding: 4px 8px; background: transparent; }.preview { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px; margin-bottom: 18px; border: 1px solid var(--manager-line); border-radius: 12px; }.preview > span { color: var(--manager-muted); font-size: 11px; }.save-button { width: 100%; background: #dcecff; color: #456e9d; }
	.feedback { margin: 0; padding: 8px 24px; font-size: 12px; color: #459c7c; }.feedback.error { color: #bc536d; }.empty { text-align: center; margin: 0; padding: 64px 16px; color: var(--manager-muted); font-size: 12px; line-height: 1.8; }.editor-empty { padding-top: 120px; }
	.row-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
	.row-delete { padding: 4px 8px; background: transparent; color: #bc536d; font-size: 11px; }
	.danger-zone { margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--manager-line); }
	.danger-zone > button { padding-inline: 0; }.danger-zone p { margin: 6px 0 0; color: var(--manager-muted); font-size: 11px; line-height: 1.7; }
	button.profile-link { padding: 0; background: transparent; border-radius: 3px; }
	.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
	:global(.dark) .member-manager { --manager-ink: #dedcec; --manager-muted: #aaa8ba; --manager-line: #d9b9d030; --manager-soft: #d0a8c013; border-color: #c6d5ef35; }:global(.dark) .save-button { background: #3b547a; color: #d2e5ff; }
	@media (max-width: 640px) { .member-manager { width: calc(100vw - 16px); max-height: calc(100dvh - 16px); border-radius: 18px; }.manager-shell { height: min(730px, calc(100dvh - 20px)); }header { padding: 18px 16px 14px; }.search-bar { padding: 0 16px 14px; }.manager-content { grid-template-columns: minmax(0, 1fr); }.editor-column { display: none; border-left: 0; }.manager-content.editing .editor-column { display: block; }.manager-content.editing .list-column { display: none; }.editor-heading button { display: block; }button { min-height: 44px; }.feedback { padding-inline: 16px; } }
	.member-manager.embedded { width: 100%; height: 100%; min-height: 0; max-height: none; margin: 0; border: 0; border-radius: 0; box-shadow: none; }
	.embedded .manager-shell { height: 100%; min-height: 0; }
	.embedded .search-bar { padding-top: 18px; }
	.search-bar { flex-wrap: wrap; }
	.search-bar label { flex-basis: 220px; }
	.binding-filter { min-width: 150px; }
	.member-summary { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 18px; font-size: 10px; color: var(--manager-muted); }
	.member-summary > span { padding: 4px 8px; border-radius: 999px; background: var(--manager-soft); }
	.private-email { max-width: 100%; color: var(--manager-muted); font-size: 10px; overflow-wrap: anywhere; }
	.binding-state { padding: 2px 6px; border-radius: 999px; background: var(--manager-soft); font-size: 10px; }
	.label-editor > label { margin-top: 16px; }
	.label-editor textarea { display: block; width: 100%; margin-top: 8px; padding: 10px 12px; border: 1px solid var(--manager-line); border-radius: 12px; background: var(--card-bg); color: inherit; font: inherit; font-size: 12px; resize: vertical; }
	.binding-actions { display: flex; flex-wrap: wrap; gap: 8px; }
	.binding-actions > button:first-child { background: #dcecff; color: #456e9d; }
	.change-history { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--manager-line); font-size: 11px; }
	.change-history summary { cursor: pointer; color: var(--manager-muted); }
	.change-history article { margin-top: 12px; padding: 12px; border: 1px solid var(--manager-line); border-radius: 12px; background: var(--card-bg); }
	.change-history time { display: block; margin-top: 4px; color: var(--manager-muted); }
	.change-history p { display: grid; gap: 4px; margin-top: 10px; overflow-wrap: anywhere; }
	.change-history del { color: #b46e7c; }
	.change-history ins { text-decoration: none; color: #478c78; }
	:global(.dark) .binding-actions > button:first-child { background: #3b547a; color: #d2e5ff; }
</style>
