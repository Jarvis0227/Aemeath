<script lang="ts">
import { onMount } from "svelte";
import type {
	ChatBan,
	ChatDiagnostics,
	ChatMaintenance,
	ChatMemberPage,
	ChatUser,
	ChatUserDeletion,
	ChatRoomSettings as RoomSettings,
} from "@/types/chat";
import { defaultRoomSettings } from "@/utils/chat-preferences";
import { chatImageLimitLabel } from "@/utils/chat-images";
import { openChatProfile } from "@/utils/chat-profile";
import ChatAnnouncementCard from "./ChatAnnouncementCard.svelte";
import ChatAvatar from "./ChatAvatar.svelte";
import ChatMemberManager from "./ChatMemberManager.svelte";
import ChatMatrixReviewer from "./ChatMatrixReviewer.svelte";
import ChatName from "./ChatName.svelte";
import ChatRecordManager from "./ChatRecordManager.svelte";
import ChatSelect from "./ChatSelect.svelte";
import ChatSwitch from "./ChatSwitch.svelte";

let {
	apiBase,
	selfId,
	onclose,
	onsettings,
	onprofile,
	onuserdeleted,
	onrecordsdeleted,
	onrecordsremoved,
}: {
	apiBase: string;
	selfId: string;
	onclose: () => void;
	onsettings: (settings: RoomSettings) => void;
	onprofile: (person: ChatUser) => void;
	onuserdeleted: (result: ChatUserDeletion) => void;
	onrecordsdeleted: (ids: number[]) => void;
	onrecordsremoved: (ids: number[]) => void;
} = $props();
let dialog: HTMLDialogElement;
let tab = $state<"rules" | "announcement" | "members" | "records" | "bans" | "data" | "reviewer">("rules");
let recordsOpened = $state(false);
let sectionLoading = $state({ bans: false, data: false });
const loadedSections = new Set<string>();
let managerBusy = $state(false);
let busy = $state(false);
const managing = $derived(tab === "members" || tab === "records");
const locked = $derived(busy || managerBusy);
const categories = [
	{ value: "rules", label: "聊天规则" },
	{ value: "announcement", label: "群公告" },
	{ value: "members", label: "茶友管理" },
	{ value: "records", label: "记录管理" },
	{ value: "bans", label: "禁言管理" },
	{ value: "data", label: "数据维护" },
	{ value: "reviewer", label: "审核员" },
] as const;
let settings = $state<RoomSettings>({ ...defaultRoomSettings });
const announcementParagraphs = $derived(settings.announcement.split(/\n\s*\n/u).map((part) => part.trim()).filter(Boolean));
let stats = $state<ChatMaintenance | null>(null);
let diagnostics = $state<ChatDiagnostics | null>(null);
let bans = $state<ChatBan[]>([]);
let banTotal = $state(0);
let banPage = $state(0);
let banMore = $state(false);
let candidates = $state<ChatUser[]>([]);
let query = $state("");
let target = $state("");
let duration = $state("60");
let reason = $state("");
let loading = $state(true);
const currentLoading = $derived(loading || (tab === "bans" && sectionLoading.bans) || (tab === "data" && sectionLoading.data));
let error = $state("");
let notice = $state("");
let alive = true;
const controller = new AbortController();
const xiaoaiSummaryScopes: { value: RoomSettings["xiaoaiSummaryScope"]; label: string }[] = [
	{ value: "all", label: "全员" },
	{ value: "admin", label: "仅站长" },
];
const xiaoaiChatScopes: { value: RoomSettings["xiaoaiChatScope"]; label: string }[] = [
	...xiaoaiSummaryScopes,
	{ value: "off", label: "关闭" },
];
const xiaoaiFallbackModels: { value: RoomSettings["xiaoaiFallbackModel"]; label: string }[] = [
	{ value: "deepseek-flash", label: "DeepSeek Flash" },
	{ value: "deepseek-v4-pro", label: "DeepSeek V4 Pro" },
];
const xiaoaiReasoningEfforts: { value: RoomSettings["xiaoaiReasoningEffort"]; label: string }[] = [
	{ value: "low", label: "低（默认）" },
	{ value: "medium", label: "中" },
	{ value: "high", label: "高" },
];
const xiaoaiModels: { value: RoomSettings["xiaoaiModel"]; label: string }[] = [
	{ value: "default", label: "服务端默认" },
	{ value: "siliconflow", label: "硅基流动当前模型" },
	...xiaoaiFallbackModels,
];
const imageLimits = [64, 128, 256, 512, 1024, defaultRoomSettings.maxImageKB].map((limit) => ({
	value: limit,
	label: chatImageLimitLabel(limit),
}));
const banDurations = [
	{ value: "10", label: "10 分钟" },
	{ value: "60", label: "1 小时" },
	{ value: "1440", label: "1 天" },
	{ value: "10080", label: "7 天" },
	{ value: "forever", label: "永久，直至手动解禁" },
];
const memberOptions = $derived(
	candidates.map((person) => ({
		value: person.id,
		label: `${person.nick} · ${person.id.slice(-8)}`,
	})),
);
const date = (timestamp: number) =>
	new Intl.DateTimeFormat("zh-CN", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "Asia/Shanghai",
		hour12: false,
	}).format(timestamp);
