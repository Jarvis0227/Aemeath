<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { navigateToPage } from "@utils/navigation-utils";
import { onDestroy, tick } from "svelte";
import Icon from "@/components/common/Icon.svelte";
import type { SearchResult } from "@/global";
import { highlightExcerpt, highlightKeyword, loadPagefind } from "@/utils/pagefind";
import { url as formatUrl, getSearchUrl } from "@/utils/url-utils";

type LocalSearchPost = {
	id: string;
	url: string;
	title: string;
	description: string;
	category: string;
	tags: string[];
	searchText: string;
};

let keyword = "";
let open = false;
let result: SearchResult[] = [];
let total = 0;
let isSearching = false;
let requestId = 0;
let debounceTimer: ReturnType<typeof setTimeout>;
let desktopBar: HTMLDivElement;
let desktopInput: HTMLInputElement;
let mobileInput: HTMLInputElement;
let toggle: HTMLButtonElement;
let panel: HTMLDivElement;
let localSearchCache: LocalSearchPost[] | null = null;

const loadLocalSearchPosts = async (): Promise<LocalSearchPost[]> => {
	if (localSearchCache) return localSearchCache;

	const response = await fetch(formatUrl("/api/allPostMeta.json"));
	if (!response.ok) {
		localSearchCache = [];
		return localSearchCache;
	}

	localSearchCache = await response.json();
	return localSearchCache;
};

const searchLocalPosts = async (keyword: string): Promise<SearchResult[]> => {
	const normalizedKeyword = keyword.trim().toLowerCase();
	if (!normalizedKeyword) return [];

	const posts = await loadLocalSearchPosts();
	return posts
		.map((post) => {
			const haystack = [
				post.searchText,
				post.title,
				post.description,
				post.category,
				...(post.tags || []),
			]
				.filter(Boolean)
				.join(" ")
				.toLowerCase();

			if (!haystack.includes(normalizedKeyword)) return null;

			const metaParts = [
				post.category ? `分类：${post.category}` : "",
				post.tags?.length ? `标签：${post.tags.join(" / ")}` : "",
			].filter(Boolean);

			return {
				url: post.url,
				meta: { title: highlightKeyword(post.title, keyword) },
				excerpt: highlightKeyword(
					post.description || (metaParts.length ? "" : post.title),
					keyword,
				),
				content: metaParts.length
					? highlightKeyword(metaParts.join("；"), keyword)
					: undefined,
			} satisfies SearchResult;
		})
		.filter((item): item is SearchResult => item !== null);
};

const previewLimit = 5;

function cancelPending() {
	requestId++;
	clearTimeout(debounceTimer);
	isSearching = false;
}

function closePanel(clear = false) {
	cancelPending();
	open = false;
	if (clear) {
		keyword = "";
		result = [];
		total = 0;
	}
}

function dismissOutside(event: Event) {
	if (!open) return;
	const path = event.composedPath();
	if (!path.includes(panel) && !path.includes(desktopBar) && !path.includes(toggle)) {
		closePanel();
	}
}

async function runSearch(query: string, id: number) {
	try {
		const pagefind = await loadPagefind();
		if (id !== requestId) return;
		const response = await pagefind?.search(query);
		if (id !== requestId) return;
		if (response?.results.length) {
			// Only fetch the five excerpts that the dropdown can show.
			const items = await Promise.all(
				response.results.slice(0, previewLimit).map(async (hit) => {
					const { url, meta, excerpt } = await hit.data();
					return {
						url,
						meta: { title: highlightKeyword(meta?.title || url, query) },
						excerpt: highlightExcerpt(excerpt, query),
					};
				}),
			);
			if (id !== requestId) return;
			total = response.results.length;
			result = items;
		} else {
			const items = await searchLocalPosts(query);
			if (id !== requestId) return;
			total = items.length;
			result = items.slice(0, previewLimit);
		}
	} catch (error) {
		if (id !== requestId) return;
		console.error("Search error:", error);
		result = [];
		total = 0;
	} finally {
		if (id === requestId) isSearching = false;
	}
}

