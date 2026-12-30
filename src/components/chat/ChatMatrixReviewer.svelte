<script lang="ts">
import { onMount } from "svelte";
import ChatConfirmDialog from "./ChatConfirmDialog.svelte";
import ChatSelect from "./ChatSelect.svelte";
import ChatSwitch from "./ChatSwitch.svelte";

type Mode = "off" | "observe" | "enforce";
type Provider = "openai" | "jev";
type Profile = { endpoint: string; model: string };
type Settings = {
	mode: Mode;
	reviewAdmins: boolean;
	roomId: string;
	provider: Provider;
	profiles: Record<Provider, Profile>;
	rules: string[];
	thresholds: Record<string, { review: number; auto: number }>;
	timeoutSeconds: number;
	revision: number;
};
type ReviewRecord = {
	eventId: string;
	sender: string;
	excerpt: string;
	originalBody?: string;
	state: "review" | "redacted" | "dismissed" | "failed";
	updated: number;
	occurredAt: number;
	redactionMethod: "automatic" | "manual" | "legacy" | null;
	violationCount: number;
	categories: string[];
	score: number | null;
};
type ReviewerStatus = {
	settings: Settings;
	rules: Record<string, string>;
	homeserver: string;
	scorerReady: boolean;
	matrixTokenSet: boolean;
	keysSet: Record<Provider, boolean>;
	connection: { botId: string; joined: boolean; canRedact: boolean };
	lastSync: number;
	lastError: string;
	lastReviewError: string;
	lastNoticeError?: string;
	pending: number;
	records: ReviewRecord[];
};
type Decision = { scores: Record<string, number>; matched: string[]; autoMatched: string[]; categories: string[]; wouldRedact: boolean };

let { request, onbusychange }: {
	request: <T>(path: string, body?: object) => Promise<T>;
	onbusychange: (value: boolean) => void;
} = $props();
const base = "/admin/reviewer";
const modes: { value: Mode; label: string }[] = [
	{ value: "off", label: "关闭" },
	{ value: "observe", label: "只观察" },
	{ value: "enforce", label: "高置信违规自动撤回" },
];
const providers: { value: Provider; label: string }[] = [
	{ value: "openai", label: "OpenAI 兼容 · 默认硅基流动" },
	{ value: "jev", label: "Jev · TypeSafe System One" },
];
const states = { review: "待复核", redacted: "已撤回", dismissed: "已放行", failed: "处理失败" };
const date = (value: number) => new Date(value).toLocaleString("zh-CN", { hour12: false });
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
let snapshot = $state<ReviewerStatus>();
let draft = $state<Settings>();
let matrixToken = $state("");
let apiKey = $state("");
let testText = $state("");
let decision = $state<Decision>();
let confirm = $state<ReviewRecord>();
let busy = $state(false);
let notice = $state("");
let error = $state("");
let alive = true;

function readSettings(result: ReviewerStatus) {
	snapshot = result;
	draft = { ...result.settings, profiles: {
		openai: { ...result.settings.profiles.openai }, jev: { ...result.settings.profiles.jev },
	}, rules: [...result.settings.rules], thresholds: Object.fromEntries(
		Object.entries(result.settings.thresholds).map(([rule, limits]) => [rule, { ...limits }]),
	) };
	apiKey = "";
	matrixToken = "";
}

async function action(run: () => Promise<void>) {
	if (busy) return;
	busy = true;
	onbusychange(true);
	error = "";
	notice = "";
	try { await run(); }
	catch (cause) { if (alive) error = cause instanceof Error ? cause.message : "审核员暂时不可用"; }
	finally {
		busy = false;
		if (alive) onbusychange(false);
	}
}

async function load() {
	const result = await request<ReviewerStatus>(base);
	if (alive) readSettings(result);
}

async function save() {
	if (!draft) return;
	const { profiles, ...values } = $state.snapshot(draft);
	const result = await request<ReviewerStatus>(`${base}/settings`, {
		...values, ...profiles[values.provider], apiKey, matrixToken,
	});
	if (alive) {
		readSettings(result);
		decision = undefined;
		notice = "审核员设置已保存";
	}
}

async function probe() {
	const result = await request<ReviewerStatus>(`${base}/connection`, {});
	if (alive) { snapshot = result; notice = "已确认审核员的 Matrix 身份和房间权限"; }
}

async function test() {
	decision = undefined;
	const result = await request<Decision>(`${base}/test`, { text: testText });
	if (alive) decision = result;
}

