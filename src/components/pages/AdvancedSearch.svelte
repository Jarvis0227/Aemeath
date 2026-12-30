<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { onMount } from "svelte";
import Icon from "@/components/common/Icon.svelte";
import { highlightExcerpt, highlightKeyword, loadPagefind } from "@/utils/pagefind";
import type { SearchResult } from "@/global";
import { url as formatUrl } from "@/utils/url-utils";

export let title = i18n(I18nKey.search);
export let description = "";
type Post = {
	url: string;
	title: string;
	description: string;
	image: string;
	published: number;
	category: string;
	tags: string[];
	searchText: string;
};
type Result = SearchResult & {
	image?: string;
	published?: number;
	category?: string;
	tags?: string[];
	page?: boolean;
};
let keyword = "",
	results: Result[] = [],
	loading = false,
	revision = 0,
	timer: ReturnType<typeof setTimeout>,
	cache: Post[] | null = null;

const clean = (v: string) => v.replace(/<[^>]*>/g, "");
const norm = (v: string) => {
	try {
		return new URL(v, window.location.origin).pathname.replace(/\/?$/, "/");
	} catch {
		return v;
	}
};
const date = (v?: number) =>
	v
		? new Intl.DateTimeFormat("zh-CN", {
				year: "numeric",
				month: "short",
				day: "numeric",
			}).format(new Date(v))
		: "";
const posts = async () => {
	if (cache) return cache;
	const r = await fetch(formatUrl("/api/allPostMeta.json"));
	cache = r.ok ? await r.json() : [];
	return cache as Post[];
};
const local = async (q: string): Promise<Result[]> =>
	(await posts())
		.filter((p) =>
			[p.searchText, p.title, p.description, p.category, ...p.tags]
				.join(" ")
				.toLowerCase()
				.includes(q.trim().toLowerCase()),
		)
		.map((p) => ({
			url: p.url,
			meta: { title: highlightKeyword(p.title, q) },
			excerpt: highlightKeyword(p.description || p.title, q),
			image: p.image,
			published: p.published,
			category: p.category,
			tags: p.tags,
		}));
const enrich = async (items: SearchResult[], query: string): Promise<Result[]> => {
	const map = new Map((await posts()).map((p) => [norm(p.url), p]));
	return items.map((item) => {
		const p = map.get(norm(item.url));
		const meta = { title: highlightKeyword(p?.title || clean(item.meta?.title || item.url), query) };
		return p
			? {
					...item,
					meta,
					image: p.image,
					published: p.published,
					category: p.category,
					tags: p.tags,
				}
			: { ...item, meta, page: true };
	});
};

const search = async (query: string, id: number) => {
	try {
		let found: SearchResult[] = [];
		const pagefind = await loadPagefind();
		if (id !== revision) return;
		if (pagefind) {
			const r = await pagefind.search(query);
			if (id !== revision) return;
			found = await Promise.all(
				r.results.map(async (item) => {
					const { content: _content, ...data } = await item.data();
					return { ...data, excerpt: highlightExcerpt(data.excerpt, query) };
				}),
			);
		}
		if (id !== revision) return;
		const next = found.length ? await enrich(found, query) : await local(query);
		if (id === revision) results = next;
	} catch (e) {
		if (id !== revision) return;
		console.error("Search error:", e);
		results = [];
	} finally {
		if (id === revision) loading = false;
	}
};
const setQuery = (value: string, immediate = false) => {
	// Invalidate in-flight results immediately, including during the debounce.
	const id = ++revision;
	clearTimeout(timer);
	keyword = value;
	const query = value.trim();
	results = [];
	loading = !!query;
	if (!query) return;
	if (immediate) void search(query, id);
	else timer = setTimeout(() => void search(query, id), 260);
};
onMount(() => {
	setQuery(new URLSearchParams(location.search).get("q") || "", true);
	return () => {
		revision++;
		clearTimeout(timer);
	};
});
</script>

