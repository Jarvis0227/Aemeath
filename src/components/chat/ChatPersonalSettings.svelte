<script lang="ts">
import { onMount } from "svelte";
import type { ChatPreferences } from "@/types/chat";
import {
	defaultChatPreferences,
	playChatSound,
	unlockChatSound,
} from "@/utils/chat-preferences";
import ChatSelect from "./ChatSelect.svelte";
import ChatSwitch from "./ChatSwitch.svelte";
import ChatTimeInput from "./ChatTimeInput.svelte";
import ChatBlockList from "./ChatBlockList.svelte";

let { apiBase }: { apiBase: string } = $props();
let preferences = $state<ChatPreferences>({ ...defaultChatPreferences });
let loading = $state(true);
let saving = $state(false);
let error = $state("");
let notice = $state("");
const controller = new AbortController();
const fontSizes = [12, 13, 14, 15, 16, 17, 18].map((size) => ({
	value: size,
	label: `${size} px`,
}));
const densities = [
	{ value: "comfortable" as const, label: "宽松" },
	{ value: "compact" as const, label: "紧凑" },
];
async function request(body?: ChatPreferences) {
	const response = await fetch(`${apiBase}/preferences/`, {
		method: body ? "POST" : "GET",
		credentials: "same-origin",
		signal: controller.signal,
		headers: body ? { "Content-Type": "application/json" } : undefined,
		body: body ? JSON.stringify(body) : undefined,
	});
	const result = await response.json();
	if (!response.ok) throw new Error(result.error || "无法读取个人设置");
	return result.preferences as ChatPreferences;
}
async function save() {
	saving = true;
	error = "";
	notice = "";
	try {
		if (preferences.browserNotifications) {
			if (!("Notification" in window)) throw new Error("当前浏览器不支持通知");
			if (Notification.permission !== "granted") {
				const permission = await Notification.requestPermission();
				if (permission !== "granted") {
					preferences = { ...preferences, browserNotifications: false };
					throw new Error("浏览器没有允许通知，请在网站权限中开启后重试");
				}
			}
		}
		preferences = await request(preferences);
		window.dispatchEvent(
			new CustomEvent("tingyu:preferences", { detail: preferences }),
		);
		notice = "个人设置已保存并生效";
	} catch (cause) {
		if (!controller.signal.aborted) error = (cause as Error).message;
	} finally {
		saving = false;
	}
}
onMount(() => {
	void request()
		.then((value) => (preferences = value))
		.catch((cause) => {
			if (!controller.signal.aborted) error = cause.message;
		})
		.finally(() => (loading = false));
	return () => controller.abort();
});
</script>