const bytes = (size: number) =>
	size < 1024 * 1024
		? `${(size / 1024).toFixed(1)} KB`
		: `${(size / 1024 / 1024).toFixed(1)} MB`;
async function request<T>(path: string, body?: object): Promise<T> {
	const [pathname, search] = path.split("?");
	const response = await fetch(
		`${apiBase}${pathname}/${search ? `?${search}` : ""}`,
		{
			method: body ? "POST" : "GET",
			credentials: "same-origin",
			signal: controller.signal,
			headers: body ? { "Content-Type": "application/json" } : undefined,
			body: body ? JSON.stringify(body) : undefined,
		},
	);
	const result = await response.json();
	if (!response.ok) throw new Error(result.error || "茶室设置暂时不可用");
	return result;
}
async function loadBans(page = 0) {
	const result = await request<{
		members: ChatBan[];
		total: number;
		hasMore: boolean;
	}>(`/admin/bans?offset=${page * 50}`);
	if (!alive) return;
	bans = result.members;
	banTotal = result.total;
	banMore = result.hasMore;
	banPage = page;
}
async function search() {
	const result = await request<ChatMemberPage>(
		`/admin/members?${new URLSearchParams({ q: query.trim() })}`,
	);
	if (!alive) return;
	candidates = result.members.filter((person) => person.kind !== "admin");
	if (!candidates.some((person) => person.id === target))
		target = candidates[0]?.id ?? "";
}
async function action(work: () => Promise<void>) {
	if (busy) return;
	busy = true;
	error = "";
	notice = "";
	try {
		await work();
	} catch (cause) {
		if (!controller.signal.aborted) error = (cause as Error).message;
	} finally {
		if (alive) busy = false;
	}
}
async function saveSettings() {
	const fields = tab === "announcement"
		? ["announcementEnabled", "announcement"] as const
		: tab === "rules"
			? ["guestCanSpeak", "allMuted", "sendIntervalSeconds", "imageUploads", "voiceMessages", "maxImageKB", "xiaoaiChatScope", "xiaoaiSummaryScope", "xiaoaiModel", "xiaoaiOpenAIModel", "xiaoaiOpenAIBaseURL", "xiaoaiReasoningEffort", "xiaoaiFallbackModel", "xiaoaiCallsPerMinute"] as const
			: ["unusedImageDays", "backupEnabled", "backupIntervalHours", "backupKeep"] as const;
	const result = await request<{ settings: RoomSettings }>(
		"/admin/settings",
		Object.fromEntries(fields.map((key) => [key, settings[key]])),
	);
	if (!alive) return;
	settings = result.settings;
	onsettings(settings);
	notice = tab === "announcement" ? "群公告已保存，茶友会同步看到更新" : "茶室设置已保存并生效";
}
async function updateBan(
	id = target,
	minutes: number | null = duration === "forever" ? null : Number(duration),
) {
	if (!id) throw new Error("请先选择一位茶友");
	await request("/admin/bans", {
		id,
		durationMinutes: minutes,
		reason: minutes === 0 ? "" : reason,
	});
	await loadBans();
	notice =
		minutes === 0
			? "已解除禁言，该身份可以重新进入茶室"
			: "禁言已生效，对方在线连接已断开";
}
async function maintenance(kind: "backup" | "cleanup") {
	const result = await request<{ cleanedImages?: number }>(
		`/admin/maintenance/${kind}`,
		{},
	);
	stats = await request<ChatMaintenance>("/admin/maintenance");
	notice =
		kind === "backup"
			? "备份已生成，可在下方下载"
			: `已清理 ${result.cleanedImages ?? 0} 张过期且未发送的图片`;
}
async function loadDiagnostics() {
	const result = await request<ChatDiagnostics>("/admin/diagnostics");
	diagnostics = result;
	return result;
}
function selectTab(value: typeof tab) {
	tab = value;
	if (value === "records") recordsOpened = true;
	if (value === "bans" || value === "data") void loadSection(value);
}
async function loadSection(section: "bans" | "data") {
	if (loadedSections.has(section) || sectionLoading[section]) return;
	sectionLoading[section] = true;
	error = "";
	try {
		if (section === "bans") await Promise.all([loadBans(), search()]);
		else {
			const [data, check] = await Promise.all([
				request<ChatMaintenance>("/admin/maintenance"),
				request<ChatDiagnostics>("/admin/diagnostics"),
			]);
			if (!alive) return;
			stats = data; diagnostics = check;
		}
		loadedSections.add(section);
	} catch (cause) {
		if (alive && tab === section) error = cause instanceof Error ? cause.message : "暂时无法读取，请重试";
	} finally { if (alive) sectionLoading[section] = false; }
}
onMount(() => {
	void request<{ settings: RoomSettings }>("/admin/settings")
		.then((room) => {
			if (alive) {
				settings = room.settings;
			}
		})
		.catch((cause) => {
			if (!controller.signal.aborted) error = cause.message;
		})
		.finally(() => (loading = false));
	dialog.showModal();
	return () => {
		alive = false;
		controller.abort();
		dialog.close();
	};
});
</script>

