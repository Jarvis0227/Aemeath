<script lang="ts">
	import { onMount, tick, type Snippet } from "svelte";
	import { cubicOut, linear } from "svelte/easing";
	import Icon from "@/components/common/Icon.svelte";
	import ChatName from "./ChatName.svelte";
	import ChatAvatar from "./ChatAvatar.svelte";
	import type { ChatMessage } from "@/types/chat";
	import { chatMessageKey, type ChatTimelineMessage } from "@/utils/chat-drafts";
	import type { ChatEmoji } from "@/utils/chat-emojis";
	import ChatText from "./ChatText.svelte";
	import ChatFile from "./ChatFile.svelte";
	import ChatVoice from "./ChatVoice.svelte";
	import ChatMatrixRichText from "./ChatMatrixRichText.svelte";

	interface ThreadPage { root: ChatMessage; messages: ChatMessage[]; hasMore: boolean; }
	let { threadId = null, targetId = null, initialRoot = null, pollDialog = false, pinnedMessages, pinActions, pinNotice, pollCard, shareCard, emojiMap, blockedIds = [], latestThreadMessage = null, pendingThreadMessages = [], deliveryStatus, canSend, loadThread, onsend, onclose }: {
		threadId?: number | null; targetId?: number | null; initialRoot?: ChatMessage | null; pollDialog?: boolean; pollCard: Snippet<[ChatMessage]>; emojiMap: Map<string, ChatEmoji>; blockedIds?: string[];
		pinnedMessages?: ChatMessage[]; pinActions?: Snippet<[ChatMessage]>; pinNotice?: string; shareCard?: Snippet<[ChatMessage]>;
		latestThreadMessage?: ChatMessage | null; pendingThreadMessages?: ChatTimelineMessage[];
		deliveryStatus?: Snippet<[NonNullable<ChatTimelineMessage["delivery"]>]>; canSend?: boolean; loadThread?: (id: number, before?: number, around?: number) => Promise<ThreadPage>;
		onsend?: (payload: object) => Promise<void>; onclose: () => void;
	} = $props();
	let panel: HTMLElement;
	let timeline: HTMLDivElement;
	const titleId = $props.id();
	const assets = `${import.meta.env.BASE_URL}images/chat/`;
	const clock = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai" });
	let root = $state<ChatMessage | null>(null);
	const shownRoot = $derived(root ?? initialRoot);
	let messages = $state<ChatMessage[]>([]);
	const timelineMessages = $derived.by((): ChatTimelineMessage[] => {
		const latest = latestThreadMessage;
		const confirmed = messages.filter(message => message.id !== latest?.id || latest.threadRootId !== threadId);
		if (latest && threadId && latest.threadRootId === threadId && !latest.removed) {
			confirmed.push(preservePollAnswers(latest, messages.find(message => message.id === latest.id)));
			confirmed.sort((a, b) => a.id - b.id);
		}
		const keys = new Set(confirmed.map(chatMessageKey));
		return [...confirmed.filter(message => !blockedIds.includes(message.author.id)), ...pendingThreadMessages.filter(message => !keys.has(chatMessageKey(message)))];
	});
	let more = $state(false);
	let loading = $state(false);
	let sending = $state(false);
	let error = $state("");
	let question = $state("");
	let options = $state([{ id: 1, label: "" }, { id: 2, label: "" }]);
	let nextOptionId = 3;
	const validOptions = $derived(options.map(option => option.label.trim()).filter(Boolean));
	let disclosed = $state(true);
	let clientId: string | undefined;
	let previousDeliveryCount = 0;
	$effect(() => {
		const count = pendingThreadMessages.length;
		if (count > previousDeliveryCount) void tick().then(() => timeline?.scrollTo({ top: timeline.scrollHeight }));
		previousDeliveryCount = count;
	});
	async function page(id: number, before?: number, around?: number) {
		if (!loadThread) return;
		loading = true;
		error = "";
		try {
			const result = await loadThread(id, before, around);
			if (threadId !== id || (around ?? null) !== (before ? null : targetId)) return;
			root = result.root;
			messages = [...new Map([...result.messages, ...messages].map(item => [item.id, item])).values()].sort((a, b) => a.id - b.id);
			more = result.hasMore;
			if (around) {
				await tick();
				const entry = timeline?.querySelector<HTMLElement>(`[data-thread-message="${around}"]`);
				if (entry) timeline.scrollTop += entry.getBoundingClientRect().top - timeline.getBoundingClientRect().top - 12;
			}
		} catch (reason) { if (threadId === id) error = reason instanceof Error ? reason.message : "讨论串加载失败"; }
		finally { if (threadId === id) loading = false; }
	}
	onMount(() => {
		const previous = document.activeElement;
		panel.focus({ preventScroll: true });
		return () => { if (previous instanceof HTMLElement && previous.isConnected) void tick().then(() => previous.focus({ preventScroll: true })); };
	});
	function threadMotion(_node: Element, { enabled, closing }: { enabled: boolean; closing?: boolean }) {
		return {
			duration: enabled && !matchMedia("(prefers-reduced-motion: reduce)").matches ? (closing ? 320 : 250) : 0,
			easing: closing ? linear : cubicOut,
			css: (progress: number, remaining: number) => enabled
				? `opacity:${closing ? progress : 0.88 + 0.12 * progress}; transform:translateY(${(closing ? 4 : 12) * remaining}px)`
				: "",
		};
	}
	function handleKey(event: KeyboardEvent) {
		if (event.key === "Escape") { event.preventDefault(); onclose(); return; }
		if (event.key !== "Tab" || !pollDialog) return;
		const controls = [...panel.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled)")].filter(item => item.getClientRects().length);
		const boundary = event.shiftKey ? controls[0] : controls.at(-1);
		if (!controls.length || document.activeElement === panel || document.activeElement === boundary) {
			event.preventDefault();
			(event.shiftKey ? controls.at(-1) : controls[0])?.focus();
		}
	}
	$effect(() => {
		const id = threadId;
		const around = targetId;
		if (id) void page(id, undefined, around ?? undefined);
	});
	$effect(() => {
		const item = latestThreadMessage;
		const id = threadId;
		if (!item || !id) return;
		if (item.id === id || item.threadRootId === id) updateThread(item);
	});
	function updateThread(item: ChatMessage) {
		// Read the current list outside effect tracking to avoid scheduling itself.
		queueMicrotask(() => {
			if (item.id === threadId) {
				root = preservePollAnswers(item, root ?? initialRoot);
				return;
			}
			if (item.threadRootId !== threadId) return;
			const previous = messages.find(message => message.id === item.id);
			const nearEnd = timeline && timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight < 44;
			const next = messages.filter(message => message.id !== item.id);
			if (!item.removed) next.push(preservePollAnswers(item, previous));
			messages = next.sort((a, b) => a.id - b.id);
			if (!previous && nearEnd) void tick().then(() => timeline?.scrollTo({ top: timeline.scrollHeight }));
		});
	}
	function preservePollAnswers(item: ChatMessage, previous?: ChatMessage | null) {
		return item.poll && previous?.poll?.myAnswers ? { ...item, poll: { ...item.poll, myAnswers: previous.poll.myAnswers } } : item;
	}
	async function send(payload: object, success: () => void) {
		if (!canSend || sending || !onsend) return;
		error = "";
		sending = true;
		try { await onsend({ ...payload, clientId: clientId ??= crypto.randomUUID() }); clientId = undefined; success(); }
		catch (reason) { error = reason instanceof Error ? reason.message : "发送失败"; }
		finally { sending = false; }
	}
