<script lang="ts">
import { onMount, tick } from "svelte";
import Icon from "@/components/common/Icon.svelte";

type Mode = "all" | "one" | "shuffle";
let { id, value, disabled = false, busy = false, compact = false, onselect }: {
	id: string;
	value: Mode;
	disabled?: boolean;
	busy?: boolean;
	compact?: boolean;
	onselect: (value: Mode) => void;
} = $props();
const modes = [
	{ value: "all", label: "列表循环", description: "按队列顺序循环播放" },
	{ value: "one", label: "单曲循环", description: "重复播放当前歌曲" },
	{ value: "shuffle", label: "随机循环", description: "随机排序后循环播放" },
] as const;
let open = $state(false);
let root = $state<HTMLDivElement>();
let trigger = $state<HTMLButtonElement>();

async function toggle() {
	if (disabled || busy) return;
	open = !open;
	if (open) {
		await tick();
		root?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
	}
}
function close(restoreFocus = false) {
	open = false;
	if (restoreFocus) trigger?.focus({ preventScroll: true });
}
function choose(mode: Mode) {
	if (disabled || busy) return;
	close(true);
	if (mode !== value) onselect(mode);
}
function menuKeys(event: KeyboardEvent) {
	if (event.key === "Escape") { event.preventDefault(); close(true); return; }
	if (event.key === "Tab") { close(true); return; }
	const options = Array.from(root?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []);
	if (!options.length) return;
	const index = options.indexOf(document.activeElement as HTMLButtonElement);
	let next: number;
	if (event.key === "ArrowDown") next = (index + 1) % options.length;
	else if (event.key === "ArrowUp") next = (index - 1 + options.length) % options.length;
	else if (event.key === "Home") next = 0;
	else if (event.key === "End") next = options.length - 1;
	else return;
	event.preventDefault();
	options[next]?.focus({ preventScroll: true });
}
onMount(() => {
	const dismiss = (event: PointerEvent) => {
		if (event.target instanceof Node && !root?.contains(event.target)) close();
	};
	document.addEventListener("pointerdown", dismiss);
	return () => document.removeEventListener("pointerdown", dismiss);
});
</script>

<div class="mode-control" class:compact bind:this={root}>
	<button type="button" class="mode-toggle" bind:this={trigger} aria-label="循环模式" aria-haspopup="menu" aria-expanded={open} aria-controls={id} aria-disabled={disabled || busy} title={`当前：${modes.find((mode) => mode.value === value)?.label}`} {disabled} onclick={() => void toggle()} onkeydown={(event) => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); if (!open) void toggle(); } }}>
		<Icon icon="mingcute:repeat-line" /><span>循环模式</span><Icon icon="mingcute:down-line" />
	</button>
	{#if open}
		<div {id} class="mode-menu" role="menu" aria-label="播放模式" tabindex="-1" onkeydown={menuKeys}>
			{#each modes as mode}
				<button type="button" role="menuitemradio" aria-checked={value === mode.value} tabindex={value === mode.value ? 0 : -1} class:selected={value === mode.value} {disabled} onclick={() => choose(mode.value)}>
					<span class="mode-option-icon"><Icon icon={mode.value === "shuffle" ? "mingcute:shuffle-line" : "mingcute:repeat-line"} /></span>
					<span class="mode-option-copy"><strong>{mode.label}</strong><small>{mode.description}</small></span>
					<span class="mode-check" aria-hidden="true">{value === mode.value ? "✓" : ""}</span>
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.mode-control { position: relative; width: 100%; min-width: 0; }
	button { box-sizing: border-box; border: 0; background: transparent; font: inherit; cursor: pointer; }
	button:disabled { opacity: .45; cursor: default; }
	.mode-toggle { display: flex; align-items: center; justify-content: center; gap: 5px; width: 100%; min-height: 28px; padding: 4px 2px; color: inherit; font: inherit; white-space: nowrap; border-radius: 8px; }
	.mode-toggle :global(.inline-icon) { font-size: 15px; }
	.mode-toggle > :global(.inline-icon:last-child) { font-size: 10px; transition: transform .18s; }
	.mode-toggle[aria-expanded="true"] { color: var(--accent, #588ed0); }
	.mode-toggle[aria-expanded="true"] > :global(.inline-icon:last-child) { transform: rotate(180deg); }
	.mode-toggle:focus-visible { outline: 2px solid var(--accent, #588ed0); outline-offset: -2px; }
	.mode-menu { position: absolute; z-index: 10; bottom: calc(100% + 12px); left: 50%; transform: translateX(-50%); box-sizing: border-box; width: 206px; padding: 6px; border: 1px solid #bdd0e653; border-radius: 16px; background: color-mix(in srgb, var(--card-bg, #fff) 97%, #dce7fa); box-shadow: 0 8px 28px #657ea52b, inset 0 1px 0 #ffffffb3; }
	.mode-menu button { display: flex; align-items: center; gap: 9px; width: 100%; padding: 10px 9px; border-radius: 11px; color: #6d819d; text-align: left; }
	.mode-menu button:hover, .mode-menu button:focus-visible { background: #b0c9ee20; outline: none; }
	.mode-menu button.selected { background: linear-gradient(110deg, #dceafb91, #eee5f86b); color: #527db6; }
	.mode-option-icon { display: grid; place-items: center; width: 26px; height: 26px; flex-shrink: 0; border-radius: 9px; background: #9bbbe715; }
	.mode-option-icon :global(.inline-icon) { font-size: 15px; }
	.mode-option-copy { display: flex; flex-direction: column; gap: 3px; flex: 1; }
	.mode-option-copy strong { font-size: 11px; font-weight: 600; }
	.mode-option-copy small { font-size: 9px; opacity: .65; }
	.mode-check { width: 12px; color: var(--accent, #588ed0); font-size: 12px; }
	.compact { width: auto; flex-shrink: 0; color: #7a8da8; font-size: 8px; }
	.compact .mode-toggle { min-height: 20px; gap: 3px; padding: 3px 5px; border: 1px solid #adc4e11c; border-radius: 999px; background: #8eadd909; }
	.compact .mode-toggle :global(.inline-icon) { font-size: 10px; }
	.compact .mode-menu { top: calc(100% + 8px); bottom: auto; }
	:global(.dark) .mode-menu { border-color: #aec7e333; box-shadow: 0 8px 28px #080d2459, inset 0 1px 0 #ffffff0d; }
	:global(.dark) .mode-menu button { color: #becde4; }
	:global(.dark) .mode-menu button.selected { background: linear-gradient(110deg, #40648b66, #655b8560); color: #d6e5ff; }
	:global(.dark) .mode-option-copy small { color: var(--music-muted, #b2bfd2); opacity: 1; }
	:global(.dark) .compact { color: var(--music-muted, #b2bfd2); }
	:global(.dark) .compact .mode-toggle { border-color: #aac0df29; background: #c3d6f009; }
	@media (prefers-reduced-motion: reduce) { .mode-toggle > :global(.inline-icon:last-child) { transition: none; } }
</style>