<dialog bind:this={dialog} class="room-settings" aria-labelledby="tea-settings-title" onclose={onclose} oncancel={(event) => { if (locked) event.preventDefault(); }}>
	<div class="settings-shell">
		<header><div><h2 id="tea-settings-title">茶室设置</h2><p>站长后台 · 公告、茶友与聊天管理</p></div><div class="header-actions"><button type="button" disabled={locked} onclick={() => openChatProfile(selfId)}>我的设置</button><button class="close" type="button" aria-label="关闭茶室设置" disabled={locked} onclick={() => dialog.close()}>×</button></div></header>
		<div class="tabs" aria-label="设置分类">{#each categories as category}<button type="button" class:active={tab === category.value} aria-pressed={tab === category.value} disabled={locked} onclick={() => selectTab(category.value)}>{category.label}</button>{/each}</div>
		{#if !managing}{#if error}<p class="feedback error" role="alert">{error}</p>{/if}{#if notice}<p class="feedback" role="status">{notice}</p>{/if}{/if}
		<div class="settings-content" class:manager-content={managing} aria-busy={locked || (!managing && currentLoading)}>
			{#if recordsOpened}<div class="record-panel" hidden={tab !== "records"}><ChatRecordManager {apiBase} embedded active={tab === "records"} onclose={() => dialog.close()} ondeleted={onrecordsdeleted} onremoved={onrecordsremoved} onbusychange={(value) => managerBusy = value} /></div>{/if}
			{#if tab === "members"}<ChatMemberManager {apiBase} embedded onclose={() => dialog.close()} onupdated={onprofile} ondeleted={onuserdeleted} onbusychange={(value) => managerBusy = value} />
			{:else if tab === "reviewer"}<ChatMatrixReviewer {request} onbusychange={(value) => managerBusy = value} />
			{:else if tab !== "records"}
			{#if currentLoading}<p class="empty">正在读取茶室设置…</p>{:else if tab === "rules"}
				<form onsubmit={(event) => { event.preventDefault(); void action(saveSettings); }}><fieldset disabled={busy}><legend>发言与图片</legend>
					<div class="toggle"><span>允许游客发言<small>关闭后仅注册成员和站长可以发言</small></span><ChatSwitch bind:checked={settings.guestCanSpeak} label="允许游客发言" /></div>
					<div class="toggle"><span>全员禁言<small>开启后只有站长可以发言</small></span><ChatSwitch bind:checked={settings.allMuted} label="全员禁言" /></div>
					<label class="toggle"><span>发送间隔<small>0 表示不额外限制，站长不受此项影响</small></span><span class="unit-input"><input type="number" min="0" max="300" bind:value={settings.sendIntervalSeconds} required />秒</span></label>
					<div class="toggle"><span>允许发送图片</span><ChatSwitch bind:checked={settings.imageUploads} label="允许发送图片" /></div>
					<div class="toggle"><span>允许短语音<small>最长 60 秒，每人每 10 分钟 3 段；语音不经过文字审核。</small></span><ChatSwitch bind:checked={settings.voiceMessages} label="允许短语音" /></div>
					<div class="toggle"><span>单张图片上限<small>浏览器与服务端都会检查原图大小</small></span><ChatSelect bind:value={settings.maxImageKB} options={imageLimits} label="单张图片上限" compact disabled={busy} /></div>
				</fieldset>
				<fieldset disabled={busy}><legend>小爱机器人</legend>
					<div class="toggle"><span>小爱主模型<small>服务端默认可使用 OpenAI 兼容接口</small></span><ChatSelect bind:value={settings.xiaoaiModel} options={xiaoaiModels} label="小爱主模型" compact disabled={busy} /></div>
					{#if settings.xiaoaiModel === "default"}
						<label class="toggle"><span>OpenAI 兼容接口地址<small>填写服务器已配置密钥的 HTTPS API 前缀，留空用服务端默认地址</small></span><input type="url" maxlength="512" placeholder="https://api.openai.com/v1" bind:value={settings.xiaoaiOpenAIBaseURL} spellcheck={false} disabled={busy} /></label>
						<label class="toggle"><span>OpenAI 兼容模型 ID<small>留空时使用服务端配置的模型</small></span><input type="text" maxlength="128" bind:value={settings.xiaoaiOpenAIModel} spellcheck={false} /></label>
					{/if}
					<div class="toggle"><span>小爱思考强度<small>默认低档，按厂商支持的档位执行</small></span><ChatSelect bind:value={settings.xiaoaiReasoningEffort} options={xiaoaiReasoningEfforts} label="小爱思考强度" compact disabled={busy} /></div>
					<div class="toggle"><span>小爱备用模型<small>主模型失败时自动切换到 DeepSeek</small></span><ChatSelect bind:value={settings.xiaoaiFallbackModel} options={xiaoaiFallbackModels} label="小爱备用模型" compact disabled={busy} /></div>
					<div class="toggle"><span>谁可以和小爱聊天<small>在消息里 @小爱 或 @xiaoai 才会触发回复</small></span><ChatSelect bind:value={settings.xiaoaiChatScope} options={xiaoaiChatScopes} label="谁可以和小爱聊天" compact disabled={busy} /></div>
					<div class="toggle"><span>谁可以请小爱总结<small>发送「@小爱 总结过去 24 小时」</small></span><ChatSelect bind:value={settings.xiaoaiSummaryScope} options={xiaoaiSummaryScopes} label="谁可以请小爱总结" compact disabled={busy} /></div>
					<label class="toggle"><span>每人每分钟可唤起次数<small>聊天和总结共用这个次数</small></span><span class="unit-input"><input type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" bind:value={settings.xiaoaiCallsPerMinute} required />次</span></label>
				</fieldset><button class="primary" type="submit" disabled={busy}>保存聊天规则</button></form>
			{:else if tab === "announcement"}
				<form class="announcement-form" onsubmit={(event) => { event.preventDefault(); void action(saveSettings); }}>
					<div class="announcement-layout">
						<fieldset disabled={busy}>
							<legend>编辑群公告</legend>
							<div class="toggle"><span>显示群公告<small>关闭后隐藏卡片，已编辑的内容仍会保留</small></span><ChatSwitch bind:checked={settings.announcementEnabled} label="显示群公告" /></div>
							<label class="announcement-label" for="tea-announcement-content">公告内容<span>{settings.announcement.length}/1000</span></label>
							<textarea id="tea-announcement-content" bind:value={settings.announcement} maxlength="1000" rows="8" placeholder="写下想告诉茶友的话…" aria-describedby="tea-announcement-hint"></textarea>
							<p class="hint" id="tea-announcement-hint">支持换行，空一行可分段。留空时隐藏公告卡片。</p>
						</fieldset>
						<div class="announcement-preview"><h3>卡片预览</h3>{#if settings.announcementEnabled && announcementParagraphs.length}<ChatAnnouncementCard paragraphs={announcementParagraphs} />{:else}<p class="preview-empty">{settings.announcementEnabled ? "写点内容，看看公告的样子。" : "群公告已关闭，保存后将隐藏卡片。"}</p>{/if}</div>
					</div>
					<button class="primary" type="submit" disabled={busy}>{busy ? "保存中…" : "保存群公告"}</button>
				</form>
			{:else if tab === "bans"}
				<form class="ban-form" onsubmit={(event) => { event.preventDefault(); void action(() => updateBan()); }}><fieldset disabled={busy}><legend>设置禁言</legend>
					<div class="search"><label>查找茶友<input type="search" bind:value={query} maxlength="40" placeholder="输入昵称，可区分同名身份" /></label><button type="button" onclick={() => void action(search)}>查找</button></div>
					<div class="field"><span>选择身份</span><ChatSelect bind:value={target} options={memberOptions} label="选择身份" placeholder={candidates.length ? "请选择茶友" : "没有可选择的茶友"} disabled={busy || !candidates.length} /></div>
					<div class="field"><span>禁言时长</span><ChatSelect bind:value={duration} options={banDurations} label="禁言时长" disabled={busy} /></div>
					<label>原因（选填）<input bind:value={reason} maxlength="120" placeholder="向对方说明禁言原因" /></label>
				</fieldset><button type="submit" class="primary" disabled={busy || !target}>确认禁言</button></form>
				<div class="list-heading"><h3>当前禁言名单 <span>{banTotal}</span></h3><button type="button" disabled={busy} onclick={() => void action(() => loadBans())}>刷新</button></div>
				{#if !bans.length}<p class="empty small">此刻没有被禁言的茶友。</p>{:else}<ul class="ban-list">{#each bans as person (person.id)}<li><ChatAvatar {person} small round linked /><div><strong><ChatName {person} /></strong><p>{person.bannedUntil === Number.MAX_SAFE_INTEGER ? "永久禁言" : `至 ${date(person.bannedUntil)}`}</p>{#if person.reason}<p>{person.reason}</p>{/if}</div><button type="button" disabled={busy} onclick={() => void action(() => updateBan(person.id, 0))}>解除禁言</button></li>{/each}</ul>{/if}
				<div class="pagination"><span>第 {banPage + 1} 页</span><button type="button" disabled={busy || banPage === 0} onclick={() => void action(() => loadBans(banPage - 1))}>上一页</button><button type="button" disabled={busy || !banMore} onclick={() => void action(() => loadBans(banPage + 1))}>下一页</button></div>
			{:else}
				{#if stats}<div class="stats"><div><strong>{stats.members}</strong><span>茶友</span></div><div><strong>{stats.messages}</strong><span>聊天记录</span></div><div><strong>{bytes(stats.imageBytes)}</strong><span>{stats.images} 张图片</span></div><div><strong>{bytes(stats.unusedBytes)}</strong><span>{stats.unusedImages} 张未发送图片</span></div></div>{/if}
				<form onsubmit={(event) => { event.preventDefault(); void action(saveSettings); }}><fieldset disabled={busy}><legend>清理与自动备份</legend>
					<label class="toggle"><span>清理未发送图片的保留期<small>只处理超过期限且从未用于消息的上传图片</small></span><span class="unit-input"><input type="number" min="1" max="90" bind:value={settings.unusedImageDays} required />天</span></label>
					<div class="toggle"><span>启用自动备份</span><ChatSwitch bind:checked={settings.backupEnabled} label="启用自动备份" /></div>
					<label class="toggle"><span>备份间隔</span><span class="unit-input"><input type="number" min="1" max="168" bind:value={settings.backupIntervalHours} required />小时</span></label>
					<label class="toggle"><span>保留最近备份</span><span class="unit-input"><input type="number" min="1" max="30" bind:value={settings.backupKeep} required />份</span></label>
				</fieldset><button class="primary" type="submit" disabled={busy}>保存维护设置</button></form>
				<div class="maintenance-actions"><button type="button" disabled={busy} onclick={() => void action(() => maintenance("cleanup"))}>按已保存期限清理</button><button type="button" class="primary" disabled={busy || stats?.busy} onclick={() => void action(() => maintenance("backup"))}>立即备份</button><button type="button" disabled={busy} onclick={() => void action(async () => { stats = await request<ChatMaintenance>("/admin/maintenance"); })}>刷新统计</button></div>
				<div class="diagnostics-heading"><div><h3>服务诊断</h3><p class="hint">检查数据库、表结构、图片目录、维护任务和可选服务。</p></div><button type="button" disabled={busy} onclick={() => void action(loadDiagnostics)}>重新检查</button></div>
				{#if diagnostics}<div class="diagnostics-list">{#each diagnostics.checks as check (check.id)}<div class="diagnostic-row"><span class:ok={check.status === "ok"} class:warning={check.status === "warning"} class:error={check.status === "error"}>{check.status === "ok" ? "正常" : check.status === "warning" ? "提醒" : "错误"}</span><strong>{check.id === "database" ? "数据库" : check.id === "schema" ? "数据结构" : check.id === "images" ? "图片目录" : check.id === "maintenance" ? "维护任务" : check.id === "moderation" ? "AI 审核" : check.id === "mention-mail" ? "提及邮件" : check.id}</strong><small>{typeof check.detail === "string" ? check.detail : check.detail?.lastError || (check.detail?.ready === false ? "当前不可用" : "检查通过")}</small></div>{/each}</div>{/if}
				<p class="hint">备份包含数据库、私有身份资料及上传图片，仅站长可下载。删除当前用户或消息不会改写已经生成的历史备份。</p>
				{#if stats?.lastError}<p class="feedback error">{stats.lastError}</p>{/if}
				<div class="list-heading"><h3>备份记录</h3>{#if stats?.busy}<span class="hint">正在维护，请稍后刷新</span>{/if}</div>
				{#if !stats?.backups.length}<p class="empty small">还没有生成备份。</p>{:else}<ul class="backup-list">{#each stats.backups as backup (backup.id)}<li><div><strong>{date(backup.createdAt)}</strong><span>{bytes(backup.bytes)} · 数据库与图片</span></div><a href={`${apiBase}/admin/backups/${backup.id}/`} download>下载</a></li>{/each}</ul>{/if}
			{/if}
			{/if}
		</div>
	</div>
</dialog>

<style>
	.record-panel { display: contents; }
	.record-panel[hidden] { display: none; }
	.room-settings { --settings-ink: #465570; --settings-muted: #7a7d91; --settings-line: #ead7d980; --settings-soft: #f6e9ee80; width: min(1040px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; margin: auto; border: 2px solid #ffffffe6; border-radius: 22px; background: var(--card-bg); color: var(--settings-ink); box-shadow: 0 20px 80px #283b5a38; }
	.room-settings::backdrop { background: #27334e66; backdrop-filter: blur(5px); }
	.settings-shell { display: flex; flex-direction: column; height: min(760px, calc(100dvh - 36px)); }
	header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 22px 24px 16px; }
	h2 { margin: 0; font-size: 20px; font-weight: 650; }
	header p { margin: 5px 0 0; color: var(--settings-muted); font-size: 12px; }
	.header-actions { display: flex; gap: 8px; align-items: center; }
	button, input, textarea { font: inherit; }
	button, .backup-list a { cursor: pointer; min-height: 36px; border-radius: 999px; padding: 8px 13px; font-size: 12px; background: var(--settings-soft); color: var(--settings-ink); }
	.close { background: transparent; font-size: 26px; padding: 0; width: 36px; line-height: 1; }
	button:disabled { opacity: .45; cursor: not-allowed; }
	.primary { background: #dcecff; color: #456e9d; }
	button:focus-visible, input:focus-visible, textarea:focus-visible, a:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	.tabs { display: flex; gap: 8px; padding: 0 24px 16px; border-bottom: 1px solid var(--settings-line); overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
	.tabs::-webkit-scrollbar { display: none; }
	.tabs button { flex-shrink: 0; white-space: nowrap; background: transparent; color: var(--settings-muted); }
	.tabs button.active { background: var(--settings-soft); color: var(--settings-ink); }
	.settings-content { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 24px; scrollbar-width: thin; }
	.settings-content.manager-content { display: flex; padding: 0; overflow: hidden; }
	fieldset { padding: 0; margin: 0 0 20px; border: 0; min-width: 0; }
	legend, h3 { font-size: 13px; font-weight: 600; margin: 0 0 12px; }
	.toggle { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-block: 12px; font-size: 13px; border-bottom: 1px solid var(--settings-line); }
	small { display: block; color: var(--settings-muted); font-size: 11px; line-height: 1.7; margin-top: 4px; }
	.unit-input { display: flex; align-items: center; flex-shrink: 0; gap: 7px; font-size: 11px; }
	.unit-input input { width: 75px; }
	input { min-width: 0; padding: 8px 10px; border: 1px solid var(--settings-line); border-radius: 9px; background: var(--card-bg); color: var(--settings-ink); font-size: 12px; }
	input[type=number] { appearance: textfield; }
	input[type=number]::-webkit-inner-spin-button, input[type=number]::-webkit-outer-spin-button { margin: 0; appearance: none; }
	.ban-form > fieldset > label { display: block; margin-bottom: 12px; font-size: 12px; }
	.ban-form label input { display: block; width: 100%; margin-top: 6px; }
	.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; font-size: 12px; }
	.search { display: flex; gap: 8px; align-items: flex-end; }
	.search label { flex: 1; min-width: 0; }
	.search input { display: block; width: 100%; margin-top: 6px; }
	.search button { margin-bottom: 12px; }
	.list-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 28px 0 10px; }
	.list-heading h3 { margin: 0; }
	.list-heading h3 > span { color: var(--settings-muted); font-size: 11px; }
	.ban-list, .backup-list { list-style: none; padding: 0; margin: 0; }
	.ban-list li, .backup-list li { display: flex; align-items: center; gap: 10px; padding: 14px 0; border-bottom: 1px solid var(--settings-line); }
	.ban-list li > div, .backup-list li > div { flex: 1; min-width: 0; }
	.ban-list strong, .backup-list strong { font-size: 12px; }
	.ban-list p, .backup-list span { display: block; margin: 5px 0 0; color: var(--settings-muted); font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; }
	.ban-list li > button { flex-shrink: 0; }
	.pagination { display: flex; align-items: center; gap: 8px; padding-top: 16px; font-size: 11px; color: var(--settings-muted); }
	.pagination > span { margin-right: auto; }
	.stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 28px; }
	.stats > div { display: flex; flex-direction: column; gap: 6px; padding: 16px; border: 1px solid var(--settings-line); border-radius: 14px; background: var(--settings-soft); }
	.stats strong { font-size: 20px; font-weight: 600; }
	.stats span { font-size: 11px; color: var(--settings-muted); }
	.maintenance-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
	.diagnostics-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin: 28px 0 8px; }
	.diagnostics-heading h3 { margin: 0; }
	.diagnostics-heading .hint { margin: 4px 0 0; }
	.diagnostics-list { border: 1px solid var(--settings-line); border-radius: 12px; overflow: hidden; }
	.diagnostic-row { display: grid; grid-template-columns: 44px 76px minmax(0, 1fr); align-items: center; gap: 8px; padding: 9px 11px; border-bottom: 1px solid var(--settings-line); font-size: 11px; }
	.diagnostic-row:last-child { border-bottom: 0; }
	.diagnostic-row > span { text-align: center; padding: 3px 4px; border-radius: 999px; color: #a36b1c; background: #f8ebc8; font-size: 10px; }
	.diagnostic-row > span.ok { color: #32795f; background: #dff3e9; }
	.diagnostic-row > span.error { color: #a63e58; background: #f8dfe5; }
	.diagnostic-row small { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.hint { color: var(--settings-muted); font-size: 11px; line-height: 1.8; }
	.announcement-layout { display: grid; grid-template-columns: minmax(0, 1fr) 254px; gap: 32px; align-items: start; }
	.announcement-label { display: flex; align-items: center; justify-content: space-between; margin: 20px 0 10px; font-size: 13px; }
	.announcement-label span { color: var(--settings-muted); font-size: 11px; }
	.announcement-form textarea { display: block; box-sizing: border-box; width: 100%; min-height: 200px; max-height: 360px; resize: vertical; padding: 14px 16px; border: 1px solid var(--settings-line); border-radius: 16px; background: var(--settings-soft); color: var(--settings-ink); font-size: 13px; line-height: 1.85; }
	.announcement-form textarea::placeholder { color: var(--settings-muted); }
	.announcement-preview { min-width: 0; }
	.announcement-preview h3 { margin-bottom: 16px; color: var(--settings-muted); font-size: 12px; }
	.preview-empty { margin: 0; padding: 24px 16px; border: 1px dashed var(--settings-line); border-radius: 16px; color: var(--settings-muted); font-size: 12px; line-height: 1.8; }
	.feedback { margin: 0; padding: 8px 24px; font-size: 12px; color: #459c7c; }
	.feedback.error { color: #bc536d; }
	.empty { padding: 64px 16px; text-align: center; color: var(--settings-muted); font-size: 12px; }
	.empty.small { padding: 24px 12px; }
	:global(.dark) .room-settings { --settings-ink: #dedcec; --settings-muted: #aaa8ba; --settings-line: #d9b9d030; --settings-soft: #d0a8c013; border-color: #c6d5ef35; }
	:global(.dark) .primary { background: #3b547a; color: #d2e5ff; }
	@media (max-width: 700px) { .announcement-layout { grid-template-columns: minmax(0, 1fr); gap: 0; } .announcement-preview { margin-bottom: 20px; max-width: 288px; } }
	@media (max-width: 520px) {
		.room-settings { width: calc(100vw - 16px); max-height: calc(100dvh - 16px); border-radius: 18px; }
		.settings-shell { height: min(760px, calc(100dvh - 20px)); }
		header { padding: 18px 16px 14px; }
		.header-actions { gap: 4px; }
		.header-actions button:first-child { padding-inline: 9px; }
		.tabs { padding: 0 16px 14px; gap: 4px; }
		.tabs button { flex: 0 0 auto; padding-inline: 10px; font-size: 11px; }
		.settings-content { padding: 18px 16px; }
		.toggle { gap: 10px; font-size: 12px; }
		button, input { min-height: 44px; }
		.feedback { padding-inline: 16px; }
	}
</style>