</script>

{#snippet body(message: ChatTimelineMessage)}
	{#if message.deleted}<p>消息已撤回</p>
	{:else if message.poll}{@render pollCard(message)}
	{:else if message.share && shareCard}{@render shareCard(message)}
	{:else if message.file}<ChatFile file={message.file} />
	{:else if message.image || (message.delivery?.kind === "image" && message.delivery.preview)}<img src={message.image?.url ?? message.delivery?.preview} alt="聊天图片" loading="lazy" />
	{:else if message.voice}<ChatVoice url={message.voice.url} durationMs={message.voice.durationMs} waveform={message.voice.waveform} />
	{:else if message.matrixHTML && !message.mentionAll}<ChatMatrixRichText html={message.matrixHTML} mentionUserIds={message.matrixMentionUserIds} mentionNames={message.matrixMentionNames} images={message.matrixInline || []} fallback={message.text} />
	{:else}<ChatText text={message.text} emojis={emojiMap} mentionLabels={message.mentionLabels} mentionAll={message.mentionAll} />{/if}

{/snippet}

{#snippet entry(message: ChatTimelineMessage, original = false)}
	{@const pending = message.delivery}
	<article class="entry" class:original class:targeted={message.id === targetId} aria-label={pending ? (pending.retryAt === null ? "消息发送失败" : "消息发送中") : undefined} aria-description={pending ? message.text : undefined} data-delivery-id={pending?.id} data-thread-message={pending ? undefined : message.id}>
		<ChatAvatar person={message.author} small round />
		<div class="entry-content">
			<div class="byline"><strong><ChatName person={message.author} interactive={false} /></strong><time datetime={new Date(message.createdAt).toISOString()}>{clock.format(message.createdAt)}</time>
				{#if message.matrixURL}<a class="event-link" href={message.matrixURL} target="_blank" rel="noopener noreferrer" aria-label="在 Matrix 查看这条消息" title="在 Matrix 查看"><Icon icon="mingcute:external-link-line" /></a>{/if}
			</div>
			<div class="bubble">
				{#if pending}{@render deliveryStatus?.(pending)}{/if}
				<div inert={Boolean(pending)}>{@render body(message)}</div>
			</div>
			{#if pinnedMessages}<div class="pin-actions">{@render pinActions?.(message)}</div>{/if}
		</div>
	</article>
{/snippet}

{#if pollDialog}<button class="shade" type="button" aria-label="关闭发起投票" tabindex="-1" onclick={onclose}></button>{/if}
<section bind:this={panel} in:threadMotion|global={{ enabled: !pollDialog }} out:threadMotion|global={{ enabled: !pollDialog, closing: true }} class="tea-panel" class:poll-panel={pollDialog} class:thread-panel={!pollDialog} class:pins-panel={Boolean(pinnedMessages)} role={pollDialog ? "dialog" : "region"} aria-modal={pollDialog ? "true" : undefined} aria-labelledby={titleId} tabindex="-1" onkeydown={handleKey}>
	<header class="panel-head">
		<img class="panel-mark" src={assets + (pollDialog ? "composer-poll.webp" : "reactions/tea-v1.webp")} alt="" width="48" height="48" />
		<h2 id={titleId}>{pollDialog ? "发起投票" : pinnedMessages ? "置顶消息" : "讨论串"}</h2>
		<button type="button" class="round close" aria-label="关闭面板" onclick={onclose}><Icon icon="mingcute:close-line" /></button>
	</header>
	{#if error}<p class="panel-error" role="alert">{error}</p>{/if}
	{#if pinnedMessages && pinNotice}<p class="pin-notice" role="status">{pinNotice}</p>{/if}
	{#if pollDialog}
		<form class="poll-form" novalidate onsubmit={(event) => {
			event.preventDefault();
			void send({ poll: { question, answers: validOptions, disclosed } }, onclose);
		}}>
			<label class="question">投票问题<input bind:value={question} placeholder="想问茶友们什么？" aria-required="true" maxlength="300" oninput={() => { clientId = undefined; }} /></label>
			<div class="option-section">
				<strong>投票选项</strong>
				{#each options as option, index (option.id)}
					<div class="option-row">
						<span aria-hidden="true">{index + 1}</span>
						<input bind:value={option.label} aria-label={`选项 ${index + 1}`} placeholder={`填写选项 ${index + 1}`} maxlength="160" oninput={() => { clientId = undefined; }} />
						{#if options.length > 2}<button type="button" class="round" aria-label={`移除选项 ${index + 1}`} onclick={() => { options = options.filter(item => item.id !== option.id); clientId = undefined; }}><Icon icon="mingcute:close-line" /></button>{/if}
					</div>
				{/each}
				{#if options.length < 20}<button class="soft add" type="button" onclick={() => { options = [...options, { id: nextOptionId++, label: "" }]; clientId = undefined; }}><Icon icon="mingcute:add-line" /> 添加选项</button>{/if}
			</div>
			<button type="button" class="switch-row" role="switch" aria-checked={disclosed} onclick={() => { disclosed = !disclosed; clientId = undefined; }}>实时显示票数 <span class="switch" class:checked={disclosed}><i></i></span></button>
			<button type="submit" class="primary" disabled={sending || !canSend || !question.trim() || validOptions.length < 2 || new Set(validOptions).size !== validOptions.length}><Icon icon="mingcute:send-plane-line" />{sending ? "发布中…" : "发布投票"}</button>
		</form>
	{:else if pinnedMessages}
		<div class="thread-list">
			{#each pinnedMessages as message (message.id)}
				{@render entry(message, true)}
			{:else}
				<p class="thread-state">暂无置顶消息</p>
			{/each}
		</div>
	{:else}
		<div class="thread-list" bind:this={timeline} aria-busy={loading}>
			{#if shownRoot}{@render entry(shownRoot, true)}{/if}
			{#if more && threadId}<button class="soft earlier" type="button" disabled={loading} onclick={() => threadId && void page(threadId, messages[0]?.id)}>查看更早的回复</button>{/if}
			{#each timelineMessages as message (chatMessageKey(message))}
				{@render entry(message)}
			{/each}
			{#if loading}<p class="thread-state">正在加载讨论…</p>{:else if shownRoot && !timelineMessages.length}<p class="thread-state">还没有回复</p>{/if}
		</div>
	{/if}
</section>

<style>
	.shade { position: fixed; inset: 0; z-index: 119; width: 100%; height: 100%; background: #27334e55; backdrop-filter: blur(5px); }
	.tea-panel { --tea-text: var(--deep-text); --tea-muted: var(--content-meta); --tea-accent: color-mix(in srgb, var(--primary) 75%, var(--deep-text)); --tea-soft: color-mix(in srgb, var(--primary) 10%, var(--card-bg)); --tea-line: color-mix(in srgb, var(--primary) 22%, var(--card-bg)); position: absolute; inset: 0; z-index: 12; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--tea-line); border-radius: 25px; background: var(--card-bg); color: var(--tea-text); box-shadow: 0 18px 55px #2c436336; outline: none; }
	.thread-panel { border-radius: 0 0 20px 20px; box-shadow: none; }
	.thread-panel:not(.pins-panel) .thread-list {
		--thread-bottom-space: calc(var(--tea-composer-height, 126px) + var(--tea-composer-gap, 16px) + 12px);
		padding-block-end: var(--thread-bottom-space);
		scroll-padding-block-end: var(--thread-bottom-space);
	}
	.poll-panel { position: fixed; z-index: 120; inset: 50% auto auto 50%; transform: translate(-50%, -50%); width: min(450px, calc(100vw - 28px)); height: auto; max-height: calc(100dvh - 36px); }
	.panel-head { display: flex; align-items: center; gap: 12px; flex: none; padding: 7px 13px; border-bottom: 1px solid var(--tea-line); background: var(--tea-soft); }
	.poll-panel .panel-head { background: linear-gradient(110deg, color-mix(in srgb, var(--card-bg) 72%, #ebc8df), var(--tea-soft)); }
	.panel-mark { width: 38px; height: 38px; flex: none; object-fit: contain; filter: drop-shadow(0 3px 4px #7289ac29); }
	h2 { flex: 1; margin: 0; font-size: 18px; font-weight: 750; letter-spacing: .055em; }
	button, a { transition: background .16s, color .16s; }
	button:focus-visible, a:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	.round, .event-link { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; color: var(--tea-accent); background: var(--tea-soft); flex: none; }
	.round:hover, .event-link:hover, .soft:hover { background: color-mix(in srgb, var(--primary) 19%, var(--card-bg)); }
	.thread-list { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 15px; background: var(--card-bg); }
	.entry { display: grid; grid-template-columns: 36px minmax(0, 1fr); gap: 8px; margin: 0 0 14px; }
	.entry.original { margin-bottom: 14px; padding: 10px 9px; border: 1px dashed var(--tea-line); border-radius: 16px; background: color-mix(in srgb, var(--tea-soft) 68%, var(--card-bg)); }
	.byline { display: flex; align-items: center; gap: 8px; min-height: 25px; font-size: 11px; }
	time, .thread-state, small { color: var(--tea-muted); font-size: 11px; }
	time { white-space: nowrap; }
	.event-link { margin-left: auto; width: 26px; height: 26px; font-size: 14px; }
	.bubble { position: relative; width: fit-content; max-width: 100%; overflow-wrap: anywhere; margin-top: 3px; padding: 7px 10px; border-radius: 4px 14px 14px; background: var(--tea-soft); font-size: 13px; line-height: 1.75; }
	.original .bubble { background: var(--card-bg); }
	.targeted .bubble { outline: 2px solid var(--tea-accent); outline-offset: 2px; }
	.pin-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
	.pin-notice { padding: 8px 15px; color: var(--tea-muted); font-size: 12px; }
	.bubble img { max-width: min(100%, 250px); border-radius: 10px; }
	.thread-state { margin: 14px 0; text-align: center; }
	.poll-form { min-height: 0; overflow-y: auto; padding: 17px 18px 18px; display: grid; gap: 13px; }
	.question, .option-section { display: grid; gap: 7px; font-size: 12px; font-weight: 650; }
	input, textarea { width: 100%; min-width: 0; resize: none; padding: 8px 10px; border: 1px solid var(--tea-line); border-radius: 12px; background: var(--tea-soft); color: inherit; font-size: 13px; font-weight: 400; }
	.option-row { display: flex; align-items: center; gap: 7px; }
	.option-row > span { display: grid; place-items: center; width: 23px; height: 23px; flex: none; border-radius: 50%; background: var(--tea-soft); color: var(--tea-accent); }
	.soft, .primary { display: inline-flex; align-items: center; justify-content: center; justify-self: start; gap: 6px; padding: 7px 13px; border-radius: 999px; color: var(--tea-accent); background: var(--tea-soft); font-size: 12px; font-weight: 650; }
	.primary { justify-self: stretch; border: 1px solid var(--tea-line); background: linear-gradient(105deg, color-mix(in srgb, var(--primary) 20%, var(--card-bg)), var(--tea-soft)); }
	.primary:enabled:hover { background: color-mix(in srgb, var(--primary) 24%, var(--card-bg)); }
	.primary:disabled { opacity: .5; }
	.switch-row { display: flex; align-items: center; justify-content: space-between; border-radius: 11px; padding: 6px 3px; font-size: 12px; }
	.switch { width: 34px; height: 19px; padding: 2px; border-radius: 999px; background: var(--tea-line); }
	.switch i { display: block; width: 15px; height: 15px; border-radius: 50%; background: var(--card-bg); transition: transform .16s; }
	.switch.checked { background: var(--primary); }
	.switch.checked i { transform: translateX(15px); }
	.panel-error { margin: 8px 14px; color: var(--tea-text); background: color-mix(in srgb, #d77c9b 18%, var(--card-bg)); border-radius: 9px; padding: 7px 9px; font-size: 12px; }
	@media (max-width: 767px) {
		.thread-panel { inset: 0; border: 0; border-radius: 0; }
	}
	@media (prefers-reduced-motion: reduce) { button, a, .switch i { transition: none; } }
</style>
