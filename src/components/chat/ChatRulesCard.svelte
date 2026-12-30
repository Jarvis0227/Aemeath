<script lang="ts">
	let { rules }: { rules: string[] } = $props();
	const illustrationURL = `${import.meta.env.BASE_URL}images/chat/tea-rules-companion-v1.webp`;
</script>

{#snippet flower(size = 24)}
	<svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true"><g fill="#ffe0e7" stroke="#f2a7bd" stroke-width=".9"><ellipse cx="16" cy="10" rx="4.5" ry="6" /><ellipse cx="16" cy="10" rx="4.5" ry="6" transform="rotate(72 16 16)" /><ellipse cx="16" cy="10" rx="4.5" ry="6" transform="rotate(144 16 16)" /><ellipse cx="16" cy="10" rx="4.5" ry="6" transform="rotate(216 16 16)" /><ellipse cx="16" cy="10" rx="4.5" ry="6" transform="rotate(288 16 16)" /></g><circle cx="16" cy="16" r="3" fill="#fff1c3" /><circle cx="16" cy="16" r="1" fill="#dfae7c" /></svg>
{/snippet}

{#snippet flowerCorner()}
	<svg class="corner-stem" width="64" height="44" viewBox="0 0 64 44" fill="none" aria-hidden="true"><path d="M2 11c3 18 20 31 53 29M9 24c-6-1-7-5-6-9 5 2 7 5 6 9Zm14 11c-6 0-9-3-9-7 5 0 8 2 9 7Z" stroke="#efb9c6" fill="#ffe1e8" stroke-width="1" /></svg>
	<span class="corner-flower large">{@render flower(28)}</span><span class="corner-flower small">{@render flower(18)}</span><span class="corner-flower tiny">{@render flower(12)}</span>
{/snippet}

<section class="rules-card" aria-labelledby="tea-room-rules-heading">
	<span class="header-flower" aria-hidden="true">{@render flower(27)}<span class="header-petal"></span></span>
	<header><svg class="shield" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m8 11 3 3 5-6" /></svg><h4 id="tea-room-rules-heading">茶室小约定</h4></header>
	<ul>{#each rules as rule}<li>{rule}</li>{/each}</ul>
	<p class="privacy-note">聊天记录公开，邮箱不公开，用于身份资料和提及提醒。</p>
	<div class="sleepy-companions" aria-hidden="true"><img src={illustrationURL} alt="" width="360" height="180" loading="lazy" decoding="async" /><span class="sleep-marks">z<span>z</span></span></div>
	<div class="signature"><svg class="rain" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18a5 5 0 0 1-.3-10 6 6 0 0 1 11.7-.4A5.2 5.2 0 0 1 24 18H9ZM11 23l-1 4m7-4-1 4m7-4-1 4" /></svg><p class="signature-quote">窗外有雨，杯里有茶。</p><p class="signature-welcome">很高兴在这里遇见你。</p></div>
	<span class="flower-corner bottom-left" aria-hidden="true">{@render flowerCorner()}</span><span class="flower-corner bottom-right" aria-hidden="true">{@render flowerCorner()}</span>
</section>

<style>
	.rules-card { --rules-ink: #465570; --rules-muted: #77798d; position: relative; isolation: isolate; flex-shrink: 0; overflow: hidden; padding: 14px 16px 20px; border: 1px solid #efdde19c; border-radius: 16px; background: radial-gradient(ellipse at 10% 0, #fff5f4a6, transparent 65%), linear-gradient(150deg, #fffafbde, #fff4f6d9 65%, #fffaf7eb); color: var(--rules-ink); font-family: var(--font-active-sans); box-shadow: 0 2px 8px #ad82930a; }
	header, ul, .privacy-note, .sleepy-companions, .signature { position: relative; z-index: 1; }
	header { display: flex; align-items: center; gap: 7px; padding: 0 24px 0 0; }
	h4 { margin: 0; color: #415374; font-size: 14px; line-height: 1.5; font-weight: 700; letter-spacing: .06em; text-shadow: 0 1px 0 #fff; }
	.shield { flex-shrink: 0; color: #ed879e; }
	ul { list-style: none; margin: 10px 0 0; padding: 0; }
	li { position: relative; padding-left: 12px; font-size: 11px; line-height: 1.65; letter-spacing: .01em; margin-bottom: 5px; overflow-wrap: anywhere; }
	li:last-child { margin-bottom: 0; }
	li::before { content: ""; position: absolute; left: 1px; top: .65em; width: 4px; height: 4px; border-radius: 50%; background: #df89a5; box-shadow: 0 0 0 1px #fff8; }
	.privacy-note { margin: 9px 0 0; color: var(--rules-muted); font-size: 11px; line-height: 1.6; }
	.sleepy-companions { display: flex; justify-content: center; align-items: center; margin: 8px 0 7px; height: 76px; }
	.sleepy-companions img { display: block; width: min(100%, 184px); height: 76px; object-fit: contain; }
	.sleep-marks { position: absolute; top: 5px; right: 23px; font-family: var(--font-active-sans); font-weight: 700; font-size: 12px; color: #99a9c8; transform: rotate(12deg); }
	.sleep-marks > span { position: relative; top: -8px; margin-left: 2px; font-size: 10px; }
	.signature { display: grid; grid-template-columns: 26px max-content; align-items: center; justify-content: center; column-gap: 8px; text-align: left; }
	.rain { grid-row: 1 / 3; width: 26px; height: 26px; color: #78a8ef; filter: drop-shadow(0 1px 0 #fff); }
	.signature-quote { color: #537eb8; font-size: 12px; line-height: 1.7; font-weight: 600; letter-spacing: .04em; margin: 0; text-shadow: 0 1px 0 #fff; }
	.signature-welcome { color: #77798d; font-size: 11px; line-height: 1.7; letter-spacing: .04em; margin: 1px 0 0; }
	.header-flower { position: absolute; right: 11px; top: 10px; display: inline-flex; opacity: .65; transform: rotate(12deg); pointer-events: none; }
	.header-petal { position: absolute; left: -8px; top: 18px; width: 7px; height: 4px; border-radius: 80% 10% 80% 10%; background: #f8ccd7; transform: rotate(-15deg); }
	.flower-corner { position: absolute; bottom: -2px; width: 64px; height: 44px; opacity: .8; pointer-events: none; }
	.bottom-left { left: -2px; }
	.bottom-right { right: -2px; transform: scaleX(-1); }
	.corner-stem { position: absolute; inset: 0; }
	.corner-flower { position: absolute; display: inline-flex; }
	.corner-flower.large { left: 7px; bottom: 2px; transform: rotate(-12deg); }
	.corner-flower.small { left: 31px; bottom: -1px; }
	.corner-flower.tiny { left: 39px; bottom: 12px; opacity: .8; }
	:global(.dark) .rules-card { --rules-ink: #d8d6e8; --rules-muted: #a7a0b7; background: linear-gradient(145deg, #302e43ed, #3b2e42e8); border-color: #d9b9d030; box-shadow: 0 4px 16px #0002; }
	:global(.dark) h4 { color: #e1def2; text-shadow: none; }
	:global(.dark) .signature-quote { color: #a7c3fa; text-shadow: none; }
	:global(.dark) .signature-welcome { color: #bab3c8; }
	:global(.dark) .flower-corner, :global(.dark) .header-flower { opacity: .55; }
</style>