<details class="personal-settings">
	<summary><span>个人设置</span><small>通知与阅读偏好</small><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg></summary>
	{#if loading}<p class="hint">正在读取设置…</p>{:else}<form onsubmit={(event) => { event.preventDefault(); void save(); }}>
		<fieldset disabled={saving}>
			<legend>通知提醒</legend>
			<div class="setting-row"><span>@ 我的邮件提醒</span><ChatSwitch bind:checked={preferences.mentionEmail} label="@ 我的邮件提醒" /></div>
			<div class="setting-row"><span>新消息提示音</span><ChatSwitch bind:checked={preferences.messageSound} label="新消息提示音" /></div>
			<div class="setting-row"><span>有人拍我时提示音</span><ChatSwitch bind:checked={preferences.pokeSound} label="有人拍我时提示音" /></div>
			<div class="setting-row"><span>浏览器通知<small>页面切到后台时，仅提醒 @ 你或回复你的消息</small></span><ChatSwitch bind:checked={preferences.browserNotifications} label="浏览器通知" /></div>
			<div class="setting-row sound-row"><button class="text-button" type="button" onclick={() => { unlockChatSound(); setTimeout(() => playChatSound(), 80); }}>试听提示音</button></div>
			<div class="setting-row"><span>开启免打扰</span><ChatSwitch bind:checked={preferences.quietEnabled} label="开启免打扰" /></div>
			{#if preferences.quietEnabled}
				<div class="time-row"><div class="time-field"><span>开始时间</span><ChatTimeInput bind:value={preferences.quietStart} label="免打扰开始时间" disabled={saving} /></div><span class="range-separator">至</span><div class="time-field"><span>结束时间</span><ChatTimeInput bind:value={preferences.quietEnd} label="免打扰结束时间" disabled={saving} /></div></div>
				<p class="hint">按北京时间计算，期间不发送邮件和声音提醒，消息照常接收。</p>
			{/if}
		</fieldset>
		<fieldset disabled={saving}>
			<legend>阅读偏好</legend>
			<div class="setting-row"><span>聊天字号</span><ChatSelect bind:value={preferences.fontSize} options={fontSizes} label="聊天字号" compact disabled={saving} /></div>
			<div class="setting-row"><span>消息间距</span><ChatSelect bind:value={preferences.density} options={densities} label="消息间距" compact disabled={saving} /></div>
			<div class="setting-row"><span>自动加载聊天图片</span><ChatSwitch bind:checked={preferences.autoLoadImages} label="自动加载聊天图片" /></div>
			<p class="hint">关闭后，聊天图片先显示尺寸占位，点击单张图片即可加载。设置仅用于听雨茶室。</p>
		</fieldset>
		{#if error}<p class="feedback error" role="alert">{error}</p>{/if}{#if notice}<p class="feedback notice" role="status">{notice}</p>{/if}
		<button class="save" type="submit" disabled={saving}>{saving ? "保存中…" : "保存个人设置"}</button>
	</form>{/if}
</details>
<ChatBlockList {apiBase} />

<style>
	.personal-settings { --personal-line: var(--profile-line, #ead7d980); margin: 24px 0; overflow: visible; border: 1px solid var(--personal-line); border-radius: 16px; background: color-mix(in srgb, var(--card-bg) 92%, #eef4fd); color: var(--profile-ink, var(--deep-text)); }
	summary { display: flex; align-items: center; gap: 9px; min-height: 48px; padding: 0 16px; cursor: pointer; list-style: none; font-size: 13px; font-weight: 650; }summary::-webkit-details-marker { display: none; }summary > small { color: var(--profile-muted, #808397); font-size: 11px; font-weight: 400; }summary > svg { width: 14px; height: 14px; margin-left: auto; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; transition: transform .18s; }details[open] summary > svg { transform: rotate(180deg); }
	form { padding: 2px 16px 16px; }fieldset { padding: 0; margin: 12px 0 18px; border: 0; min-width: 0; }legend { width: 100%; padding-bottom: 7px; border-bottom: 1px solid var(--personal-line); font-size: 11px; font-weight: 650; color: var(--profile-muted, #777c91); }
	.setting-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 44px; padding: 6px 0; border-bottom: 1px solid color-mix(in srgb, var(--personal-line) 70%, transparent); font-size: 12px; }.sound-row { min-height: 34px; justify-content: flex-start; }.text-button { min-height: 32px; padding: 3px 0; border: 0; color: #6588b2; background: transparent; font: inherit; font-size: 11px; cursor: pointer; }
	.time-row { display: flex; align-items: flex-end; gap: 9px; padding-top: 12px; }.time-field { display: flex; flex-direction: column; gap: 6px; color: var(--profile-muted, #808397); font-size: 10px; }.range-separator { padding-bottom: 10px; color: var(--profile-muted, #808397); font-size: 11px; }
	.save { min-height: 38px; padding: 8px 15px; border: 0; border-radius: 999px; color: #456e9d; background: #e2edfb; font: inherit; font-size: 11px; cursor: pointer; }.save:disabled { opacity: .5; cursor: not-allowed; }.hint { margin: 8px 0; color: var(--profile-muted, #808397); font-size: 10px; line-height: 1.8; }.feedback { font-size: 11px; line-height: 1.7; }.feedback.error { color: #bc536d; }.feedback.notice { color: #459c7c; }
	button:focus-visible, summary:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	:global(.dark) .save { color: #d2e5ff; background: #3b547a; }
	@media (max-width: 520px) { .personal-settings { padding: 0; }.time-row { flex-wrap: wrap; gap: 7px; }.time-field { flex: 1; min-width: 0; }form { padding-inline: 12px; }summary { padding-inline: 12px; } }
</style>
