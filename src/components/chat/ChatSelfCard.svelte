<script lang="ts">
	import { fade } from "svelte/transition";
	import type { ChatProgress, ChatUser } from "@/types/chat";
	import { chatBioPreview, openChatProfile } from "@/utils/chat-profile";
	import { chatStartupFadeDuration } from "@/utils/chat-startup";
	import Icon from "@/components/common/Icon.svelte";
	import ChatAvatar from "./ChatAvatar.svelte";
	import ChatLoadingSkeleton from "./ChatLoadingSkeleton.svelte";

	let { person, bio, progress, pending, offline, onjoin, onsearch, onlatest }: {
		person: ChatUser | null;
		bio?: string;
		progress?: ChatProgress | null;
		pending: boolean;
		offline: boolean;
		onjoin: () => void;
		onsearch: () => void;
		onlatest: () => void;
	} = $props();
	const bioPreview = $derived(chatBioPreview(bio ?? ""));
	const status = $derived(!pending && offline ? "短暂失联" : "");
	const visitor = $derived(!person && !pending && !offline);
	const numberFormat = new Intl.NumberFormat("zh-CN");
	const cover = `url("${import.meta.env.BASE_URL}images/chat/tingyu-banner-v2.webp")`;
	const crown = `${import.meta.env.BASE_URL}images/chat/profile-crown-sticker.webp`;
	const namePaper = `url("${import.meta.env.BASE_URL}images/chat/profile-name-paper.webp")`;
	const levelSticker = `url("${import.meta.env.BASE_URL}images/chat/profile-level-sticker.webp")`;
	const levelTitles = [
		"初来避雨", "一盏新茶", "檐下小坐", "窗边茶友", "雨声渐熟",
		"听雨常客", "茶桌熟面", "临窗续杯", "踏雨赴约", "茶室故友",
		"围炉煮雨", "添茶留座", "夜雨掌灯", "一壶话长", "满座茶香",
		"茶叙知己", "雨夜故人", "一席听雨", "长灯候友", "听雨长相伴",
	];
	const levelTitle = $derived(progress && levelTitles[Math.floor((progress.level - 1) / 5)]);
	const actionIconBase = `${import.meta.env.BASE_URL}images/chat/profile-action-`;
</script>