async function resolve(record: ReviewRecord, resolution: "redact" | "dismiss") {
	const result = await request<ReviewerStatus>(`${base}/resolve`, { eventId: record.eventId, action: resolution });
	if (alive) {
		snapshot = result;
		confirm = undefined;
		notice = resolution === "redact" ? "Matrix 已确认撤回" : "已标记为放行";
	}
}

onMount(() => {
	void action(load);
	let refreshing = false;
	const timer = setInterval(async () => {
		if (!snapshot || busy || confirm || refreshing || document.hidden) return;
		refreshing = true;
		const previous = snapshot;
		try {
			const result = await request<ReviewerStatus>(base);
			if (alive && !busy && !confirm && snapshot === previous) snapshot = result;
		} catch {
			// Keep the last result and let the next refresh retry.
		} finally {
			refreshing = false;
		}
	}, 10000);
	return () => {
		alive = false;
		clearInterval(timer);
		onbusychange(false);
	};
});
</script>

{#if notice}<p class="notice" role="status">{notice}</p>{/if}
{#if error && !confirm}<p class="error" role="alert">{error}</p>{/if}
{#if snapshot && draft}
	<div class="reviewer-grid">
		<form class="panel settings" onsubmit={(event) => { event.preventDefault(); void action(save); }}>
			<fieldset disabled={busy}>
				<legend>房间审核</legend>
				<div class="field"><span>审核模式</span><ChatSelect bind:value={draft.mode} options={modes} label="审核模式" disabled={busy} /></div>
				<p class="hint">只观察会记录达到阈值的消息。自动撤回只处理开启后发出的高置信违规文字，其他命中进入复核。新消息正文会提交给所选审核接口。</p>
				<div class="admin-review"><span>审核 Matrix 管理员</span><ChatSwitch bind:checked={draft.reviewAdmins} label="审核 Matrix 管理员" disabled={busy} /></div>
				<p class="hint">关闭后跳过房间所有者及权限等级达到 100 的发送者，按实际 Matrix 账号识别。</p>
				<label class="field">Matrix 房间 ID<input bind:value={draft.roomId} maxlength="255" placeholder="!房间ID" readonly={Boolean(snapshot.homeserver && snapshot.settings.roomId)} /></label>
				<label class="field">审核员 Matrix Access Token<input type="password" bind:value={matrixToken} maxlength="2048" autocomplete="new-password" placeholder={snapshot.matrixTokenSet ? "已配置，留空保留" : "粘贴专用审核员账号的令牌"} /></label>
			</fieldset>
			<fieldset disabled={busy}>
				<legend>审核接口</legend>
				<div class="field"><span>调用协议</span><ChatSelect bind:value={draft.provider} options={providers} label="调用协议" disabled={busy} onValueChange={() => { apiKey = ""; }} /></div>
				<label class="field">接口地址<input type="url" bind:value={draft.profiles[draft.provider].endpoint} maxlength="500" required /></label>
				<label class="field">模型名称<input bind:value={draft.profiles[draft.provider].model} maxlength="160" required /></label>
				<label class="field">API Key<input type="password" bind:value={apiKey} maxlength="512" autocomplete="new-password" placeholder={snapshot.keysSet[draft.provider] ? "已配置，留空保留" : "粘贴当前协议的 API Key"} /></label>
				<p class="hint">两种协议分别保存接口、模型和密钥。试审使用已保存的配置。</p>
			</fieldset>
			<fieldset disabled={busy}>
				<legend>审核规则</legend>
				<p class="hint">每条规则独立判断。分数达到复核阈值时进入复核，达到自动撤回阈值时可自动撤回。</p>
				<div class="rules">{#each Object.entries(snapshot.rules) as [id, label] (id)}
					<div class="rule">
						<label class="rule-toggle"><input type="checkbox" bind:group={draft.rules} value={id} />{label}</label>
						<label class="field">复核阈值<input aria-label={`${label}复核阈值`} type="number" min="0.50" max="0.99" step="0.01" bind:value={draft.thresholds[id].review} required /></label>
						<label class="field">自动撤回阈值<input aria-label={`${label}自动撤回阈值`} type="number" min="0.50" max="0.99" step="0.01" bind:value={draft.thresholds[id].auto} required /></label>
					</div>
				{/each}</div>
				<label class="field timeout">接口超时（秒）<input type="number" min="3" max="15" step="1" bind:value={draft.timeoutSeconds} required /></label>
			</fieldset>
			<button type="submit" class="primary" disabled={busy}>保存审核员设置</button>
		</form>

		<div class="side">
			<section class="panel" aria-label="当前接入状态">
				<h3>当前接入状态</h3>
				<dl>
					<div><dt>Matrix 服务器</dt><dd>{snapshot.homeserver || "茶室尚未接入 Matrix"}</dd></div>
					<div><dt>审核员账号</dt><dd>{snapshot.connection.botId || "待检查"}</dd></div>
					<div><dt>撤回权限</dt><dd>{snapshot.connection.joined ? snapshot.connection.canRedact ? "可撤回他人消息" : "权限不足" : "待检查"}</dd></div>
					<div><dt>模型审核桥接</dt><dd>{snapshot.scorerReady ? "已配置" : "未配置"}</dd></div>
					<div><dt>最近同步</dt><dd>{snapshot.lastSync ? date(snapshot.lastSync) : "尚无"}</dd></div>
					<div><dt>等待 AI 审核</dt><dd>{snapshot.pending} 条</dd></div>
				</dl>
				{#if snapshot.lastError}<p class="error" role="status">{snapshot.lastError}</p>{/if}
				{#if snapshot.lastReviewError}<p class="error" role="status">{snapshot.lastReviewError}</p>{/if}
				{#if snapshot.lastNoticeError}<p class="error" role="status">{snapshot.lastNoticeError}</p>{/if}
				<div class="actions">
					<button type="button" disabled={busy || !snapshot.matrixTokenSet} onclick={() => void action(probe)}>检查连接</button>
					<button type="button" disabled={busy} onclick={() => void action(async () => { snapshot = await request<ReviewerStatus>(base); })}>刷新状态</button>
				</div>
			</section>
			<form class="panel" onsubmit={(event) => { event.preventDefault(); void action(test); }}>
				<h3>审核测试</h3>
				<label class="field">测试正文<textarea bind:value={testText} maxlength="8000" rows="4" required placeholder="输入一段消息，查看命中规则和分数"></textarea></label>
				<button type="submit" disabled={busy || !testText.trim() || !snapshot.keysSet[snapshot.settings.provider]}>开始试审</button>
				{#if decision}
					<div class="decision" role="status">
						<strong>{decision.wouldRedact ? "达到自动撤回阈值" : decision.categories.length ? "进入人工复核" : "通过"}</strong>
						{#each Object.entries(decision.scores) as [id, score] (id)}<span>{snapshot.rules[id]} {percent(score)}（{decision.autoMatched.includes(id) ? "达到撤回阈值" : decision.matched.includes(id) ? "达到复核阈值" : "通过"}）</span>{/each}
					</div>
				{/if}
			</form>
		</div>
	</div>
	<section class="panel records" aria-label="审核记录">
		<div class="record-heading"><h3>审核记录</h3><span>最近 50 条处理记录</span></div>
		{#if !snapshot.records.length}<p class="hint">暂无待复核或处理记录。</p>{/if}
		{#each snapshot.records as record (record.eventId)}
			<div class="record">
				<div>
					<strong>{states[record.state]}</strong><span class="record-time">{date(record.updated)}</span>
					<dl class="record-details">
						<div><dt>{record.state === "redacted" ? "违规用户" : "发件人"}</dt><dd>{record.sender}</dd></div>
						{#if record.state === "redacted"}
							<div><dt>{record.redactionMethod === "automatic" ? "自动撤回理由" : "撤回理由"}</dt><dd>{record.categories.join("、") || (record.redactionMethod === "manual" ? "管理员复核后撤回" : "违反房间规则")}</dd></div>
							<div><dt>置信度</dt><dd>{record.score != null ? percent(record.score) : record.categories.includes("算命招揽") ? "固定规则命中（未调用模型）" : "无模型评分"}</dd></div>
						{:else if record.categories.length}
							<div><dt>命中规则</dt><dd>{record.categories.join("、")}{record.score != null ? ` · ${percent(record.score)}` : ""}</dd></div>
						{/if}
						<div><dt>{record.state === "redacted" ? "违规时间" : "发送时间"}</dt><dd>{record.occurredAt ? date(record.occurredAt) : "未知"}</dd></div>
						{#if record.violationCount !== undefined}
							<div><dt>用户累计违规次数</dt><dd>{record.violationCount} 次</dd></div>
						{/if}
					</dl>
					<p class="identity">{record.eventId}</p>
					{#if record.originalBody || record.excerpt || record.state === "redacted"}
						<details class="original-message">
							<summary>原消息</summary>
							<p class="excerpt">{record.originalBody || record.excerpt || "这条旧记录没有保存原消息。"}</p>
						</details>
					{/if}
				</div>
				{#if record.state === "review" || record.state === "failed"}
					<div class="actions"><button type="button" disabled={busy} onclick={() => void action(() => resolve(record, "dismiss"))}>放行</button><button type="button" class="danger" disabled={busy} onclick={() => { error = ""; confirm = record; }}>撤回</button></div>
				{/if}
			</div>
		{/each}
	</section>
{:else if busy}<p class="hint">正在读取审核员设置…</p>
{:else}<button type="button" onclick={() => void action(load)}>重新读取</button>
{/if}

{#if confirm}
	{@const record = confirm}
	<ChatConfirmDialog title="撤回 Matrix 消息" description="此消息将在 Matrix 房间里撤回，操作无法恢复。" confirmLabel="确认撤回" {busy} {error}
		onconfirm={() => void action(() => resolve(record, "redact"))} oncancel={() => { confirm = undefined; error = ""; }} />
{/if}

<style>
	.reviewer-grid { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 16px; align-items: start; }
	.side { display: grid; gap: 14px; min-width: 0; }
	.panel { padding: 16px; border: 1px solid var(--settings-line); border-radius: 16px; min-width: 0; background: var(--card-bg); }
	h3, legend { margin: 0 0 12px; font-size: 13px; font-weight: 650; }
	fieldset { min-width: 0; border: 0; padding: 0; margin: 0 0 18px; }
	fieldset + fieldset { border-top: 1px solid var(--settings-line); padding-top: 10px; }
	fieldset + fieldset legend { padding-inline-end: 10px; }
	.field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 11px; font-size: 12px; min-width: 0; }
	input:not([type="checkbox"]), textarea { width: 100%; border: 1px solid var(--settings-line); padding: 8px 10px; min-width: 0; border-radius: 9px; background: var(--card-bg); color: var(--settings-ink); font: inherit; }
	textarea { resize: vertical; }
	.rules { display: grid; gap: 8px; margin-bottom: 12px; }
	.rule { display: grid; grid-template-columns: minmax(0, 1fr) repeat(2, minmax(0, 0.85fr)); align-items: end; gap: 8px; }
	.rule .field { margin: 0; font-size: 11px; }
	.rule-toggle { display: flex; align-items: center; align-self: center; gap: 5px; font-size: 12px; }
	.timeout { max-width: 160px; }
	.admin-review { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
	input[type="checkbox"] { accent-color: var(--primary); }
	dl { margin: 0 0 10px; font-size: 12px; }
	dl div { display: flex; justify-content: space-between; gap: 12px; padding-block: 8px; border-bottom: 1px solid var(--settings-line); }
	dt { flex-shrink: 0; color: var(--settings-muted); }
	dd { margin: 0; text-align: right; overflow-wrap: anywhere; }
	button { font: inherit; font-size: 12px; padding: 7px 12px; min-height: 34px; border-radius: 10px; background: var(--settings-soft); color: var(--settings-ink); cursor: pointer; }
	button:disabled { opacity: .48; cursor: not-allowed; }
	button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	.primary { background: var(--primary); color: var(--deep-text); font-weight: 600; }
	.actions { display: flex; gap: 7px; flex-wrap: wrap; }
	.hint, .record-time, .record-heading span, .identity { color: var(--settings-muted); font-size: 11px; line-height: 1.65; }
	.hint { margin: 4px 0 10px; }
	.notice, .error { font-size: 12px; margin: 0 0 10px; overflow-wrap: anywhere; }
	.notice { color: var(--settings-ink); }
	.error, .danger { color: #ad4560; }
	.decision { display: flex; flex-wrap: wrap; gap: 6px 10px; margin-top: 10px; font-size: 11px; }
	.decision strong { flex-basis: 100%; }
	.records { margin-top: 14px; }
	.record-heading, .record { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
	.record { border-top: 1px solid var(--settings-line); padding: 10px 0; font-size: 12px; }
	.record > div:first-child { min-width: 0; }
	.record .actions { flex-shrink: 0; }
	.record-time { margin-inline-start: 8px; }
	.original-message { margin-top: 6px; }
	.original-message summary { cursor: pointer; color: var(--settings-ink); }
	.record-details { margin: 5px 0; }
	.record-details div { justify-content: flex-start; flex-wrap: wrap; gap: 3px 8px; padding: 2px 0; border: 0; }
	.record-details dd { text-align: start; overflow-wrap: anywhere; }
	.identity, .excerpt { margin: 4px 0 0; overflow-wrap: anywhere; white-space: pre-wrap; }
	@media (max-width: 720px) { .reviewer-grid { grid-template-columns: 1fr; } }
	@media (max-width: 430px) { .rule { grid-template-columns: repeat(2, minmax(0, 1fr)); } .rule-toggle { grid-column: 1 / -1; } }
</style>
