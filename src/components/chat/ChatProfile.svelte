<script lang="ts">
	import { onMount, tick } from "svelte";
	import type { ChatProfile, ChatUser } from "@/types/chat";
	import { CHAT_BIO_LIMIT, chatBioLength, compressChatAvatar } from "@/utils/chat-profile";
	import { chatPresenceLabel } from "@/utils/chat-presence";
	import ChatAvatar from "./ChatAvatar.svelte";
	import ChatBadges from "./ChatBadges.svelte";
	import ChatName from "./ChatName.svelte";
	import ChatPersonalSettings from "./ChatPersonalSettings.svelte";
	import ChatAvatarCropper from "./ChatAvatarCropper.svelte";
	let { apiBase, personId, onupdated, onready, onbusychange }: { apiBase: string; personId: string; onupdated?: (person: ChatProfile) => void; onready: () => void; onbusychange?: (busy: boolean) => void } = $props();
	let person = $state<ChatProfile | null>(null);
	let self = $state<ChatUser | null>(null);
	let loading = $state(true);
	let editing = $state(false);
	let busy = $state(false);
	let error = $state("");
	let notice = $state("");
	let blocked = $state(false);
	let nick = $state("");
	let website = $state("");
	let bio = $state("");
	const bioLength = $derived(chatBioLength(bio));
	const bioTooLong = $derived(bioLength > CHAT_BIO_LIMIT && bio.trim() !== person?.bio);
	let fileInput = $state<HTMLInputElement>();
	let cropFile = $state<File | null>(null);
	const controller = new AbortController();
	const mine = $derived(Boolean(person && person.id === self?.id && (self.kind !== "admin" || self.sessionKind === "admin")));
	$effect(() => { onbusychange?.(busy); });
	const date = (timestamp: number) => new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Shanghai", hour12: false }).format(timestamp);
	async function request<T>(path: string, body?: object | Blob): Promise<T> {
		const [pathname, search] = path.split("?");
		const deadline = body ? undefined : AbortSignal.timeout(10_000);
		const signal = deadline ? AbortSignal.any([controller.signal, deadline]) : controller.signal;
		try {
			const response = await fetch(`${apiBase}${pathname}/${search ? `?${search}` : ""}`, {
				method: body ? "POST" : "GET", credentials: "same-origin", signal,
				headers: body ? { "Content-Type": body instanceof Blob ? body.type : "application/json" } : undefined,
				body: body ? body instanceof Blob ? body : JSON.stringify(body) : undefined,
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.error || "暂时无法读取个人主页");
			return result;
		} catch (cause) {
			if (deadline?.aborted && !controller.signal.aborted) throw new Error("读取茶友资料超时，请重试");
			throw cause;
		}
	}
	function edit() { if (!person) return; nick = person.nick; website = person.bindingStatus === "pending" || person.bindingStatus === "rejected" ? person.requestedWebsite || "" : person.website || ""; bio = person.bio; editing = true; error = ""; notice = ""; }
	async function save() {
		if (busy || bioTooLong) return;
		busy = true; error = ""; notice = "";
		try {
			person = (await request<{ profile: ChatProfile }>("/profile", { nick, website, bio })).profile;
			onupdated?.(person);
			editing = false; notice = person.bindingStatus === "pending" ? "资料已保存，网站绑定等待站长确认" : "茶室资料已保存";
			try { const meta = JSON.parse(localStorage.getItem("TINGYU_GUEST_META") || "{}"); localStorage.setItem("TINGYU_GUEST_META", JSON.stringify({ ...meta, nick: person.nick, link: person.website })); } catch { /* Saving the server profile does not require local storage. */ }
		} catch (cause) { if (!controller.signal.aborted) error = (cause as Error).message; }
		finally { busy = false; }
	}
	async function avatar(file?: File, reset = false, cropped?: Blob) {
		if (busy || (!file && !reset && !cropped)) return;
		busy = true; error = ""; notice = "";
		try {
			const body = reset ? {} : cropped ?? await compressChatAvatar(file!);
			person = (await request<{ profile: ChatProfile }>(reset ? "/profile/avatar/reset" : "/profile/avatar", body)).profile;
			onupdated?.(person);
			notice = reset ? "已恢复邮箱头像" : "头像已压缩为 WebP 并保存";
		} catch (cause) { if (!controller.signal.aborted) error = (cause as Error).message; }
		finally { busy = false; }
	}
	async function load() {
		loading = true; error = "";
		try {
			const [result, session] = await Promise.all([
				request<{ profile: ChatProfile }>(`/profile?${new URLSearchParams({ id: personId })}`),
				request<{ user: ChatUser | null; blockedIds?: string[] }>("/session").catch(() => ({ user: null, blockedIds: [] })),
			]);
			person = result.profile; self = session.user; blocked = Boolean(session.blockedIds?.includes(person.id));
		} catch (cause) { if (!controller.signal.aborted) error = (cause as Error).message; }
		finally { loading = false; }
	}
	async function toggleBlock() {
		if (!self || !person || busy) return;
		busy = true; error = "";
		try {
			const result = await request<{ blockedIds: string[] }>("/blocks", { id: person.id, blocked: !blocked });
			blocked = result.blockedIds.includes(person.id);
			window.dispatchEvent(new CustomEvent("tingyu:blocks", { detail: result }));
			notice = blocked ? "已屏蔽，只对你隐藏该茶友的消息和提醒" : "已解除屏蔽";
		} catch (cause) { if (!controller.signal.aborted) error = (cause as Error).message; }
		finally { busy = false; }
	}
	onMount(() => {
		void load().then(tick).then(() => { if (!controller.signal.aborted) onready(); });
		return () => controller.abort();
	});
</script>

{#snippet cover()}
	<div class="cover" aria-hidden="true"><span>听雨 · 相逢</span></div>
{/snippet}

<section class="profile-page" aria-label="茶友个人资料">
	{#if loading}
		<div class="profile-card" role="status">
			{@render cover()}
			<div class="profile-content">
				<div class="identity" aria-hidden="true">
					<div class="profile-avatar"><div class="loading-avatar"></div></div>
					<div class="identity-copy"><div class="loading-name"></div><div class="loading-line"></div></div>
				</div>
				<p class="loading-note">正在读取茶友资料…</p>
			</div>
		</div>
	{:else if person}
		<div class="profile-card">
			{@render cover()}
			<div class="profile-content">
				<div class="identity"><div class="profile-avatar"><ChatAvatar {person} round /></div><div class="identity-copy"><h1><ChatName {person} interactive={false} /></h1><ChatBadges {person} /><span class="presence" class:online={!person.isBridge && (person.online || person.presence === "online")}><i></i>{person.source ? `${person.isBridge ? "" : "Matrix · "}${chatPresenceLabel(person)}` : person.online ? "此刻在茶室" : "暂未在线"}</span></div>{#if mine && !editing}<button type="button" class="edit-button" onclick={edit}>编辑资料</button>{/if}</div>
				{#if notice}<p class="feedback" role="status">{notice}</p>{/if}{#if error}<p class="feedback error" role="alert">{error}</p>{/if}
				{#if editing && mine}
					<div class="avatar-settings"><button type="button" disabled={busy} onclick={() => fileInput?.click()}>{busy ? "正在处理…" : "上传头像"}</button>{#if person.hasCustomAvatar}<button type="button" disabled={busy} onclick={() => avatar(undefined, true)}>恢复邮箱头像</button>{/if}<span>可拖动、缩放裁剪，自动压缩为 256 px 以内的 WebP</span><input class="sr-only" bind:this={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" disabled={busy} onchange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) cropFile = file; }} /></div>
					<form onsubmit={(event) => { event.preventDefault(); void save(); }}>
						<label>昵称 <span>{person.nicknameLocked ? "站长设置的固定昵称" : "最多 6 个字"}</span><input bind:value={nick} required maxlength={person.nicknameLocked ? undefined : 6} autocomplete="nickname" disabled={busy || person.nicknameLocked} /></label>
						<label>个人网站 <span>{person.bindingStatus === "pending" ? "申请待确认" : person.bindingStatus === "rejected" ? "申请已拒绝，可修改后重提" : person.websiteLocked ? "已确认，更换需站长审核" : "填写后由站长确认绑定"}</span><input bind:value={website} maxlength="1000" inputmode="url" placeholder="https://你的博客地址" disabled={busy} /></label>
						<label>关于我 <span>{bioLength}/{CHAT_BIO_LIMIT}</span><textarea bind:value={bio} aria-invalid={bioTooLong} rows="3" placeholder="介绍一下自己，和茶友打个招呼…" disabled={busy}></textarea></label>
						{#if bioTooLong}<p class="feedback error">简介最多 {CHAT_BIO_LIMIT} 个字。</p>{/if}
						<p class="profile-note">这些资料仅用于听雨茶室，与 Waline 的昵称、网站和头像分别保存。身份标签由推荐友链匹配及站长设置。</p>
						<div class="form-actions"><button type="button" disabled={busy} onclick={() => editing = false}>取消</button><button class="primary" type="submit" disabled={busy || bioTooLong}>{busy ? "保存中…" : "保存资料"}</button></div>
					</form>
				{:else}
					<div class="about">
						<h2>关于这位茶友</h2>
						<p>{person.bio || "把故事留在茶里，慢慢说。"}</p>
						{#if person.website}
							<div class="profile-links">
								<a href={person.website} target="_blank" rel="nofollow noopener noreferrer">访问个人网站 ↗</a>
							</div>
						{/if}
					</div>
				{/if}
				<dl class="activity"><div><dt>茶室发言</dt><dd>{person.messageCount} <span>条</span></dd></div><div><dt>最后发言</dt><dd class="last-time">{person.lastMessageAt ? date(person.lastMessageAt) : "尚未发言"}</dd></div></dl>
					{#if mine}<ChatPersonalSettings {apiBase} />{:else if self && person.id !== self.id}<div class="personal-block"><button type="button" disabled={busy} onclick={() => void toggleBlock()}>{blocked ? "解除屏蔽这位茶友" : "屏蔽这位茶友"}</button><p>只影响你自己的消息显示和提醒，对方不会收到通知。</p></div>{/if}
			</div>
		</div>
	{:else}<div class="empty"><p>{error || "暂时找不到这位茶友"}</p><button type="button" onclick={() => void load()}>重新读取</button></div>{/if}
</section>
{#if cropFile}<ChatAvatarCropper file={cropFile} oncancel={() => cropFile = null} onsave={(blob) => { cropFile = null; void avatar(undefined, false, blob); }} />{/if}

<style>
	.personal-block { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--profile-line); }.personal-block button { padding: 8px 12px; border: 1px solid var(--profile-line); border-radius: 9px; color: var(--profile-muted); font-size: 12px; cursor: pointer; }.personal-block p { margin-top: 7px; font-size: 10px; color: var(--profile-muted); }
	.profile-page { --profile-ink: #465570; --profile-muted: #808397; --profile-line: #ead7d980; color: var(--profile-ink); }
	.profile-card { overflow: hidden; background: var(--card-bg); }
	.cover { display: flex; justify-content: flex-end; align-items: flex-end; height: 136px; padding: 24px; background: radial-gradient(ellipse at 12% 10%, #d1e8fa, transparent 60%), radial-gradient(ellipse at 80% 20%, #f6dae6, transparent 60%), #eff0fa; }
	.cover span { color: #8d8eae; font-size: 13px; letter-spacing: .25em; }
	.profile-content { padding: 0 32px 28px; }
	.identity { position: relative; display: flex; align-items: center; gap: 16px; margin-top: -12px; }
	.profile-avatar { padding: 5px; flex-shrink: 0; border-radius: 50%; background: var(--card-bg); }
	.profile-avatar :global(.chat-avatar) { width: 88px; height: 88px; }
	.identity-copy { flex: 1; min-width: 0; padding-top: 26px; }
	.loading-avatar, .loading-name, .loading-line { background: color-mix(in srgb, var(--profile-muted) 15%, var(--card-bg)); border-radius: 999px; }
	.loading-avatar { width: 88px; height: 88px; }
	.loading-name { width: 108px; height: 20px; }
	.loading-line { width: 66px; height: 9px; margin-top: 10px; }
	.loading-note { margin: 24px 0 0; color: var(--profile-muted); font-size: 13px; }
	@media (max-width: 520px) { .loading-avatar { width: 68px; height: 68px; } }
	h1 { margin: 0 0 6px; font-size: 23px; font-weight: 650; overflow-wrap: anywhere; }
	.presence { display: flex; align-items: center; gap: 5px; font-size: 11px; margin-top: 7px; color: var(--profile-muted); }
	.presence i { width: 5px; height: 5px; border-radius: 50%; background: #a3aaba; }
	.presence.online { color: #459c7c; }.presence.online i { background: #459c7c; }
	button { cursor: pointer; min-height: 36px; padding: 8px 14px; border-radius: 999px; font-size: 12px; background: #e9edf780; color: var(--profile-ink); }
	button:disabled { opacity: .5; cursor: not-allowed; }
	button:focus-visible, a:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	.edit-button { margin-top: 30px; flex-shrink: 0; background: #f5e6ef80; }
	.about { padding-block: 28px; }
	h2 { margin: 0 0 10px; font-size: 13px; font-weight: 600; }
	.about p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14px; line-height: 1.9; color: var(--profile-muted); }
	.profile-links { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 16px; color: #638cbe; font-size: 12px; }
	.activity { display: flex; flex-wrap: wrap; gap: 20px 40px; border-top: 1px solid var(--profile-line); padding-top: 20px; margin: 0; }
	dt { font-size: 11px; color: var(--profile-muted); margin-bottom: 8px; }
	dd { margin: 0; font-size: 20px; font-variant-numeric: tabular-nums; } dd span { font-size: 11px; } dd.last-time { font-size: 13px; padding-top: 4px; }
	.avatar-settings { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-top: 24px; }
	.avatar-settings > span { flex-basis: 100%; color: var(--profile-muted); font-size: 11px; line-height: 1.6; }
	form { padding-block: 20px; }
	label { display: block; font-size: 12px; margin-bottom: 16px; } label span { float: right; color: var(--profile-muted); font-size: 11px; }
	input, textarea { display: block; width: 100%; padding: 10px 12px; margin-top: 7px; border: 1px solid var(--profile-line); border-radius: 12px; background: var(--card-bg); color: var(--profile-ink); font: inherit; font-size: 13px; }
	textarea { resize: vertical; min-height: 88px; }
	.profile-note { margin: 0; color: var(--profile-muted); font-size: 11px; line-height: 1.8; }
	.form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }.primary { background: #dcecff; color: #456e9d; }
	.feedback { margin: 20px 0 0; color: #459c7c; font-size: 12px; }.feedback.error { color: #bc536d; }
	.empty { text-align: center; padding: 80px 16px; font-size: 13px; color: var(--profile-muted); }
	.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
	:global(.dark) .profile-page { --profile-ink: #dedcec; --profile-muted: #aaa8ba; --profile-line: #d9b9d030; }
	:global(.dark) .profile-card { border-color: #c6d5ef35; }
	:global(.dark) .cover { background: radial-gradient(ellipse at 12% 10%, #354e6f, transparent 60%), radial-gradient(ellipse at 80% 20%, #66445c, transparent 60%), #2b3048; }
	:global(.dark) .cover span { color: #c9bfd5; }:global(.dark) button { background: #b5c5e21c; }:global(.dark) .primary { background: #3b547a; color: #d2e5ff; }
	@media (max-width: 520px) { .profile-page { padding: 0 8px; margin-top: 12px; }.profile-content { padding-inline: 20px; }.cover { height: 110px; padding: 20px; }.profile-avatar :global(.chat-avatar) { width: 68px; height: 68px; }.identity { gap: 10px; flex-wrap: wrap; }.identity-copy { min-width: 100px; }h1 { font-size: 20px; }.edit-button { margin: 10px 0 0 5px; }.activity { gap: 16px 24px; }button { min-height: 44px; } }
</style>
