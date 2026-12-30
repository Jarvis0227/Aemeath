<script lang="ts">
	import { onMount, tick } from "svelte";
	import Icon from "@/components/common/Icon.svelte";
	type Option = { value: string; label: string; disabled?: boolean };
	let { value, options, label, disabled = false, onchange }: {
		value: string; options: Option[]; label: string; disabled?: boolean;
		onchange: (value: string) => void;
	} = $props();
	const id = $props.id();
	let root: HTMLDivElement;
	let trigger: HTMLButtonElement;
	let menu: HTMLDivElement;
	let open = $state(false);
	let left = $state(0), top = $state(0), width = $state(160), maxHeight = $state(280);
	const selected = $derived(options.find(option => option.value === value));
	function close(restoreFocus = false) {
		if (!open) return;
		open = false;
		if (menu.isConnected && menu.matches(":popover-open")) menu.hidePopover();
		if (restoreFocus) trigger.focus({ preventScroll: true });
	}
	async function show(edge?: "first" | "last") {
		if (disabled) return;
		if (open) { close(true); return; }
		const rect = trigger.getBoundingClientRect();
		width = Math.min(Math.max(rect.width, 160), window.innerWidth - 24);
		left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
		const below = window.innerHeight - rect.bottom - 16;
		const above = rect.top - 16;
		const upwards = below < Math.min(options.length * 40 + 12, 240) && above > below;
		maxHeight = Math.min(280, Math.max(40, upwards ? above : below));
		open = true;
		await tick();
		if (!open || disabled || !menu.isConnected) return;
		menu.showPopover();
		top = upwards ? Math.max(12, rect.top - menu.getBoundingClientRect().height - 6) : rect.bottom + 6;
		await tick();
		const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
		const target = edge === "last" ? buttons.at(-1) : edge === "first" ? buttons[0] : buttons.find(button => button.dataset.value === value) ?? buttons[0];
		target?.focus({ preventScroll: true });
	}
	function choose(option: Option) {
		if (disabled || option.disabled) return;
		close(true);
		if (option.value !== value) onchange(option.value);
	}
	function keys(event: KeyboardEvent) {
		if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); return; }
		if (event.key === "Tab") { close(true); return; }
		const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
		if (!buttons.length) return;
		const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
		let next: number;
		if (event.key === "ArrowDown") next = (index + 1) % buttons.length;
		else if (event.key === "ArrowUp") next = (index - 1 + buttons.length) % buttons.length;
		else if (event.key === "Home") next = 0;
		else if (event.key === "End") next = buttons.length - 1;
		else return;
		event.preventDefault();
		buttons[next]?.focus({ preventScroll: true });
	}
	$effect(() => { if (disabled && open) close(); });
	onMount(() => {
		const outside = (event: PointerEvent) => { if (event.target instanceof Node && !root.contains(event.target)) close(); };
		const scroll = (event: Event) => { if (event.target instanceof Node && !menu.contains(event.target)) close(); };
		const dismiss = () => close();
		const dialog = root.closest("dialog");
		document.addEventListener("pointerdown", outside);
		document.addEventListener("scroll", scroll, true);
		window.addEventListener("resize", dismiss);
		dialog?.addEventListener("close", dismiss);
		return () => {
			close();
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("scroll", scroll, true);
			window.removeEventListener("resize", dismiss);
			dialog?.removeEventListener("close", dismiss);
		};
	});
</script>