function updateQuery(value: string) {
	cancelPending();
	keyword = value;
	const query = value.trim();
	open = !!query || !!toggle.offsetWidth;
	result = [];
	total = 0;
	panel.scrollTop = 0;
	if (!query) return;
	isSearching = true;
	const id = requestId;
	debounceTimer = setTimeout(() => void runSearch(query, id), 220);
}

function focusDesktop() {
	void loadPagefind();
	if (!open && keyword.trim()) updateQuery(keyword);
}

function togglePanel() {
	if (open) {
		closePanel();
		return;
	}
	void loadPagefind();
	updateQuery(keyword);
	void tick().then(() => mobileInput.focus({ preventScroll: true }));
}

function clearQuery(input: HTMLInputElement) {
	updateQuery("");
	input.focus({ preventScroll: true });
}

function handleResultClick(event: MouseEvent, targetUrl: string) {
	if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
	event.preventDefault();
	closePanel(true);
	navigateToPage(targetUrl);
}

function handleKeys(event: KeyboardEvent) {
	if (event.isComposing || !open || event.defaultPrevented) return;
	const target = event.target;
	if (!(target instanceof HTMLElement)) return;
	const input = toggle.offsetWidth ? mobileInput : desktopInput;
	if (event.key === "Escape") {
		event.preventDefault();
		if (toggle.offsetWidth) toggle.focus({ preventScroll: true });
		else desktopInput.focus({ preventScroll: true });
		closePanel();
		return;
	}
	if (target === input && event.key === "Enter" && keyword.trim()) {
		event.preventDefault();
		const href = getSearchUrl(keyword);
		closePanel(true);
		navigateToPage(href);
		return;
	}
	if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
	const links = Array.from(panel.querySelectorAll<HTMLAnchorElement>("a[href]"));
	if (!links.length) return;
	const index = links.findIndex((item) => item === target);
	if (target !== input && index === -1) return;
	event.preventDefault();
	const next = event.key === "ArrowDown" ? index + 1 : (index < 0 ? links.length : index) - 1;
	(links[next] ?? input).focus();
}

onDestroy(cancelPending);
</script>

<svelte:window
	on:click|capture={dismissOutside}
	on:focusin={dismissOutside}
	on:keydown={handleKeys}
/>

