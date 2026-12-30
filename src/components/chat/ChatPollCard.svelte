<script lang="ts">
	import type { ChatPoll } from "@/types/chat";
	import Icon from "@/components/common/Icon.svelte";
	let { poll, answers, canVote, canClose, onvote, onclose }: {
		poll: ChatPoll;
		answers: string[];
		canVote: boolean;
		canClose: boolean;
		onvote: (answers: string[]) => Promise<void>;
		onclose: () => Promise<void>;
	} = $props();
	const titleId = $props.id();
	const largestCount = $derived(Math.max(1, ...Object.values(poll.counts ?? {})));
	let busy = $state(false);
	let error = $state("");
	function choose(id: string) {
		const next = answers.includes(id) ? answers.filter(answer => answer !== id) : poll.max === 1 ? [id] : [...answers, id];
		if (next.length <= poll.max) void act(() => onvote(next));
	}
	async function act(action: () => Promise<void>) {
		busy = true;
		error = "";
		try { await action(); }
		catch (cause) { error = cause instanceof Error ? cause.message : "投票暂时不可用"; }
		finally { busy = false; }
	}
</script>

<section class="poll" aria-labelledby={titleId}>
	<header><span class="poll-mark"><img src={`${import.meta.env.BASE_URL}images/chat/composer-poll.webp`} alt="" width="25" height="25" /></span><div><span class="poll-kind">茶室投票</span><h3 id={titleId}>{poll.question}</h3></div></header>
	<div class="options" aria-label="投票选项">
		{#each poll.answers as answer (answer.id)}
			{@const count = poll.counts?.[answer.id] ?? 0}
			{@const selected = answers.includes(answer.id)}
			{#snippet row()}
				{#if poll.counts}<span class="meter" style:width={`${count / largestCount * 100}%`} aria-hidden="true"></span>{/if}
				<span class="option-name">{answer.text}</span>{#if poll.counts}<span class="votes">{count} 票</span>{/if}
			{/snippet}
			{#if canVote && !poll.closed}
				<button class="option" class:selected type="button" aria-pressed={selected}
					disabled={busy || poll.max > 1 && answers.length >= poll.max && !selected} onclick={() => choose(answer.id)}>{@render row()}</button>
			{:else}<div class="option" class:selected>{@render row()}</div>{/if}
		{/each}
	</div>
	{#if poll.closed}<p class="poll-note"><Icon icon="mingcute:check-circle-line" /> 投票已结束</p>
	{:else if canClose}
		<div class="poll-actions">
			<button type="button" disabled={busy} onclick={() => act(onclose)}>结束投票</button>
		</div>
	{/if}
	<p class="poll-error" role="alert" hidden={!error}>{error}</p>
</section>

<style>
	.poll { width: min(100%, 345px); min-width: min(245px, 100%); padding: 11px; border: 1px solid var(--tea-line); border-radius: 16px; background: linear-gradient(145deg, var(--tea-soft), var(--card-bg) 80%); }
	header { display: flex; align-items: center; gap: 9px; margin-bottom: 10px; }
	.poll-mark { display: grid; place-items: center; width: 34px; height: 34px; flex: none; border-radius: 12px; border: 1px solid var(--tea-line); background: var(--card-bg); color: var(--tea-accent); font-size: 18px; }
	.poll-kind { display: block; color: var(--tea-accent); font-size: 10px; font-weight: 700; }
	h3 { margin: 0; font-size: 14px; font-weight: 700; overflow-wrap: anywhere; }
	.options { display: grid; gap: 5px; }
	.option { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: center; gap: 7px; width: 100%; padding: 6px 8px; text-align: left; border: 1px solid var(--tea-line); border-radius: 10px; background: var(--card-bg); color: var(--tea-text); font-size: 12px; }
	button.option:enabled:hover, .option.selected { border-color: var(--tea-accent); }
	.meter { position: absolute; inset: 0 auto 0 0; z-index: -1; background: color-mix(in srgb, var(--primary) 13%, transparent); }
	.option.selected { background: var(--tea-soft); }
	.option.selected .option-name { font-weight: 650; }
	.option-name { flex: 1; overflow-wrap: anywhere; }
	.votes, .poll-note { font-size: 10px; color: var(--tea-muted); white-space: nowrap; }
	.poll-note { display: flex; align-items: center; gap: 5px; margin-top: 8px; }
	.poll-actions { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
	.poll-actions button { padding: 4px 8px; border-radius: 999px; color: var(--tea-accent); font-size: 11px; }
	.poll-actions button:hover { background: var(--tea-soft); }
	button:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	.poll-actions button:disabled { opacity: .56; }
	.poll-error { margin: 6px 0 0; color: var(--tea-text); font-size: 11px; }
</style>