<div class="music-select" bind:this={root}>
	<button class="select-trigger" type="button" bind:this={trigger} {disabled} aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={id} onclick={() => void show()} onkeydown={(event) => { if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) { event.preventDefault(); void show(event.key === "End" ? "last" : event.key === "Home" ? "first" : undefined); } }}>
		<span>{selected?.label ?? "请选择"}</span><Icon icon="mingcute:down-line" />
	</button>
	<div bind:this={menu} {id} popover="manual" class="select-menu" role="listbox" aria-label={label} tabindex="-1" style:left={`${left}px`} style:top={`${top}px`} style:width={`${width}px`} style:max-height={`${maxHeight}px`} onkeydown={keys}>
		{#each options as option (option.value)}
			<button type="button" role="option" aria-selected={value === option.value} class:selected={value === option.value} data-value={option.value} disabled={option.disabled} tabindex={value === option.value ? 0 : -1} onclick={() => choose(option)}><span>{option.label}</span><span class="check" aria-hidden="true">{value === option.value ? "✓" : ""}</span></button>
		{/each}
	</div>
</div>

<style>
	.music-select { flex-shrink: 0; width: 132px; max-width: 44%; min-width: 0; }
	button { appearance: none; border: 0; margin: 0; font: inherit; cursor: pointer; }
	.select-trigger { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 36px; padding: 8px 11px; border: 1px solid #819bb938; border-radius: 11px; background: linear-gradient(135deg, #8eadd90b, #c3b2de0b); color: var(--admin-ink, var(--text-color, #334155)); font-size: 11px; text-align: left; transition: border-color .18s, background .18s; }
	.select-trigger > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.select-trigger :global(.inline-icon) { flex-shrink: 0; color: var(--accent, #588ed0); font-size: 14px; transition: transform .18s; }
	.select-trigger[aria-expanded="true"] { border-color: var(--accent, #588ed0); background: #8eadd91a; }
	.select-trigger[aria-expanded="true"] :global(.inline-icon) { transform: rotate(180deg); }
	button:focus-visible { outline: 2px solid var(--accent, #588ed0); outline-offset: 2px; }
	button:disabled { cursor: default; opacity: .45; }
	.select-menu { position: fixed; inset: auto; box-sizing: border-box; margin: 0; padding: 6px; overflow-y: auto; overscroll-behavior: contain; border: 1px solid #819bb938; border-radius: 13px; background: var(--card-bg, #fff); color: var(--admin-ink, var(--text-color, #334155)); box-shadow: 0 10px 35px #33496226; scrollbar-width: thin; scrollbar-color: #a9bfd5 transparent; }
	.select-menu:popover-open { animation: select-enter .14s ease-out; }
	.select-menu button { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 36px; padding: 8px 10px; border-radius: 8px; background: transparent; color: inherit; font-size: 12px; text-align: left; }
	.select-menu button:hover:enabled, .select-menu button:focus-visible { background: #8eadd920; outline-offset: -2px; }
	.select-menu button.selected { color: var(--accent, #588ed0); background: linear-gradient(115deg, #8eadd91c, #c3b2de1a); }
	.check { flex-shrink: 0; width: 13px; color: var(--accent, #588ed0); }
	@keyframes select-enter { from { opacity: 0; translate: 0 -3px; } to { opacity: 1; translate: 0 0; } }
	@media (min-width: 768px) { .music-select { width: 190px; } .select-trigger { min-height: 42px; padding: 10px 13px; font-size: 13px; } .select-menu button { min-height: 40px; font-size: 13px; } }
	:global(.dark) .select-trigger { border-color: #aac0df3d; background: #c3d6f009; }
	:global(.dark) .select-menu { border-color: #aac0df3d; box-shadow: 0 10px 35px #080d2466; }
	@supports selector(::-webkit-scrollbar) {
		.select-menu { scrollbar-width: auto; scrollbar-color: auto; }
		.select-menu::-webkit-scrollbar { width: 6px; }
		.select-menu::-webkit-scrollbar-button { display: none; height: 0; }
		.select-menu::-webkit-scrollbar-track { background: transparent; }
		.select-menu::-webkit-scrollbar-thumb { border-radius: 999px; background: #a9bfd5; }
	}
	@media (prefers-reduced-motion: reduce) { .select-menu:popover-open { animation: none; } .select-trigger, .select-trigger :global(.inline-icon) { transition: none; } }
</style>
