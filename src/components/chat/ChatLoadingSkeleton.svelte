<script lang="ts">
	let { variant }: { variant: "message" | "member" | "composer" | "account" | "music" } = $props();
</script>

{#if variant === "message"}
	<div class="messages" aria-hidden="true">
		{#each [44, 30, 58, 38, 49] as width, index (width)}
			<div class="message" class:own={index === 1 || index === 4} style:--bubble-width={`${width}%`}>
				<span class="shape avatar"></span>
				<div class="message-copy">
					<span class="shape line name"></span>
					<span class="shape bubble"></span>
				</div>
			</div>
		{/each}
	</div>
{:else if variant === "member"}
	<div class="member" aria-hidden="true">
		<span class="shape avatar"></span>
		<div class="member-copy"><span class="shape line"></span><span class="shape line"></span></div>
		<span class="shape badge"></span>
	</div>
{:else if variant === "composer"}
	<div class="composer-placeholder" aria-hidden="true">
		<span class="shape line"></span>
		<div><span class="shape tools"></span><span class="shape send"></span></div>
	</div>
{:else if variant === "account"}
	<div class="account" aria-hidden="true">
		<span class="shape cover"></span>
		<div class="account-name"><span class="shape avatar"></span><span class="shape line"></span></div>
		<span class="shape line account-bio"></span>
		<span class="shape account-activity"></span>
		<div class="account-actions"><span class="shape"></span><span class="shape"></span><span class="shape"></span></div>
	</div>
{:else}
	<div class="music" aria-hidden="true">
		<div class="music-tabs"><span class="shape line"></span><span class="shape line"></span><span class="shape line"></span><span class="shape line"></span></div>
		<div class="music-track">
			<span class="shape album"></span>
			<div class="member-copy"><span class="shape line"></span><span class="shape line"></span></div>
			<span class="shape progress"></span>
		</div>
		<div class="lyrics">
			{#each [56, 73, 47, 78, 62] as width (width)}
				<span class="shape line" style:width={`${width}%`}></span>
			{/each}
		</div>
	</div>
{/if}

<style>
	.shape { display: block; background: color-mix(in srgb, var(--text-color, #334155) 11%, var(--card-bg, #fff)); border-radius: 8px; }
	.line { height: 8px; border-radius: 999px; }
	.avatar { flex-shrink: 0; width: 32px; height: 32px; border-radius: 50%; }
	.messages { display: grid; gap: 22px; }
	.message { display: flex; align-items: flex-start; gap: 12px; }
	.message.own { flex-direction: row-reverse; }
	.message-copy { width: var(--bubble-width); max-width: 380px; display: grid; gap: 8px; }
	.own .message-copy { justify-items: end; }
	.message .avatar { width: 40px; height: 40px; }
	.name { width: min(62%, 86px); }
	.bubble { width: 100%; height: 36px; border-radius: 13px; }
	.member { display: flex; align-items: center; gap: 8px; }
	.member-copy { display: grid; flex: 1; gap: 6px; }
	.member-copy > .line:first-child { width: 64%; }
	.member-copy > .line:last-child { width: 44%; height: 6px; }
	.badge { width: 33px; height: 15px; border-radius: 999px; }
	.composer-placeholder { display: grid; align-content: space-between; gap: 20px; min-height: 82px; }
	.composer-placeholder > .line { width: min(65%, 212px); }
	.composer-placeholder > div { display: flex; align-items: center; justify-content: space-between; }
	.tools { width: 112px; height: 14px; }
	.send { width: 75px; height: 33px; border-radius: 999px; }
	.account { display: flex; flex-direction: column; gap: 11px; height: 100%; }
	.cover { height: 49px; }
	.account-name { display: flex; align-items: center; gap: 10px; padding: 0 6px; }
	.account-name .avatar { width: 46px; height: 46px; }
	.account-name .line { width: min(60%, 94px); height: 13px; }
	.account-bio { width: 72%; margin: 5px 7px; }
	.account-activity { min-height: 62px; flex: 1; }
	.account-actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
	.account-actions > span { height: 39px; }
	.music { display: grid; gap: 15px; padding: 0 14px; }
	.music-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; padding: 14px 10px; }
	.music-track { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px; border: 1px solid color-mix(in srgb, currentColor 8%, transparent); border-radius: 16px; }
	.album { width: 64px; height: 64px; border-radius: 12px; }
	.progress { width: 100%; height: 5px; border-radius: 999px; }
	.lyrics { display: grid; justify-items: center; gap: 16px; margin-top: 20px; }
</style>
