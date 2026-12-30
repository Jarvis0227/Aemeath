import { derived, type Readable, writable } from "svelte/store";

// The room and jukebox hydrate as separate islands on the tea room page.
const roomReady = writable(false);
const musicReady = writable(false);

export const chatStartupReady: Readable<boolean> = derived(
	[roomReady, musicReady],
	([$roomReady, $musicReady]) => $roomReady && $musicReady,
);

export function finishChatStartup(part: "room" | "music"): void {
	(part === "room" ? roomReady : musicReady).set(true);
}

export function chatStartupFadeDuration(): number {
	return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 240;
}
