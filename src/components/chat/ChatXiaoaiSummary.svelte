<script lang="ts">
	import { untrack } from "svelte";
	import type { ChatXiaoaiReport, ChatXiaoaiSummarySource } from "@/types/chat";
	import ChatTopicParticipants from "./ChatTopicParticipants.svelte";

	let { initial, load, revision, autoLoadImages, onjump, fallback }: {
		initial?: ChatXiaoaiReport;
		load: () => Promise<ChatXiaoaiReport>;
		revision: string;
		autoLoadImages: boolean;
		onjump: (id: number) => void;
		fallback: import("svelte").Snippet;
	} = $props();
	const initialRevision = untrack(() => revision);
	let refreshed = $state<{ revision: string; data: ChatXiaoaiReport }>();
	const ready = $derived(revision === initialRevision ? initial : undefined);
	const report = $derived(ready ?? (refreshed?.revision === revision ? refreshed?.data : undefined));
	const lookup = $derived(report && "lookup" in report ? report.lookup : undefined);
	const summary = $derived(report && !("lookup" in report) ? report : undefined);
	let failed = $state(false);
	const topics = $derived(summary?.topics.map((topic) => ({
		...topic,
		people: topic.participants ?? [...new Map(topic.sources.map(source => [source.author.id, source.author])).values()],
		images: topic.sources.filter(source => source.image),
	})) ?? []);
	const date = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Shanghai" });
	const time = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Shanghai" });
	const day = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "numeric", day: "numeric", timeZone: "Asia/Shanghai" });
	const lookupDate = new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Shanghai" });

	function period(start: number, end: number) {
		const beginning = date.format(start);
		const finish = date.format(end);
		if (beginning === finish) return beginning;
		return `${beginning} – ${day.format(start) === day.format(end) ? time.format(end) : finish}`;
	}
	function sourcePeriod(sources: ChatXiaoaiSummarySource[]) {
		const times = sources.map(source => source.createdAt);
		return period(Math.min(...times), Math.max(...times));
	}
	function jump(event: MouseEvent, id: number) {
		if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onjump(id);
	}

	$effect(() => {
		if (ready) return;
		const version = revision;
		let active = true;
		failed = false;
		// Receipt updates replace the parent message and its callback. Only the report revision should reload it.
		void untrack(() => load()).then(data => {
			if (active) refreshed = { revision: version, data };
		}, () => { if (active) failed = true; });
		return () => { active = false; };
	});
</script>

