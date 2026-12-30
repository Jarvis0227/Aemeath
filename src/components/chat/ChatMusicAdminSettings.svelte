<script lang="ts">
	import Icon from "@/components/common/Icon.svelte";
	import ChatMusicSelect from "./ChatMusicSelect.svelte";
	import ChatMusicSwitch from "./ChatMusicSwitch.svelte";
	import type { TeaFeaturedPlaylist, TeaMusicRoom, TeaMusicSettings } from "@/types/chat-music";

	type MusicBan = { id: string; nick: string; expiresAt: number | null; reason: string; createdAt: number };
	type MusicMember = { id: string; nick: string; kind: "guest" | "member" };
	let { endpoint, onroom, roomSettings }: { endpoint: string; onroom: (room: TeaMusicRoom) => void; roomSettings?: TeaMusicSettings } = $props();
	let dialog: HTMLDialogElement;
	let settings = $state<TeaMusicSettings>({ playbackEnabled: true, pauseAfterCurrent: false, allowGuestRequests: true, skipPermission: "everyone", loopDefaults: true, playbackSource: "resident", maxPendingPerUser: 3, cooldownSeconds: 30 });
	let featuredPlaylist = $state<TeaFeaturedPlaylist | null>(null);
	let bans = $state<MusicBan[]>([]);
	let query = $state("");
	let members = $state<MusicMember[]>([]);
	let selected = $state<MusicMember | null>(null);
	let duration = $state("1440");
	let reason = $state("");
	let loading = $state(false);
	let saving = $state(false);
	let error = $state("");
	let notice = $state("");
	$effect(() => {
		const latest = roomSettings;
		if (latest && !loading && !saving) settings = { ...latest };
	});

	async function jsonRequest(path: string, body?: Record<string, unknown>) {
		const response = await fetch(`${endpoint}${path}`, {
			...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
			credentials: "same-origin",
			cache: "no-store",
		});
		const payload = await response.json();
		if (!response.ok) throw new Error(payload.error || "点歌设置暂时无法保存");
		return payload;
	}
	async function load() {
		loading = true;
		error = "";
		try {
			const payload = await jsonRequest("/admin/music/settings/");
			settings = payload.settings;
			bans = payload.bans;
			featuredPlaylist = payload.featuredPlaylist ?? null;
			if (payload.room) onroom(payload.room);
		} catch (cause) {
			error = cause instanceof Error ? cause.message : "读取点歌设置失败";
		} finally { loading = false; }
	}
	function open() {
		error = "";
		notice = "";
		dialog.showModal();
		void load();
	}
	async function saveSettings(change: Partial<TeaMusicSettings>) {
		if (saving) return;
		const previous = settings;
		settings = { ...settings, ...change };
		saving = true;
		error = "";
		try {
			const payload = await jsonRequest("/admin/music/settings/", change as unknown as Record<string, unknown>);
			settings = payload.settings;
			onroom(payload.room);
			notice = "设置已更新";
		} catch (cause) {
			settings = previous;
			error = cause instanceof Error ? cause.message : "保存点歌设置失败";
		} finally { saving = false; }
	}
	async function stopPlaylist() {
		if (loading || saving) return;
		saving = true;
		error = "";
		notice = "";
		try {
			const payload = await jsonRequest("/admin/music/playlist/stop/", {});
			settings = payload.settings;
			onroom(payload.room);
			notice = "已立即停止歌单轮播，茶友点歌继续播放";
		} catch (cause) {
			error = cause instanceof Error ? cause.message : "停止歌单轮播失败";
		} finally { saving = false; }
	}
	async function searchMembers() {
		const term = query.trim();
		if (!term) { error = "先输入昵称搜索茶友"; return; }
		loading = true;
		error = "";
		notice = "";
		selected = null;
		members = [];
		try {
			const payload = await jsonRequest(`/admin/music/members/?q=${encodeURIComponent(term)}`);
			members = payload.members;
			if (!members.length) notice = "没有找到可设置的茶友账号";
		} catch (cause) {
			error = cause instanceof Error ? cause.message : "搜索茶友失败";
		} finally { loading = false; }
	}
	async function changeBan(id: string, durationMinutes: number | null, banReason = "") {
		if (saving) return;
		saving = true;
		error = "";
		try {
			const payload = await jsonRequest("/admin/music/bans/", { id, durationMinutes, reason: banReason });
			bans = payload.bans;
			onroom(payload.room);
			selected = null;
			reason = "";
			notice = durationMinutes === 0 ? "已解除禁点" : "已设置点歌限制";
		} catch (cause) {
			error = cause instanceof Error ? cause.message : "更新禁点名单失败";
		} finally { saving = false; }
	}
	async function clearFeaturedPlaylist() {
		if (saving) return;
		saving = true;
		error = "";
		try {
			const payload = await jsonRequest("/admin/music/featured/", { playlistId: "" });
			featuredPlaylist = null;
			settings = payload.room.settings;
			onroom(payload.room);
			notice = "已清除精选歌单";
		} catch (cause) {
			error = cause instanceof Error ? cause.message : "清除精选歌单失败";
		} finally { saving = false; }
	}
	function formattedUntil(timestamp: number | null) {
		if (timestamp === null) return "永久";
		return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(timestamp);
	}