<section class="search-page" aria-labelledby="search-page-title">
 <header class="hero">
  <p class="eyebrow"><i></i>RAIN'S ARCHIVE</p>
  <h1 id="search-page-title">{title}</h1>
  <p>{description || "从项目复盘、博客改造到零散思考，把写过的内容重新找回来。"}</p>
  <div class="field">
   <label class="sr-only" for="search-input">{title}</label><Icon icon="material-symbols:search-rounded" />
   <input id="search-input" type="search" placeholder="输入关键词，搜索文章与页面" value={keyword} on:input={(event) => setQuery(event.currentTarget.value)} />
   <small>{keyword.trim() ? (loading ? "正在检索" : "找到 "+results.length+" 条") : "试试「雨」「明信片」「Markdown」"}</small>
  </div>
 </header>
 <div class="result-head" aria-live="polite">{#if keyword.trim() && !loading && results.length}<p><strong>{results.length}</strong> 条和「{keyword.trim()}」有关的记录</p><span>文章和站内页面按相关度排列</span>{:else if !keyword.trim()}<p>输入一个词，开始翻找这座小小的内容档案室。</p>{/if}</div>
 {#if loading}
  <div class="empty"><Icon icon="svg-spinners:ring-resize" /><p>正在从文章里寻找线索…</p></div>
 {:else if results.length}
  <div class="list">{#each results as result, index}
   <article class="card" style={"--i:"+index}>
    <a href={result.url}>
     <div class:fallback={!result.image} class="cover">{#if result.image}<img src={formatUrl(result.image)} alt="" loading={index>1?"lazy":"eager"} />{:else}<b>{clean(result.meta.title).slice(0,1)||"R"}</b><Icon icon="material-symbols:article-rounded" />{/if}</div>
     <div class="body">
      <div class="meta"><span>{result.category || (result.page ? "页面" : "文章")}</span><time>{result.published ? date(result.published) : (result.page ? "站内页面" : "博客记录")}</time></div>
      <h2>{@html result.meta.title}</h2><p class="excerpt">{@html result.excerpt || "这条记录暂时没有摘要，点进去看看完整内容。"}</p>
      <footer><div>{#each (result.tags||[]).slice(0,3) as tag}<em>{tag}</em>{/each}</div><b>↗</b></footer>
     </div>
    </a>
   </article>
  {/each}</div>
 {:else if keyword.trim()}
  <div class="empty"><Icon icon="material-symbols:travel-explore-rounded" /><h2>暂时没找到这条线索</h2><p>换一个更短的关键词试试，或从“AI”“博客”“自动化”这类主题开始。</p></div>
 {:else}
  <div class="empty"><Icon icon="material-symbols:auto-stories-rounded" /><h2>从一段关键词开始</h2><p>搜索会覆盖文章标题、摘要、分类与标签。</p></div>
 {/if}
</section>

<style>
.search-page {
	--ink: color-mix(in oklab, var(--text-color) 82%, var(--primary));
	--body: color-mix(in oklab, var(--ink) 81%, var(--card-bg));
	--muted: color-mix(in oklab, var(--ink) 70%, var(--card-bg));
	--accent: color-mix(in oklab, var(--primary) 57%, var(--text-color));
	--tint: color-mix(in oklab, var(--primary) 9%, transparent);
	--line: color-mix(in oklab, var(--ink) 12%, transparent);
	container-type: inline-size;
	padding-bottom: 1rem;
	overflow-wrap: anywhere;
	color: var(--ink);
}

.hero, .card, .empty {
	background: var(--card-bg);
	border: 1px solid var(--line);
	border-radius: 1.125rem;
	box-shadow: 0 3px 14px rgb(30 66 105 / 4%);
}
.hero {
	padding: clamp(1.1rem, 3cqi, 2rem);
	background-image: linear-gradient(120deg, var(--tint), transparent 62%);
}
.eyebrow {
	display: flex;
	align-items: center;
	gap: .55rem;
	margin: 0 0 .7rem;
	color: var(--accent);
	font-size: .7rem;
	font-weight: 700;
	letter-spacing: .16em;
}
.eyebrow i {
	width: .5rem;
	height: .5rem;
	border-radius: 50%;
	background: var(--primary);
	box-shadow: 0 0 0 .25rem var(--tint);
}
.hero h1 {
	margin: 0;
	font-size: clamp(1.75rem, 4.5cqi, 2.4rem);
	line-height: 1.25;
	font-weight: 700;
}
.hero > p:not(.eyebrow) {
	margin: .5rem 0 0;
	color: var(--body);
	font-size: .92rem;
	line-height: 1.72;
}
.field {
	display: flex;
	align-items: center;
	gap: .65rem;
	margin-top: 1.2rem;
	padding: .4rem .5rem .4rem .9rem;
	border: 1px solid var(--line);
	border-radius: .85rem;
	background: var(--card-bg);
	transition: border-color .2s, box-shadow .2s;
}
.field:focus-within {
	border-color: var(--primary);
	box-shadow: 0 0 0 .2rem var(--tint);
}
.field :global(.inline-icon) { flex: none; color: var(--accent); font-size: 1.25rem; }
.field input {
	min-width: 0;
	flex: 1;
	border: 0;
	outline: 0;
	background: transparent;
	color: inherit;
	font-size: 1rem;
	line-height: 2.25rem;
}
.field small {
	padding: .42rem .65rem;
	border-radius: .66rem;
	color: var(--accent);
	background: var(--tint);
	font-size: .75rem;
	white-space: nowrap;
}
.result-head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 1rem;
	padding: 1.35rem .2rem .75rem;
	color: var(--muted);
	font-size: .875rem;
}
.result-head:empty { padding: .5rem; }
.result-head p { min-width: 0; margin: 0; }
.result-head strong { color: var(--accent); font-size: 1.05rem; }
.result-head span { flex: none; font-size: .78rem; }
.list { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
.card {
	overflow: hidden;
	animation: appear .28s both;
	animation-delay: min(calc(var(--i) * 32ms), .16s);
	transition: border-color .2s, box-shadow .2s;
}
.card:is(:hover, :focus-within) {
	border-color: color-mix(in oklab, var(--primary) 38%, var(--line));
	box-shadow: 0 5px 18px rgb(30 66 105 / 8%);
}
.card > a {
	display: grid;
	grid-template-columns: clamp(5rem, 25cqi, 12.5rem) minmax(0, 1fr);
	align-items: start;
	gap: clamp(.75rem, 2cqi, 1.2rem);
	padding: .75rem;
	border-radius: inherit;
	color: inherit;
	text-decoration: none;
}
.card > a:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.cover {
	display: grid;
	position: relative;
	overflow: hidden;
	place-items: center;
	aspect-ratio: 1.45;
	width: 100%;
	border-radius: .75rem;
	background: var(--tint);
}
.cover img { width: 100%; height: 100%; object-fit: cover; }
.fallback b { color: var(--accent); font-size: clamp(1.75rem, 5cqi, 3rem); }
.fallback :global(.inline-icon) {
	position: absolute;
	right: .55rem;
	bottom: .4rem;
	color: var(--accent);
	opacity: .65;
}
.body { min-width: 0; padding: .15rem .25rem .15rem 0; }
.meta {
	display: flex;
	flex-wrap: wrap;
	gap: .25rem .75rem;
	color: var(--muted);
	font-size: max(.8rem, 12px);
	line-height: 1.45;
}
.meta span { color: var(--accent); }
.body h2 {
	margin: .42rem 0 0;
	color: var(--ink);
	font-size: max(17px, 1.075rem);
	font-weight: 700;
	line-height: 1.43;
	letter-spacing: normal;
	word-break: keep-all;
	text-wrap: pretty;
	overflow-wrap: anywhere;
	transition: color .2s;
}
.card:is(:hover, :focus-within) h2 { color: var(--accent); }
.excerpt {
	display: -webkit-box;
	overflow: hidden;
	margin: .42rem 0 0;
	color: var(--body);
	font-size: max(.875rem, 13px);
	line-height: 1.72;
	overflow-wrap: anywhere;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
}
.body :global(mark) {
	padding: 0;
	border-radius: .2em;
	background: color-mix(in oklab, var(--primary) 19%, transparent);
	color: var(--ink);
	font: inherit;
	letter-spacing: inherit;
	box-decoration-break: clone;
	-webkit-box-decoration-break: clone;
}
.body footer {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: .7rem;
	margin-top: .55rem;
}
.body footer div { display: flex; min-width: 0; gap: .35rem; }
.body footer em {
	overflow: hidden;
	max-width: 8.8rem;
	padding: .22rem .48rem;
	border-radius: .45rem;
	background: var(--tint);
	color: var(--muted);
	font-size: .75rem;
	font-style: normal;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.body footer b { color: var(--accent); }
.empty {
	display: grid;
	justify-items: center;
	align-content: center;
	min-height: 14rem;
	padding: 1.5rem;
	color: var(--muted);
	text-align: center;
}
.empty :global(.inline-icon) { color: var(--accent); font-size: 2rem; }
.empty h2 { margin: .85rem 0 0; color: var(--ink); font-size: 1.25rem; font-weight: 700; }
.empty p { max-width: 23rem; margin: .55rem 0 0; font-size: .875rem; line-height: 1.72; }
@keyframes appear {
	from { opacity: 0; transform: translateY(.4rem); }
	to { opacity: 1; transform: translateY(0); }
}
@container (max-width: 38rem) {
	.field small, .result-head span, .body footer { display: none; }
	.field { gap: .4rem; padding-inline: .65rem; }
	.card > a { gap: .65rem; padding: .65rem; }
	.body { padding: 0; }
}
@container (max-width: 26rem) {
	.card > a { grid-template-columns: clamp(4rem, 22cqi, 5.5rem) minmax(0, 1fr); }
	.cover { aspect-ratio: 1; }
	.meta { column-gap: .5rem; }
}
@media (prefers-reduced-motion: reduce) {
	.card, .field, .body h2 { animation: none; transition: none; }
}
</style>