<section class="xiaoai-summary" aria-label={lookup ? "小爱提及与回复小结" : "小爱聊天小结"}>
	{#if lookup}
		<p>{lookup.days === 1 ? "过去 24 小时" : `近 ${lookup.days} 天`}，共 <strong>{lookup.people} 人、{lookup.count} 条消息</strong>直接 @ 或回复了你。</p>
		{#if lookup.groups.length}
			<h4 class="lookup-heading">来意总结</h4>
			<ul class="lookup-list">
				{#each lookup.groups as group (group.author.id)}
					<li><strong>{group.author.nick}</strong>：{#each group.details as detail, index}
						{#if index}；{/if}<a class="point" href={`#tea-message-${detail.source.id}`} onclick={(event) => jump(event, detail.source.id)}>{detail.text}</a>
					{/each}
					<span class="lookup-avatar"><ChatTopicParticipants people={[group.author]} showCount={false} /></span></li>
				{/each}
			</ul>
		{/if}
		{#if lookup.recent.length}
			{#if lookup.groups.length < lookup.people}<p>{lookup.groups.length ? "其余茶友的来意可查看原消息。" : "暂时无法总结来意，可以查看原消息。"}</p>{/if}
			<h4 class="lookup-heading">{lookup.recent.length < lookup.count ? `最近 ${lookup.recent.length} 条原消息` : "原消息"}</h4>
			<ul class="lookup-list">
				{#each lookup.recent as source (source.id)}
					<li><a class="point" href={`#tea-message-${source.id}`} onclick={(event) => jump(event, source.id)}>{source.author.nick} · {lookupDate.format(source.createdAt)} · {source.action}</a></li>
				{/each}
			</ul>
		{/if}
	{:else if summary}
		{@const range = summary.days && summary.days > 1 ? `近 ${summary.days} 天` : "过去 24 小时"}
		<header>
			<h3>{summary.title || range + "茶室小结"}</h3>
			<p class="summary-meta">
				{#if summary.startedAt !== null && summary.endedAt !== null}<span>{period(summary.startedAt, summary.endedAt)}</span>{/if}
				<span>{summary.count} 条消息</span>
			</p>
		</header>
		{#if !summary.count}<p class="overview">{range}还没有可总结的消息。</p>{/if}
		{#if summary.overview}<p class="overview">{summary.overview}</p>{/if}
		{#if topics.length}
			<h4>热聊话题</h4>
			{#each topics as topic, index (index)}
				<details class="topic" open>
					<summary><span>{index + 1}. {topic.title}</span><span class="chevron" aria-hidden="true"></span></summary>
					<dl>
						{#if topic.sources.length}
							<div><dt>时间</dt><dd>{sourcePeriod(topic.sources)}</dd></div>
						{/if}
						{#if topic.people.length}<div><dt>茶友</dt><dd><ChatTopicParticipants people={topic.people} /></dd></div>{/if}
						<div><dt>总结</dt><dd>
							{#if topic.sources[0]}
								<a class="point" href={`#tea-message-${topic.sources[0].id}`} onclick={(event) => jump(event, topic.sources[0].id)}>{topic.text}</a>
							{:else}{topic.text}{/if}
						</dd></div>
					</dl>
					{#if autoLoadImages && topic.images.length}
						<div class="source-images">
							{#each topic.images as source (source.id)}
								{#if source.image}<a href={`#tea-message-${source.id}`} onclick={(event) => jump(event, source.id)}><img src={source.image.url} alt={`跳到 ${source.author.nick} 发的原图`} loading="lazy" decoding="async" /></a>{/if}
							{/each}
						</div>
					{/if}
				</details>
			{/each}
		{/if}
		{#if summary.range.length}<div class="range-links">
			{#each summary.range as source, index (source.id)}<a href={`#tea-message-${source.id}`} onclick={(event) => jump(event, source.id)}>{index ? "最后一条消息" : "最早一条消息"}</a>{/each}
		</div>{/if}
	{:else if failed}
		{@render fallback()}
	{:else}
		<p class="summary-meta" role="status">正在加载聊天小结…</p>
	{/if}
</section>

<style>
	.xiaoai-summary { color: var(--tea-text); overflow-wrap: anywhere; }
	header { margin: 0 0 .65rem; }
	h3 { margin: 0; font-size: 1.18em; font-weight: 700; line-height: 1.45; }
	.summary-meta { display: flex; flex-wrap: wrap; gap: 0 .75rem; margin: .2rem 0 0; color: var(--tea-muted); font-size: .86em; }
	.overview { margin: .55rem 0 .95rem; }
	h4 { margin: 0 0 .2rem; font-size: .9em; font-weight: 700; color: var(--tea-muted); }
	.lookup-heading { margin-top: .6rem; color: inherit; font-size: 1em; }
	.lookup-list { list-style: disc; margin: .25rem 0; padding-inline-start: 1.4em; }
	.lookup-list li + li { margin-top: .15rem; }
	.lookup-avatar { margin-inline-start: .35em; }
	.topic { border-top: 1px solid var(--tea-line); }
	.topic > summary { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: .52rem 0; cursor: pointer; list-style: none; font-weight: 650; }
	.topic > summary::-webkit-details-marker { display: none; }
	.chevron { width: 7px; height: 7px; margin-inline-end: 3px; flex: none; border-bottom: 1.5px solid; border-right: 1.5px solid; color: var(--tea-muted); transform: rotate(-45deg); }
	.topic[open] > summary .chevron { transform: rotate(45deg); }
	dl { display: grid; gap: .36rem; margin: 0 0 .7rem; }
	dl > div { display: grid; grid-template-columns: 2.2em minmax(0, 1fr); gap: .42rem; align-items: baseline; }
	dt { color: var(--tea-muted); font-size: .86em; }
	dd { margin: 0; min-width: 0; }
	.point, .range-links a { color: var(--tea-accent); text-decoration: underline; text-decoration-color: color-mix(in srgb, currentColor 55%, transparent); text-underline-offset: .19em; }
	.source-images { display: flex; gap: .4rem; overflow-x: auto; margin: 0 0 .65rem 2.62em; padding: 2px; }
	.source-images a { flex: 0 0 min(144px, 75%); }
	.source-images img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 8px; background: var(--tea-soft); }
	.range-links { display: flex; flex-wrap: wrap; gap: .4rem 1rem; font-size: .9em; }
</style>