<section class="self-card" class:visitor aria-label="我的茶室" aria-busy={pending}>
	<div class="cover content-layer" class:loading={pending} style:--profile-cover={cover} aria-hidden="true"></div>
	<div class="card-body content-layer" class:loading={pending} inert={pending || Boolean(status)}>
		{#if visitor}
			<div class="welcome">
				<strong>欢迎来听雨</strong>
				<p>先看看大家在聊什么，取个昵称就能一起聊。</p>
			</div>
		{:else}
		<header>
			<div class="avatar">
				{#if person}<ChatAvatar {person} round />{/if}
				<img class="crown-sticker" src={crown} alt="" width="112" height="102" decoding="async" />
			</div>
			<div class="identity">
				<h4 title={person?.nick} style:--name-paper={namePaper}>{person?.nick ?? "\u00a0"}</h4>
			</div>
		</header>
		<p class="bio" class:empty={!bioPreview} title={bio} aria-hidden={!bioPreview}><span>{bioPreview}</span></p>
		<div class="activity">
			<div class="activity-summary">
				<strong class="level-title" style:--level-sticker={levelSticker}>{levelTitle}</strong>
				<span class="message-count">累计发言 <strong>{progress ? numberFormat.format(progress.messageCount) : "—"}</strong> 条</span>
			</div>
			{#if progress}
				<progress aria-label="等级经验" aria-valuetext={progress.nextLevelXp === null ? "已满级" : `还差 ${numberFormat.format(progress.nextLevelXp - progress.levelXp)} 点经验升级`} value={progress.nextLevelXp === null ? 1 : progress.levelXp} max={progress.nextLevelXp ?? 1}></progress>
			{:else}
				<span class="progress-placeholder" aria-hidden="true"></span>
			{/if}
			<div class="experience-caption">
				<span title="每发送一个可见字符获得 1 点经验">本级经验</span>
				<span class="experience-value">{!progress ? "—" : progress.nextLevelXp === null ? "已满级" : `${numberFormat.format(progress.levelXp)} / ${numberFormat.format(progress.nextLevelXp)} EXP`}</span>
				<strong class="level-number">Lv.{progress?.level ?? "—"}</strong>
			</div>
		</div>
		{/if}
		<div class="quick-actions" role="group" aria-label="茶室快捷操作">
			<button class="profile-action" type="button" aria-haspopup="dialog" onclick={() => person ? openChatProfile(person.id) : onjoin()}>
				<img src={`${actionIconBase}cat.webp`} alt="" width="26" height="26" decoding="async" />
				{visitor ? "加入茶室" : "个人主页"}
			</button>
			<button type="button" aria-haspopup="dialog" onclick={onsearch}>
				<img src={`${actionIconBase}search.webp`} alt="" width="26" height="26" decoding="async" />
				搜索聊天
			</button>
			<button type="button" onclick={onlatest}>
				<img src={`${actionIconBase}latest.webp`} alt="" width="26" height="26" decoding="async" />
				最新消息
			</button>
		</div>
	</div>
	{#if status}
	<div class="account-overlay">
		<div class="account-badge" role="status">
			<Icon icon="material-symbols:cloud-off-rounded" />
			<span>{status}</span>
		</div>
	</div>
	{/if}
	{#if pending}
		<div class="account-placeholder" out:fade={{ duration: chatStartupFadeDuration() }}>
			<ChatLoadingSkeleton variant="account" />
		</div>
	{/if}
</section>

<style>
	.self-card {
		--paper: #fff8ee;
		--paper-ink: #394b61;
		--paper-muted: #5e626d;
		--stitch: #dda799;
		position: relative;
		isolation: isolate;
		flex-shrink: 0;
		margin: 3px 3px 5px;
		padding: 6px;
		border: 1px solid #eed5c5;
		border-radius: 19px;
		background: radial-gradient(ellipse at 14% 22%, #edbb9c2e, transparent 55%), linear-gradient(145deg, transparent, #f4c4ac24), var(--paper);
		box-shadow: -3px -3px 0 #f3cdd4, 3px 4px 0 #cbdcf4, 0 7px 12px #7b627626;
		color: var(--paper-ink);
		font-family: var(--font-active-sans);
	}
	.self-card::before {
		content: "";
		position: absolute;
		inset: 3px;
		z-index: -1;
		border: 1px dashed var(--stitch);
		border-radius: 16px;
		pointer-events: none;
	}
	.cover {
		position: relative;
		height: 53px;
		border: 2px solid #fffaf5;
		border-radius: 12px 12px 8px 8px;
		background: linear-gradient(0deg, #ffdfca33, transparent 55%), var(--profile-cover) 79% center / auto 100% no-repeat, #e3dfec;
		box-shadow: 0 2px 4px #825c492b;
	}
	.card-body { padding: 0 5px 6px; }
	header { display: flex; align-items: center; gap: 8px; min-height: 39px; }
	.avatar {
		position: relative;
		flex-shrink: 0;
		display: grid;
		place-items: center;
		width: 58px;
		height: 58px;
		margin-top: -21px;
		border: 2px solid #fffaf3;
		border-radius: 50%;
		background: var(--paper);
		box-shadow: 0 2px 6px #78574736;
	}
	.avatar::before {
		content: "";
		position: absolute;
		inset: 3px;
		border: 1px dashed #de8496;
		border-radius: 50%;
		pointer-events: none;
	}
	.crown-sticker {
		position: absolute;
		top: -22px;
		left: 6px;
		width: 34px;
		height: auto;
		filter: drop-shadow(0 1px 2px #7552204d);
		pointer-events: none;
	}
	.identity {
		position: relative;
		flex: 0 1 auto;
		min-width: 0;
		padding-inline-end: 11px;
	}
	.identity::after {
		content: "";
		position: absolute;
		inset-block-start: 1px;
		inset-inline-end: 0;
		width: 16px;
		height: 17px;
		transform: rotate(-18deg);
		background:
			radial-gradient(ellipse 1.6px 3.7px at 24% 23%, #f3bd42 75%, transparent),
			radial-gradient(ellipse 3.4px 1.7px at 66% 49%, #f3bd42 75%, transparent),
			radial-gradient(ellipse 3.6px 1.5px at 59% 81%, #f3bd42 75%, transparent);
		filter: drop-shadow(0 1px 1px #fff9ec);
		pointer-events: none;
	}
	h4 {
		width: fit-content;
		min-width: min(105px, 100%);
		max-width: 100%;
		overflow: hidden;
		margin: 0;
		padding: 9px 10px 12px;
		background: var(--name-paper) center / 100% 100% no-repeat;
		color: #332e3e;
		filter: drop-shadow(0 2px 1px #884e5726);
		font-family: var(--font-active-sans);
		font-size: 18px;
		font-weight: 800;
		line-height: 1.15;
		text-align: center;
		-webkit-text-stroke: .25px currentColor;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.quick-actions {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 5px;
		margin-top: 12px;
	}
	button {
		--button-paper: #d9eaff;
		--button-stitch: #92b8e9;
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-height: 52px;
		padding: 4px 2px 5px;
		border: 2px solid var(--paper-edge, #fffdf8);
		border-radius: 14px;
		background: radial-gradient(circle at 80% 22%, #ffffff8a, transparent 36%), linear-gradient(145deg, #ffffff54, transparent 90%), var(--button-paper);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--button-stitch) 24%, transparent), 0 2px 4px #82676531;
		color: var(--paper-ink);
		font-size: 11px;
		font-weight: 700;
		line-height: 1.2;
		white-space: nowrap;
		cursor: pointer;
	}
	button::after {
		content: "";
		position: absolute;
		inset: 1px;
		border: 1px dashed var(--button-stitch);
		border-radius: 11px;
		pointer-events: none;
	}
	button img { display: block; flex: 0 0 auto; filter: drop-shadow(0 1px 1px #65473d30); }
	.profile-action {
		--button-paper: #f9d4df;
		--button-stitch: #e7a1b4;
	}
	button:last-child {
		--button-paper: #ffe1c5;
		--button-stitch: #eba97e;
	}
	button:hover { box-shadow: inset 0 0 0 1px var(--button-stitch), 0 3px 6px #8267654d; }
	button:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	.bio {
		box-sizing: border-box;
		block-size: calc(2lh + 12px);
		overflow: hidden;
		margin: 8px 0 0;
		padding: 6px 5px 6px 14px;
		border-radius: 2px 4px 3px 2px;
		background: radial-gradient(circle, var(--paper) 2px, transparent 2.7px) -2px 0 / 10px 13px repeat-y, linear-gradient(90deg, #a1b9e5, #a1b9e5) 9px center / 1px calc(100% - 10px) no-repeat, var(--note-paper, #fffcf6);
		box-shadow: 0 2px 4px #8c625928;
		color: var(--paper-muted);
		font-size: 12px;
		line-height: 1.55;
		overflow-wrap: anywhere;
	}
	.bio.empty { visibility: hidden; }
	.bio span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
	.activity {
		margin-top: 10px;
		padding: 8px 9px;
		outline: 1px dashed var(--activity-stitch, #a9bde9);
		outline-offset: -4px;
		border: 2px solid var(--paper-edge, #fffdf8);
		border-radius: 13px 11px 14px 11px;
		background: radial-gradient(ellipse at 25% 100%, #ffffff52, transparent 75%), linear-gradient(145deg, var(--activity-top, #dbe5ff), var(--activity-bottom, #eeebfb));
		box-shadow: 0 2px 4px #82676528;
		font-variant-numeric: tabular-nums;
	}
	.activity-summary { display: flex; align-items: center; justify-content: space-between; gap: 4px; margin-top: -4px; }
	.level-title {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 82px;
		height: 39px;
		padding-bottom: 5px;
		background: var(--level-sticker) center / contain no-repeat;
		color: #325f9d;
		filter: drop-shadow(0 1px 2px #82676536);
		font-size: 11px;
		white-space: nowrap;
	}
	.message-count {
		padding: 2px 5px;
		border: 1px solid var(--paper-edge, #fffdf8);
		border-radius: 3px 5px;
		background: var(--label-paper, #fff0ce);
		box-shadow: 0 1px 3px #82676524;
		color: var(--paper-muted);
		font-size: 11px;
		white-space: nowrap;
		transform: rotate(2deg);
	}
	.message-count strong, .level-number { color: var(--paper-ink); }
	.experience-caption { display: grid; grid-template-columns: minmax(max-content, 1fr) auto minmax(max-content, 1fr); align-items: baseline; gap: 4px; color: var(--paper-muted); font-size: 10px; line-height: 1.3; }
	.experience-value { text-align: center; }
	.level-number { justify-self: end; white-space: nowrap; }
	progress, .progress-placeholder { display: block; width: 100%; height: 9px; margin: 7px 0 5px; appearance: none; overflow: hidden; border: 1px solid var(--paper-edge, #fffdf8); border-radius: 999px; background: var(--progress-track, #cbd4e6); color: #4b92ee; }
	progress::-webkit-progress-bar { background: var(--progress-track, #cbd4e6); }
	progress::-webkit-progress-value { border-radius: 999px; background: linear-gradient(90deg, #4b92ee, #a652e9); }
	progress::-moz-progress-bar { border-radius: 999px; background: linear-gradient(90deg, #4b92ee, #a652e9); }
	.visitor .cover { height: 72px; background-size: cover; }
	.welcome { padding: 14px 6px 0; }
	.welcome strong { font-size: 16px; letter-spacing: .05em; }
	.welcome p { margin: 5px 0 0; color: var(--paper-muted); font-size: 13px; line-height: 1.75; }
	.quick-actions button { font-size: 12px; min-height: 58px; }
	@media (prefers-reduced-motion: no-preference) {
		button { transition: transform 160ms ease-out; }
		@media (hover: hover) { button:hover { transform: translateY(-2px); } }
		button:active { transform: scale(.965); }
	}
	.account-overlay {
		position: absolute;
		inset: 0;
		z-index: 1;
		display: grid;
		place-items: center;
		border: 1px solid var(--account-glass-edge, #ffffff8c);
		border-radius: inherit;
		background: var(--account-glass, #f3f7fa59);
		box-shadow: inset 0 1px 0 var(--account-glass-edge, #ffffff8c);
		backdrop-filter: blur(.28rem) saturate(1.04);
		pointer-events: none;
	}
	.content-layer { opacity: 1; transition: opacity 240ms ease-out; }
	.content-layer.loading { opacity: 0; visibility: hidden; }
	.account-placeholder { position: absolute; inset: 11px; pointer-events: none; }
	.account-badge {
		display: inline-flex;
		align-items: center;
		gap: .5rem;
		padding: .45rem .9rem;
		border: 1px solid var(--account-glass-edge, #ffffff8c);
		border-radius: 999px;
		background: var(--account-badge, #f8fcfedd);
		box-shadow: 0 .4rem 1.1rem #46697b24;
		color: var(--account-ink, #496578);
		font-size: .88rem;
		font-weight: 800;
		white-space: nowrap;
	}
	@media (prefers-reduced-motion: reduce) { .account-overlay, .content-layer { transition: none; } }
	:global(.dark) .self-card {
		--paper: #332d38;
		--paper-ink: #f0e5ef;
		--paper-muted: #d6cad7;
		--paper-edge: #5e5061;
		--stitch: #a57282;
		--note-paper: #403542;
		--activity-top: #343e61;
		--activity-bottom: #473d59;
		--activity-stitch: #7588b7;
		--label-paper: #5b483c;
		--progress-track: #525d79;
		--account-glass-edge: #c9e5ee45;
		--account-glass: #1a2f3b55;
		--account-badge: #314b5aee;
		--account-ink: #e1edf2;
		border-color: #655360;
		box-shadow: -3px -3px 0 #694353, 3px 4px 0 #394765, 0 7px 12px #0005;
	}
	:global(.dark) .cover { border-color: var(--paper-edge); filter: brightness(.82); }
	:global(.dark) .avatar { border-color: var(--paper-edge); }
	:global(.dark) button { --button-paper: #354970; --button-stitch: #7c9acc; background-image: linear-gradient(150deg, #ffffff17, transparent 75%); }
	:global(.dark) .profile-action { --button-paper: #604059; --button-stitch: #a87599; }
	:global(.dark) button:last-child { --button-paper: #644532; --button-stitch: #b78363; }
</style>
