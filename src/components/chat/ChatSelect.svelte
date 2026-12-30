<script lang="ts" generics="T extends string | number">
import { onMount, tick } from "svelte";

let {
	value = $bindable<T>(),
	options,
	label,
	disabled = false,
	compact = false,
	placeholder = "请选择",
	onValueChange,
}: {
	value: T;
	options: { value: T; label: string }[];
	label: string;
	disabled?: boolean;
	compact?: boolean;
	placeholder?: string;
	onValueChange?: (value: T) => void;
} = $props();
const uid = $props.id();
let trigger: HTMLButtonElement;
let menu: HTMLDivElement;
let open = $state(false);
let active = $state(0);
let left = $state(0);
let top = $state(0);
let width = $state(100);
let maxHeight = $state(240);
let typeahead = "";
let typedAt = 0;
const selected = $derived(options.find((option) => option.value === value));
function close(restore = false) {
	if (menu?.matches(":popover-open")) menu.hidePopover();
	open = false;
	if (restore) trigger.focus();
}
async function focusOption(index: number) {
	active = Math.max(0, Math.min(options.length - 1, index));
	await tick();
	const item =
		menu.querySelectorAll<HTMLButtonElement>("[role=option]")[active];
	item?.focus({ preventScroll: true });
	item?.scrollIntoView({ block: "nearest" });
}
async function show() {
	if (disabled || !options.length) return;
	const bounds = trigger.getBoundingClientRect();
	const viewport = window.visualViewport?.height ?? window.innerHeight;
	width = Math.min(bounds.width, window.innerWidth - 16);
	left = Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8));
	const below = viewport - bounds.bottom - 14;
	const above = bounds.top - 14;
	const downward = below >= 160 || below >= above;
	maxHeight = Math.max(64, Math.min(260, downward ? below : above));
	top = downward
		? bounds.bottom + 6
		: Math.max(
				8,
				bounds.top - 6 - Math.min(maxHeight, options.length * 40 + 12),
			);
	open = true;
	menu.showPopover();
	await tick();
	if (!downward)
		top = Math.max(8, bounds.top - 6 - menu.getBoundingClientRect().height);
	await focusOption(
		Math.max(
			0,
			options.findIndex((option) => option.value === value),
		),
	);
}
function choose(index: number) {
	if (!options[index]) return;
	value = options[index].value;
	onValueChange?.(value);
	close(true);
}
function keydown(event: KeyboardEvent) {
	if (event.key === "Escape" && open) {
		event.preventDefault();
		event.stopPropagation();
		close(true);
		return;
	}
	if (event.key === "Tab") {
		close(true);
		return;
	}
	if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
		event.preventDefault();
		if (!open) {
			void show().then(() => {
				if (event.key === "Home") return focusOption(0);
				if (event.key === "End") return focusOption(options.length - 1);
			});
			return;
		}
		void focusOption(
			event.key === "Home"
				? 0
				: event.key === "End"
					? options.length - 1
					: (active + (event.key === "ArrowDown" ? 1 : -1) + options.length) %
						options.length,
		);
		return;
	}
	if (event.key === "Enter" || event.key === " ") {
		event.preventDefault();
		if (open) choose(active);
		else void show();
		return;
	}
	if (
		event.key.length === 1 &&
		event.key !== " " &&
		!event.ctrlKey &&
		!event.metaKey &&
		!event.altKey
	) {
		typeahead = Date.now() - typedAt > 700 ? event.key : typeahead + event.key;
		typedAt = Date.now();
		const index = options.findIndex((option) =>
			option.label
				.toLocaleLowerCase()
				.startsWith(typeahead.toLocaleLowerCase()),
		);
		if (index >= 0) {
			event.preventDefault();
			if (open) void focusOption(index);
			else {
				value = options[index].value;
				onValueChange?.(value);
			}
		}
	}
}
onMount(() => {
	const reposition = () => close();
	const scroll = (event: Event) => {
		if (!(event.target instanceof Node) || !menu.contains(event.target))
			close();
	};
	window.addEventListener("resize", reposition);
	document.addEventListener("scroll", scroll, true);
	return () => {
		close();
		window.removeEventListener("resize", reposition);
		document.removeEventListener("scroll", scroll, true);
	};
});
</script>