<div id="search-bar" class="search-bar hidden lg:flex items-center" bind:this={desktopBar}>
	<Icon icon="material-symbols:search" />
	<input
		bind:this={desktopInput}
		type="search"
		aria-label={i18n(I18nKey.search)}
		aria-controls="search-panel"
		placeholder={i18n(I18nKey.search)}
		autocomplete="off"
		value={keyword}
		on:input={(event) => updateQuery(event.currentTarget.value)}
		on:focus={focusDesktop}
		on:click={focusDesktop}
	/>
	{#if keyword}
		<button type="button" class="search-clear" aria-label="清空搜索" on:click={() => clearQuery(desktopInput)}>
			<Icon icon="material-symbols:close-rounded" />
		</button>
	{/if}
</div>

<button
	bind:this={toggle}
	type="button"
	on:click={togglePanel}
	aria-label={i18n(I18nKey.search)}
	aria-expanded={open}
	aria-controls="search-panel"
	id="search-switch"
	class="btn-plain scale-animation rounded-lg w-11 h-11 active:scale-90"
>
	<Icon icon="material-symbols:search" />
</button>

<div
	bind:this={panel}
	id="search-panel"
	class="float-panel search-panel absolute"
	class:float-panel-closed={!open}
	inert={!open}
>
	<div id="search-bar-inside" class="flex lg:hidden">
		<Icon icon="material-symbols:search" />
		<input
			bind:this={mobileInput}
			type="search"
			aria-label={i18n(I18nKey.search)}
			aria-controls="search-matches"
			placeholder={i18n(I18nKey.search)}
			autocomplete="off"
			enterkeyhint="search"
			value={keyword}
			on:input={(event) => updateQuery(event.currentTarget.value)}
		/>
		{#if keyword}
			<button type="button" class="search-clear" aria-label="清空搜索" on:click={() => clearQuery(mobileInput)}>
				<Icon icon="material-symbols:close-rounded" />
			</button>
		{/if}
	</div>

	<div id="search-matches" aria-busy={isSearching}>
		{#if isSearching}
			<div class="search-status" role="status">
				<Icon icon="svg-spinners:ring-resize" />
				{i18n(I18nKey.searchLoading)}
			</div>
		{:else if result.length}
			<div class="search-results">
				{#each result as item}
					<a href={item.url} on:click={(event) => handleResultClick(event, item.url)} class="search-result-item">
						<span class="result-icon"><Icon icon="material-symbols:article-outline" /></span>
						<span class="result-copy">
							<span class="search-result-title">{@html item.meta.title}</span>
							{#if item.content}
								<span class="search-result-meta">{@html item.content}</span>
							{/if}
							{#if item.excerpt}
								<span class="search-result-snippet">{@html item.excerpt}</span>
							{/if}
						</span>
						<span class="result-arrow"><Icon icon="material-symbols:chevron-right-rounded" /></span>
					</a>
				{/each}
			</div>
			{#if total > previewLimit}
				<a href={getSearchUrl(keyword)}
					on:click={(event) => handleResultClick(event, getSearchUrl(keyword))}
					class="search-more-link">
					{i18n(I18nKey.searchViewMore).replace("{count}", String(total - previewLimit))}
					<Icon icon="material-symbols:arrow-right-alt-rounded" />
				</a>
			{/if}
		{:else}
			<div class="search-status" role="status">
				<Icon icon="material-symbols:search" />
				{i18n(keyword.trim() ? I18nKey.searchNoResults : I18nKey.searchTypeSomething)}
			</div>
		{/if}
	</div>
</div>

<style>
	.search-bar {
		position: relative;
		flex: none;
	}

	.search-bar > :global(.inline-icon) {
		position: absolute;
		pointer-events: none;
	}

	input {
		background: transparent;
		height: 100%;
		min-width: 0;
		outline: none;
	}

	input::-webkit-search-cancel-button { appearance: none; }

	.search-clear {
		display: grid;
		place-items: center;
		border-radius: 50%;
		width: 28px;
		height: 28px;
		color: var(--nav-fg-2);
		flex: none;
	}
	.search-bar .search-clear {
		position: absolute;
		right: 3px;
	}

	.search-clear:is(:hover, :focus-visible) {
		color: var(--nav-accent-primary);
		background: var(--nav-tint);
	}
	.search-clear:focus-visible,
	.search-panel a:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: -2px;
	}

	.search-panel {
		--search-ink: var(--nav-fg-0, var(--text-color));
		--search-muted: color-mix(in oklab, var(--nav-fg-1) 75%, var(--nav-fg-2));
		--search-accent: var(--nav-accent-primary, var(--primary));
		box-sizing: border-box;
		right: 14px;
		width: min(32rem, calc(100vw - 2rem));
		max-height: calc(100dvh - 96px);
		padding: 7px;
		overflow: hidden auto;
		scrollbar-width: thin;
		scrollbar-color: var(--nav-rule) transparent;
		overscroll-behavior: contain;
		text-align: left;
		white-space: normal;
		font-family: var(--font-active-sans);
		color: var(--search-ink);
		transition: opacity .15s ease, translate .2s ease;
	}
	.search-panel.float-panel-closed { visibility: hidden; }

	#search-bar-inside {
		position: sticky;
		top: -7px;
		z-index: 1;
		align-items: center;
		height: 44px;
		gap: .5rem;
		padding: 0 .45rem 0 .85rem;
		border-radius: 11px;
		background: color-mix(in oklab, var(--primary) 8%, var(--card-bg));
		box-shadow: 0 0 0 7px var(--card-bg);
		color: var(--search-accent);
		margin-bottom: 7px;
	}
	#search-bar-inside:focus-within {
		box-shadow: 0 0 0 7px var(--card-bg), inset 0 0 0 1px color-mix(in oklab, var(--primary) 45%, transparent);
	}
	#search-bar-inside input {
		flex: 1;
		font-size: max(16px, 1rem);
		color: var(--search-ink);
	}
	#search-bar-inside input::placeholder { color: var(--nav-fg-2); }
	#search-bar-inside .search-clear { width: 36px; height: 36px; }

	.search-status, .search-more-link {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: .45rem;
		font-size: max(14px, .875rem);
	}
	.search-status {
		min-height: 3.75rem;
		color: var(--nav-fg-2);
	}

	.search-results {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1px;
	}
	.search-result-item {
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr) 1rem;
		align-items: start;
		gap: .72rem;
		padding: .9rem .72rem;
		border-radius: 11px;
		text-decoration: none;
		transition: background-color .16s;
	}
	.search-result-item + .search-result-item {
		background-image: linear-gradient(var(--nav-rule), var(--nav-rule));
		background-size: calc(100% - 4.2rem) 1px;
		background-position: right .8rem top;
		background-repeat: no-repeat;
	}
	.result-icon {
		display: grid;
		width: 2rem;
		height: 2rem;
		place-items: center;
		border-radius: 10px;
		background: var(--nav-tint);
		color: var(--search-accent);
	}
	.result-icon :global(.inline-icon) { font-size: 1.21rem; }
	.result-arrow {
		color: var(--nav-fg-2);
		opacity: .65;
		align-self: center;
		display: flex;
	}
	.result-copy { min-width: 0; overflow-wrap: anywhere; }
	.search-result-title {
		display: block;
		color: var(--search-ink);
		font-size: max(16px, 1rem);
		font-weight: 700;
		line-height: 1.5;
		letter-spacing: normal;
		white-space: normal;
		text-wrap: pretty;
		word-break: keep-all;
	}

	.search-result-snippet, .search-result-meta {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		margin-top: .25rem;
		color: var(--search-muted);
		line-height: 1.65;
		font-size: max(13px, .86rem);
	}
	.search-result-meta {
		-webkit-line-clamp: 1;
		color: var(--nav-fg-2);
		font-size: max(12px, .76rem);
	}
	.result-copy :global(mark) {
		border-radius: .24em;
		color: color-mix(in oklab, var(--search-accent) 72%, var(--search-ink));
		background: color-mix(in oklab, var(--primary) 20%, transparent);
		box-shadow: 0 0 0 1px color-mix(in oklab, var(--primary) 12%, transparent);
	}
	.search-result-item:is(:hover, :focus-visible) {
		background-color: var(--nav-field);
	}
	.search-result-item:is(:hover, :focus-visible) :is(.search-result-title, .result-arrow) {
		color: var(--search-accent);
		opacity: 1;
	}
	.search-more-link {
		min-height: 42px;
		margin-top: 4px;
		color: var(--search-accent);
		font-weight: 600;
		border-radius: 11px;
		background: var(--nav-field);
		text-decoration: none;
	}
	.search-more-link:is(:hover, :focus-visible) { background: var(--nav-tint); }

	@media (max-width: 1440px) {
		.search-panel { scroll-padding-top: 58px; }
	}
	@media (max-width: 480px) {
		.search-result-item {
			grid-template-columns: 1.65rem minmax(0, 1fr);
			gap: .5rem;
			padding: .8rem .5rem;
		}
		.result-icon { width: 1.65rem; height: 1.65rem; border-radius: 8px; }
		.result-icon :global(.inline-icon) { font-size: 1.06rem; }
		.result-arrow { display: none; }
		.search-result-item + .search-result-item { background-size: calc(100% - 3.4rem) 1px; }
	}
	@media (prefers-reduced-motion: reduce) {
		.search-panel, .search-result-item { transition: none; }
	}
</style>
