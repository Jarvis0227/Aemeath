import defaults from "@/data/chat/settings-defaults.json";
import type { ChatPreferences, ChatRoomSettings } from "@/types/chat";

export const defaultChatPreferences: ChatPreferences = defaults.preferences as ChatPreferences;
export const defaultRoomSettings: ChatRoomSettings = defaults.room as ChatRoomSettings;
export function isChatQuiet(preferences: ChatPreferences, timestamp: number = Date.now()): boolean {
	if (!preferences.quietEnabled) return false;
	const date = new Date(timestamp + 8 * 3600000);
	const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
	const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
	const start = minutes(preferences.quietStart), end = minutes(preferences.quietEnd);
	return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

let audioContext: AudioContext | undefined;
export function unlockChatSound(): void {
	try { audioContext ??= new AudioContext(); void audioContext.resume().catch(() => {}); } catch { /* Sound is optional. */ }
}
export function playChatSound(poke = false): void {
	try {
		if (!audioContext || audioContext.state !== "running") return;
		const oscillator = audioContext.createOscillator();
		const gain = audioContext.createGain();
		oscillator.type = "sine"; oscillator.frequency.setValueAtTime(poke ? 660 : 880, audioContext.currentTime);
		gain.gain.setValueAtTime(0.07, audioContext.currentTime);
		gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.18);
		oscillator.connect(gain); gain.connect(audioContext.destination);
		oscillator.start(); oscillator.stop(audioContext.currentTime + 0.2);
		oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
	} catch { /* Browser audio policies must not interrupt messaging. */ }
}
