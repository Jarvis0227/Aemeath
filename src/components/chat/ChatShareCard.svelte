<script lang="ts">
	import type { ChatMessage, ChatShareOption } from "@/types/chat";
	import ChatArticleShareCard from "./ChatArticleShareCard.svelte";
	import ChatFriendShareCard from "./ChatFriendShareCard.svelte";

	let { message, catalog, autoLoad }: {
		message: ChatMessage;
		catalog: ChatShareOption[];
		autoLoad: boolean;
	} = $props();

	const share = $derived(message.share);
	const friendKey = (url: string) => url.replace(/^https?:\/\/(?:www\.)?/iu, "").replace(/\/+$/u, "").toLowerCase();
	const option = $derived(share && catalog.find(item => item.kind === share.kind
		&& (item.kind === "friend" ? friendKey(item.url) === friendKey(share.url) : item.url === share.url)));
	const friend = $derived(share?.kind === "friend");
	let reveal = $state(false);
	let failed = $state<string[]>([]);
	const picture = $derived((share?.friendCircle ? [option?.preview] : [message.matrixInline?.[0]?.url, option?.preview, share?.image])
		.find(source => source && !failed.includes(source)));
	const showImage = $derived(picture && (autoLoad || reveal) ? picture : "");
	function failImage(source: string) {
		if (source && !failed.includes(source)) failed.push(source);
	}
</script>

{#if friend && option?.friendDetails}
	<ChatFriendShareCard friend={option} details={option.friendDetails} image={showImage}
		canReveal={Boolean(picture && !autoLoad && !reveal)} onreveal={() => { reveal = true; }} onimageerror={failImage} />
{:else if share?.kind === "article"}
	<ChatArticleShareCard {share} category={share.friendCircle ? "友链朋友圈" : option?.kind === "article" ? option.category : undefined}
		date={share.friendCircle?.date || (option?.kind === "article" ? option.date : undefined)} image={showImage}
		canReveal={Boolean(picture && !autoLoad && !reveal)} onreveal={() => { reveal = true; }} onimageerror={failImage} />
{:else if share}
	<div class="share-card" class:friend>
		{#if friend}
			<span class="card-surface">
				{#if showImage}<img src={showImage} alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async" />{/if}
			</span>
		{/if}
		<a href={share.url} target="_blank" rel="noopener noreferrer" class="share-link">
			{#if showImage}
				<img class="card-image" src={showImage} alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async" onerror={(event) => {
					failImage(event.currentTarget.getAttribute("src") || "");
				}} />
			{/if}
			<span class="copy">
				<strong>{share.title}</strong>
				{#if share.description}<span class="description">{share.description}</span>{/if}
			</span>
			<span class="footer">
				<span class="label">{friend ? "友链分享" : "文章分享"}</span>
				<span class="domain">{new URL(share.url).hostname}</span>
			</span>
		</a>
		{#if picture && !autoLoad && !reveal}
			<button type="button" class="load-image" onclick={() => { reveal = true; }}>加载{friend ? "头像" : "封面"}</button>
		{/if}
	</div>
{/if}

<style>
	.share-card { position: relative; isolation: isolate; width: min(22rem, 62vw); max-width: 100%; overflow: hidden; border: 1px solid var(--tea-line); border-radius: 12px; background: var(--card-bg); color: var(--tea-text); }
	.share-card:is(:hover, :focus-within) { border-color: var(--primary); }
	.share-link { position: relative; display: grid; min-width: 0; color: inherit; text-decoration: none; }
	.share-link:focus-visible { outline: 2px solid var(--primary); outline-offset: -3px; border-radius: inherit; }
	.card-image { display: block; width: 100%; aspect-ratio: 2 / 1; object-fit: cover; background: var(--tea-soft); }
	.copy { display: grid; min-width: 0; gap: 4px; padding: 10px 12px; }
	.copy strong { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 14px; line-height: 1.35; }
	.description { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3; color: var(--tea-muted); font-size: 12px; line-height: 1.55; }
	.footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 12px; border-top: 1px solid var(--tea-line); font-size: 10px; color: var(--tea-muted); }
	.label { flex: none; padding: 0 5px; border-radius: 5px; background: var(--tea-soft); color: var(--tea-text); font-weight: 650; }
	.domain { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.friend .share-link { grid-template-columns: auto minmax(0, 1fr); align-items: center; }
	.friend .copy { grid-column: 2; }
	.friend .footer, .friend .copy:first-child { grid-column: 1 / -1; }
	.friend .card-image { width: 48px; aspect-ratio: 1; margin: 10px 0 10px 11px; border: 1px solid color-mix(in srgb, var(--primary) 22%, var(--tea-line)); border-radius: 10px; box-shadow: 0 2px 9px color-mix(in srgb, var(--primary) 20%, transparent); }
	.friend .description { -webkit-line-clamp: 2; }
	.card-surface { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
	.card-surface img { width: 65%; height: 100%; object-fit: cover; opacity: 0.13; mask-image: linear-gradient(to right, black 20%, transparent 100%); }
	.load-image { position: relative; padding: 5px 12px; color: var(--tea-muted); font-size: 11px; }
</style>
