<script lang="ts">
	import { onMount } from "svelte";

	const styles = [
		{ key: "journal", name: "手帐风格" },
		{ key: "glass", name: "透明玻璃" },
	] as const;
	type HomeCard = (typeof styles)[number]["key"];
	let selected = $state<HomeCard>("journal");

	onMount(() => {
		selected = document.documentElement.dataset.homeCard === "glass" ? "glass" : "journal";
	});

	function select(style: HomeCard) {
		selected = style;
		document.documentElement.dataset.homeCard = style;
		try {
			localStorage.setItem("homeCardStyle", style);
		} catch {
			// The current page can still use the selected style with storage disabled.
		}
	}
</script>

<div class="home-card-options" role="group" aria-label="首页卡片">
	{#each styles as style}
		<button type="button" aria-pressed={selected === style.key} onclick={() => select(style.key)}>
			<span class="sample" aria-hidden="true"><i class={style.key}></i></span>
			{style.name}
		</button>
	{/each}
</div>

<style>
	.home-card-options {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: .6rem;
	}

	button {
		display: grid;
		gap: .26rem;
		position: relative;
		padding: .4rem;
		border: 1px solid var(--thread, var(--line-divider));
		border-radius: .8rem;
		background: var(--sheet, var(--card-bg));
		color: var(--ink, inherit);
		font: 500 .92rem/1.5 var(--font-active-sans);
		cursor: pointer;
		transition: transform .38s cubic-bezier(.2, 1.4, .36, 1), border-color .25s, background .25s;
	}

	button:hover { transform: translateY(-2px); }
	button:active { transform: scale(.96); }
	button[aria-pressed="true"] {
		border-color: var(--stamp, var(--primary));
		background: var(--wash, var(--btn-plain-bg-hover));
	}
	button[aria-pressed="true"]::after {
		content: "✓";
		position: absolute;
		right: .65rem;
		top: .65rem;
		background: var(--stamp, var(--primary));
		color: white;
		border: 1px solid white;
		border-radius: 50%;
		width: 1.1rem;
		font: 600 .73rem/1rem var(--font-active-sans);
	}

	.sample {
		display: grid;
		place-items: center;
		height: 3.7rem;
		border-radius: .5rem;
		background: linear-gradient(115deg, #2246652b, #e5f9ff38),
			url("/assets/images/wallpaper/thumbs/wallpaper-summer-wide.webp") center 36% / cover;
	}
	i {
		width: 3.9rem;
		height: 2.55rem;
		margin-right: 25%;
		transition: transform .45s cubic-bezier(.18, 1.45, .3, 1);
	}
	button:is(:hover, :focus-visible) i { transform: scale(1.085) rotate(-3deg); }
	.journal { background: url("/images/summer/journal.webp") center / contain no-repeat; }
	.glass {
		display: grid;
		place-content: center;
		height: 2.15rem;
		width: 3.5rem;
		border: 1px solid #ffffffb0;
		border-radius: .34rem;
		margin-right: 0;
		background: transparent;
		backdrop-filter: blur(1px);
		box-shadow: 0 2px 6px #27384955;
	}
	.glass::before, .glass::after {
		content: "";
		display: block;
		width: 1.85rem;
		height: .22rem;
		border-radius: 1rem;
		background: #fff2d6;
	}
	.glass::after { height: 1px; margin-top: .33rem; background: #fff; }
	@media (prefers-reduced-motion: reduce) {
		button, i { transition: none; }
	}
</style>