</script>

<button type="button" class="music-admin-button" aria-label="点歌台管理员设置" aria-haspopup="dialog" onclick={open}><Icon icon="mingcute:settings-3-line" /></button>

<dialog bind:this={dialog} class="music-admin-dialog" aria-labelledby="music-admin-title">
	<div class="dialog-shell">
		<header><div><h2 id="music-admin-title">点歌台管理员设置</h2><p>只影响茶室音乐，不改变聊天权限。</p></div><button class="close" type="button" aria-label="关闭设置" onclick={() => dialog.close()}>×</button></header>
		{#if error}<p class="message error" role="alert">{error}</p>{:else if notice}<p class="message" aria-live="polite">{notice}</p>{/if}
		<div class="settings-scroll" aria-busy={loading || saving}>
			<section>
				<h3>播放策略</h3>
				<div class="playback-control"><span><strong>全部播放</strong><small>暂停后全员暂停播放和点歌；队列与进度保留，恢复后接着播放。</small></span><button type="button" disabled={loading || saving} onclick={() => void saveSettings({ playbackEnabled: !settings.playbackEnabled })}>{settings.playbackEnabled ? "暂停全部播放" : "恢复全部播放"}</button></div>
				<div class="switch-row"><span><strong>播完当前一首后停止</strong><small>本曲结束时暂停全部，保留后续队列；恢复播放后从下一首开始。{settings.pauseAfterCurrent ? " 已安排，取消勾选即可撤销。" : ""}</small></span><ChatMusicSwitch label="播完当前一首后停止" checked={settings.pauseAfterCurrent} disabled={loading || saving || !settings.playbackEnabled} onchange={(checked) => void saveSettings({ pauseAfterCurrent: checked })} /></div>
				<div class="select-row"><span><strong>无人点歌时的默认歌单</strong><small>当前默认：{settings.playbackSource === "featured" ? `精选歌单 · ${featuredPlaylist?.name ?? "茶室精选"}` : "常驻歌单"}。待播点歌会优先播放；茶友直接播放其他歌单时会临时接替。</small></span><ChatMusicSelect label="无人点歌时的默认歌单" value={settings.playbackSource} disabled={loading || saving} options={[{ value: "resident", label: "常驻歌单" }, { value: "featured", label: featuredPlaylist ? `精选歌单 · ${featuredPlaylist.name}` : "精选歌单（尚未设置）", disabled: !featuredPlaylist }]} onchange={(value) => void saveSettings({ playbackSource: value as TeaMusicSettings["playbackSource"] })} /></div>
				<div class="switch-row"><span><strong>当前歌单循环</strong><small>没有待播点歌时循环当前播放歌单；关闭后本轮歌曲播完就停止。</small></span><ChatMusicSwitch label="当前歌单循环" checked={settings.loopDefaults} disabled={loading || saving} onchange={(checked) => void saveSettings({ loopDefaults: checked })} /></div>
				<div class="stop-playlist"><span><strong>立即结束轮播</strong><small>立即停止歌单中的当前歌曲并关闭轮播；保留茶友已点歌曲继续播放。</small></span><button type="button" disabled={loading || saving} onclick={() => void stopPlaylist()}>立即停止歌单轮播</button></div>
				<div class="featured-source"><span><strong>茶室精选</strong><small>{featuredPlaylist ? `${featuredPlaylist.name} · ${featuredPlaylist.trackCount} 首可播放歌曲` : "还没有设置精选歌单，从个人歌单或共享歌单详情中选择"}</small></span>{#if featuredPlaylist}<button type="button" disabled={saving} onclick={() => void clearFeaturedPlaylist()}>清除精选</button>{/if}</div>
			</section>
			<section>
				<h3>点歌频率</h3>
				<div class="switch-row"><span><strong>允许访客点歌</strong><small>关闭后访客不能点歌或播放歌单；已登录成员和管理员仍可点歌，已有队列不受影响。</small></span><ChatMusicSwitch label="允许访客点歌" checked={settings.allowGuestRequests} disabled={loading || saving} onchange={(checked) => void saveSettings({ allowGuestRequests: checked })} /></div>
				<div class="select-row"><span><strong>切歌与进度权限</strong><small>控制立即切歌、调整共享进度、播放顺序和循环模式。</small></span><ChatMusicSelect label="切歌与进度权限" value={settings.skipPermission} disabled={loading || saving} options={[{ value: "everyone", label: "所有茶友" }, { value: "admin", label: "仅管理员" }]} onchange={(value) => void saveSettings({ skipPermission: value as TeaMusicSettings["skipPermission"] })} /></div>
				<div class="select-row"><span><strong>每人最多待播</strong><small>只统计本人尚未播放的点播。</small></span><ChatMusicSelect label="每人最多待播" value={String(settings.maxPendingPerUser)} disabled={loading || saving} options={[1, 3, 5, 10].map(value => ({ value: String(value), label: `${value} 首` }))} onchange={(value) => void saveSettings({ maxPendingPerUser: Number(value) })} /></div>
				<div class="select-row"><span><strong>点歌冷却</strong><small>成功点歌后等待一段时间再点下一首。</small></span><ChatMusicSelect label="点歌冷却" value={String(settings.cooldownSeconds)} disabled={loading || saving} options={[0, 15, 30, 60].map(value => ({ value: String(value), label: value ? `${value} 秒` : "不限制" }))} onchange={(value) => void saveSettings({ cooldownSeconds: Number(value) })} /></div>
			</section>
			<section>
				<h3>禁止点歌的账号</h3>
				<form class="member-search" onsubmit={(event) => { event.preventDefault(); void searchMembers(); }}><input type="text" inputmode="search" autocomplete="off" autocapitalize="off" spellcheck={false} bind:value={query} maxlength="40" placeholder="搜索茶友昵称" aria-label="搜索要限制点歌的茶友" /><button type="submit" disabled={loading || !query.trim()}>搜索</button></form>
				{#if members.length}<ul class="member-results">{#each members as member (member.id)}<li><span><strong>{member.nick}</strong><small>{member.kind === "member" ? "茶友成员" : "访客账号"}</small></span><button type="button" class:chosen={selected?.id === member.id} onclick={() => selected = member}>选择</button></li>{/each}</ul>{/if}
				{#if selected}<div class="ban-form"><strong>限制 {selected.nick}</strong><div class="ban-options"><ChatMusicSelect label="禁点时长" value={duration} disabled={loading || saving} options={[{ value: "60", label: "1 小时" }, { value: "1440", label: "1 天" }, { value: "10080", label: "7 天" }, { value: "permanent", label: "永久" }]} onchange={(value) => duration = value} /><input type="text" autocomplete="off" spellcheck={false} bind:value={reason} maxlength="120" placeholder="原因（可选）" aria-label="禁点原因" /></div><button class="ban-action" type="button" disabled={saving} onclick={() => { if (selected) void changeBan(selected.id, duration === "permanent" ? null : Number(duration), reason); }}>禁止点歌</button></div>{/if}
				{#if bans.length}<ul class="ban-list" aria-label="当前禁点名单">{#each bans as ban (ban.id)}<li><span><strong>{ban.nick}</strong><small>{formattedUntil(ban.expiresAt)}解除{ban.reason ? ` · ${ban.reason}` : ""}</small></span><button type="button" disabled={saving} onclick={() => void changeBan(ban.id, 0)}>解除</button></li>{/each}</ul>{:else}<p class="empty">暂时没有受限账号</p>{/if}
			</section>
		</div>
		<footer><span>{saving ? "正在保存…" : "保存后立即对茶室生效"}</span><button type="button" onclick={() => dialog.close()}>完成</button></footer>
	</div>
</dialog>

<style>
	.music-admin-button { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 1px solid #819bb91c; border-radius: 50%; color: #8399b1; background: #819bb907; }
	.music-admin-button:hover { color: var(--accent); background: #6a9ed012; }
	.music-admin-button :global(.inline-icon) { font-size: 15px; }
	.music-admin-dialog { --admin-ink: var(--text-color, #334155); --admin-muted: var(--music-muted, #7f8da1); color-scheme: light; position: fixed; inset: 0; box-sizing: border-box; width: min(460px, calc(100vw - 28px)); max-width: none; max-height: min(680px, calc(100dvh - 28px)); margin: auto; padding: 0; overflow: hidden; border: 1px solid #a9bfd52b; border-radius: 18px; background: var(--card-bg, #fff); color: var(--admin-ink); box-shadow: 0 20px 80px #25375138; }
	.music-admin-dialog::backdrop { background: #27334e66; backdrop-filter: blur(4px); }
	.dialog-shell { display: flex; flex-direction: column; min-height: 0; max-height: min(680px, calc(100dvh - 28px)); }
	header { display: flex; flex: 0 0 auto; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 19px 20px 13px; }
	h2 { margin: 0; font-size: 16px; font-weight: 700; }
	header p { margin: 5px 0 0; color: var(--admin-muted); font-size: 11px; }
	button, input { font: inherit; }
	button { cursor: pointer; }
	button:disabled, input:disabled { cursor: default; opacity: .5; }
	button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
	.close { flex-shrink: 0; width: 28px; height: 28px; padding: 0; border-radius: 50%; color: var(--admin-muted); background: #819bb90c; font-size: 21px; line-height: 1; }
	.settings-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 0 20px 12px; }
	section { padding: 13px 0; border-top: 1px solid #819bb91a; }
	h3 { margin: 0 0 9px; font-size: 12px; }
	.switch-row, .select-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; }
	.featured-source { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 3px; padding: 9px; border: 1px solid #819bb91c; border-radius: 10px; background: #819bb906; }
	.featured-source > span { display: flex; flex-direction: column; min-width: 0; gap: 4px; }
	.featured-source button { flex-shrink: 0; padding: 6px 9px; border: 1px solid #819bb925; border-radius: 8px; color: var(--accent); background: #6a9ed00b; font-size: 9px; }
	.switch-row > span, .select-row > span, .member-results li > span, .ban-list li > span { display: flex; flex-direction: column; min-width: 0; gap: 4px; }
	strong { font-size: 11px; font-weight: 650; }
	small { color: var(--admin-muted); font-size: 9px; line-height: 1.55; }

	input { appearance: none; -webkit-appearance: none; outline: none; box-shadow: none; min-width: 0; border: 1px solid #819bb925; border-radius: 8px; padding: 6px 8px; color: var(--admin-ink); background: var(--card-bg, #fff); font-size: 10px; }

	.member-search { display: flex; gap: 7px; margin-bottom: 8px; }
	.member-search input { flex: 1; }
	input { background: linear-gradient(135deg, #8eadd908, #c3b2de08), var(--card-bg, #fff); transition: border-color .18s, box-shadow .18s; }
	input::placeholder { color: var(--admin-muted); opacity: .8; }
	input:focus-visible { border-color: var(--accent, #588ed0); outline: none; box-shadow: 0 0 0 3px #588ed022; }
	.member-search button, .member-results button, .ban-list button { padding: 6px 10px; border: 1px solid #819bb925; border-radius: 8px; color: var(--accent); background: #6a9ed00b; font-size: 10px; }
	.member-results, .ban-list { display: grid; gap: 5px; max-height: 150px; overflow-y: auto; margin: 0; padding: 0; list-style: none; }
	.member-results li, .ban-list li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 8px; border-radius: 9px; background: #819bb908; }
	.member-results button.chosen { color: white; background: var(--accent); }
	.ban-form { display: grid; gap: 8px; margin: 9px 0 12px; padding: 10px; border: 1px solid #819bb925; border-radius: 10px; background: #819bb906; }
	.ban-options { display: flex; gap: 7px; }

	.ban-options input { flex: 1; }
	.ban-action { justify-self: end; padding: 6px 11px; border-radius: 8px; color: white; background: #c4777f; font-size: 10px; }
	.ban-list { max-height: 180px; }
	.empty, .message { margin: 9px 0 0; color: var(--admin-muted); font-size: 10px; }
	.message { padding: 7px 20px 0; color: var(--accent); }
	.message.error { color: #c4777f; }
	footer { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 20px 15px; border-top: 1px solid #819bb91a; color: var(--admin-muted); font-size: 9px; }
	footer button { padding: 7px 15px; border-radius: 999px; color: white; background: var(--music-action-bg, var(--accent)); font-size: 10px; }
	.stop-playlist, .playback-control { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; }
	.stop-playlist > span, .playback-control > span { display: flex; flex: 1 1 180px; flex-direction: column; gap: 5px; }
	.playback-control button { flex-shrink: 0; padding: 9px 12px; border: 1px solid #819bb945; border-radius: 10px; color: var(--accent, #588ed0); background: #6a9ed00c; font-size: 11px; }
	.stop-playlist button { flex-shrink: 0; padding: 9px 12px; border: 1px solid #c4777f55; border-radius: 10px; color: #ae5363; background: #c4777f0c; font-size: 11px; }
	@media (min-width: 768px) {
		.music-admin-dialog { width: min(760px, calc(100vw - 64px)); max-height: min(900px, calc(100dvh - 48px)); border-radius: 22px; }
		.dialog-shell { max-height: min(900px, calc(100dvh - 48px)); }
		header { padding: 24px 28px 18px; }
		h2 { font-size: 20px; }
		header p { font-size: 13px; }
		.close { width: 36px; height: 36px; font-size: 26px; }
		.settings-scroll { padding: 0 28px 18px; }
		section { padding: 18px 0; }
		h3 { font-size: 15px; margin-bottom: 12px; }
		strong { font-size: 14px; }
		small { font-size: 12px; line-height: 1.65; }
		.switch-row, .select-row { gap: 24px; padding: 12px 0; }

		input { padding: 10px 12px; font-size: 13px; }

		.featured-source { padding: 14px; }
		.featured-source button, .stop-playlist button, .playback-control button { font-size: 12px; padding: 10px 14px; }
		.member-search button, .member-results button, .ban-list button, .ban-action { font-size: 13px; padding: 9px 14px; }
		.empty, .message { font-size: 12px; }
		.message { padding-inline: 28px; }
		footer { padding: 16px 28px 20px; font-size: 12px; }
		footer button { padding: 10px 22px; font-size: 13px; }
	}
	@media (max-width: 520px) { .music-admin-dialog { width: calc(100vw - 20px); max-height: calc(100dvh - 20px); border-radius: 16px; } .dialog-shell { max-height: calc(100dvh - 20px); } header, footer { padding-inline: 15px; } .settings-scroll { padding-inline: 15px; } .message { padding-inline: 15px; } }
	:global(.dark) .music-admin-button { color: #b2bfd2; border-color: #aac0df29; background: #c3d6f009; }
	:global(.dark) .music-admin-dialog { --admin-muted: #b2bfd2; color-scheme: dark; border-color: #a9bfd545; box-shadow: 0 20px 80px #080d2480; }
	:global(.dark) .music-admin-dialog::backdrop { background: #080d2499; }
	:global(.dark) :is(section, footer, .featured-source, .ban-form) { border-color: #aac0df29; }
	:global(.dark) :is(input, .member-search button, .member-results button, .ban-list button, .featured-source button) { border-color: #aac0df3d; }
	:global(.dark) input::placeholder { color: #9eacc1; opacity: 1; }

	:global(.dark) .member-results button.chosen { background: var(--music-action-bg, #365f94); }
	:global(.dark) .message.error { color: #efa2ae; }
	:global(.dark) .ban-action { background: #98515d; }
	:global(.dark) .stop-playlist button { color: #efa2ae; border-color: #efa2ae55; background: #efa2ae0c; }
	.settings-scroll, .member-results, .ban-list { scrollbar-width: thin; scrollbar-color: #a9bfd5 transparent; }
	@supports selector(::-webkit-scrollbar) {
		.settings-scroll, .member-results, .ban-list { scrollbar-width: auto; scrollbar-color: auto; }
		:is(.settings-scroll, .member-results, .ban-list)::-webkit-scrollbar { width: 6px; }
		:is(.settings-scroll, .member-results, .ban-list)::-webkit-scrollbar-button { display: none; height: 0; }
		:is(.settings-scroll, .member-results, .ban-list)::-webkit-scrollbar-track { background: transparent; }
		:is(.settings-scroll, .member-results, .ban-list)::-webkit-scrollbar-thumb { border-radius: 999px; background: linear-gradient(#a9bfd5, #c2b6d8); }
	}
</style>