<div class="select-control" class:compact>
	<button bind:this={trigger} type="button" class="select-trigger" role="combobox" aria-label={label} aria-expanded={open} aria-controls={`${uid}-options`} aria-haspopup="listbox" disabled={disabled || !options.length} onclick={() => { if (open) close(true); else void show(); }} onkeydown={keydown}><span>{selected?.label ?? placeholder}</span><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg></button>
	<div bind:this={menu} class="select-menu" id={`${uid}-options`} role="listbox" aria-label={label} tabindex="-1" popover="auto" style={`left:${left}px;top:${top}px;width:${width}px;max-height:${maxHeight}px`} ontoggle={(event) => open = event.newState === "open"} onkeydown={keydown}>
		{#each options as option, index (option.value)}<button type="button" role="option" aria-selected={option.value === value} tabindex="-1" class:active={index === active} class:selected={option.value === value} onclick={() => choose(index)}><span>{option.label}</span>{#if option.value === value}<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8 3 3 6-6" /></svg>{/if}</button>{/each}
	</div>
</div>

<style>
	.select-control { min-width: 0; width: 100%; }.select-control.compact { width: auto; flex-shrink: 0; }
	.select-trigger { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 38px; padding: 8px 11px; border: 1px solid #e7d9e380; border-radius: 11px; color: var(--settings-ink, var(--profile-ink, var(--deep-text, #465570))); background: linear-gradient(125deg, color-mix(in srgb, var(--card-bg) 94%, #fce9f2), var(--card-bg)); box-shadow: inset 0 1px 0 #ffffff80; font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
	.select-trigger > span { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }.select-trigger > svg { flex-shrink: 0; color: #9a9fb5; transition: transform .18s; }.select-trigger[aria-expanded=true] > svg { transform: rotate(180deg); }.select-trigger:disabled { opacity: .5; cursor: not-allowed; }
	.select-trigger:focus-visible { outline: 2px solid color-mix(in srgb, var(--primary) 65%, transparent); outline-offset: 3px; }.select-trigger[aria-expanded=true] { border-color: #a7c8ef99; box-shadow: 0 0 0 3px #a7c8ef15; }
	.select-menu { position: fixed; box-sizing: border-box; margin: 0; padding: 5px; border: 1px solid #e7d9e399; border-radius: 14px; background: color-mix(in srgb, var(--card-bg) 97%, #fff1f7); color: var(--settings-ink, var(--profile-ink, var(--deep-text, #465570))); box-shadow: 0 10px 30px #52678826, inset 0 1px 0 #ffffffb3; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; font-size: 12px; }
	.select-menu > button { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 36px; width: 100%; padding: 8px 10px; border: 0; border-radius: 9px; color: inherit; background: transparent; font: inherit; text-align: left; cursor: pointer; }.select-menu > button > span { overflow-wrap: anywhere; }.select-menu > button > svg { flex-shrink: 0; }.select-menu > button.selected { color: #527fb5; background: #dcecff80; font-weight: 600; }.select-menu > button:hover, .select-menu > button:focus-visible { background: #f4e9f180; outline: none; }.select-menu > button.selected:hover, .select-menu > button.selected:focus-visible { background: #dcecffb3; }
	:global(.dark) .select-trigger { border-color: #d9b9d030; box-shadow: inset 0 1px 0 #ffffff08; }:global(.dark) .select-menu { border-color: #d9b9d04d; box-shadow: 0 12px 34px #0005; }:global(.dark) .select-menu > button.selected { background: #6c99ce29; color: #aed3ff; }:global(.dark) .select-menu > button:hover, :global(.dark) .select-menu > button:focus-visible { background: #d0a8c01f; }
	@media (pointer: coarse) { .select-trigger, .select-menu > button { min-height: 44px; } }@media (prefers-reduced-motion: reduce) { .select-trigger > svg { transition: none; } }
</style>
