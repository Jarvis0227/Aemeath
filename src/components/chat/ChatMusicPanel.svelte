<script lang="ts">
import { onMount, untrack } from "svelte";
import { fade } from "svelte/transition";
import Icon from "@/components/common/Icon.svelte";
import ChatMusicModeMenu from "./ChatMusicModeMenu.svelte";
import { CHAT_MUSIC_STATE, CHAT_MUSIC_TOGGLE } from "@/utils/chat-music-controls";
import ChatMusicAdminSettings from "./ChatMusicAdminSettings.svelte";
import ChatLoadingSkeleton from "./ChatLoadingSkeleton.svelte";
import { chatStartupFadeDuration, chatStartupReady, finishChatStartup } from "@/utils/chat-startup";
import type { TeaMusicOrder, TeaMusicRepeat, TeaMusicRoom, TeaPlayedTrack, TeaQueueEntry, TeaTrack } from "@/types/chat-music";
type SearchTrack = {
	mid: string;
	title: string;
	artist: string;
	cover?: string;
};
type PlaylistPlatform = "qqmusic" | "netease" | "kugou" | "kuwo" | "qishui" | "migu";
type PlaylistTrack = {
	externalId: string;
	mid: string;
	title: string;
	artist: string;
	album: string;
	cover: string;
	duration: number;
	matched: boolean;
};
type PlaylistSummary = {
	id: string;
	name: string;
	creator: string;
	platform: PlaylistPlatform;
	cover: string;
	trackCount: number;
	playableTrackCount: number;
	shared: boolean;
	isMine: boolean;
	updatedAt: number;
};
type PlaylistDetail = PlaylistSummary & {
	sourceInput: string;
	tracks: PlaylistTrack[];
};
type LyricLine = { time: number; text: string };
const playlistPlatformNames: Record<PlaylistPlatform, string> = {
	qqmusic: "QQ 音乐",
	netease: "网易云音乐",
	kugou: "酷狗音乐",
	kuwo: "酷我音乐",
	qishui: "汽水音乐",
	migu: "咪咕音乐",
};
let {
	apiBase = "/chat-api",
	initialTracks,
	synchronizedStartup = false,
}: { apiBase?: string; initialTracks: TeaTrack[]; synchronizedStartup?: boolean } = $props();
const endpoint = $derived(apiBase.replace(/\/$/u, ""));
const initial = untrack(() =>
	initialTracks.map(
		(track, index) =>
			({
				...track,
				entryId: `seed-${index}`,
				requester: null,
				isDefault: true,
				defaultSource: "resident",
				status: index ? "waiting" : "playing",
			}) as TeaQueueEntry,
	),
);
let room = $state<TeaMusicRoom>({
	version: 0,
	maximum: 100,
	serverTime: 0,
	startedAt: 0,
	playbackId: "seed",
	current: initial[0] ?? null,
	entries: initial,
	history: [],
	defaultCount: initial.length,
	order: "sequence",
	repeat: "all",
	settings: { playbackEnabled: true, pauseAfterCurrent: false, allowGuestRequests: true, skipPermission: "everyone", loopDefaults: true, playbackSource: "resident", maxPendingPerUser: 3, cooldownSeconds: 30 },
	featuredPlaylist: null,
	playbackPlaylist: null,
});
const views = ["lyrics", "search", "queue", "playlist", "history"] as const;
let view = $state<(typeof views)[number]>("lyrics");
let expanded = $state(false);
let audio = $state<HTMLAudioElement>();
let query = $state("");
let results = $state<SearchTrack[]>([]);
let searching = $state(false);
let searched = $state(false);
let busy = $state("");
let busyAction = $state("");
let notice = $state("");
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
let error = $state("");
let confirmClear = $state(false);
let queuePlaylistExpanded = $state(false);
let connected = $state(false);
let initialRoomLoading = $state(true);
const startupPending = $derived(synchronizedStartup ? !$chatStartupReady : initialRoomLoading);
$effect(() => {
	if (synchronizedStartup && !initialRoomLoading) finishChatStartup("music");
});
let listening = $state(false);
let wantsListening = true;
let loading = $state(false);
let volume = $state(0.65);
let elapsed = $state(0);
let seekDraft = $state<number | null>(null);
let seekPlaybackId = "";
let lines = $state<LyricLine[]>([]);
let lyricsLoading = $state(false);
let lyricContainer = $state<HTMLDivElement>();
let playlistSection = $state<"featured" | "personal" | "shared">("featured");
let featuredOpened = $state(false);
let personalPlaylists = $state<PlaylistSummary[]>([]);
let sharedPlaylists = $state<PlaylistSummary[]>([]);
let playlistQuery = $state("");
let activePlaylist = $state<PlaylistDetail | null>(null);
let playlistInput = $state("");
let playlistLoading = $state(false);
let playlistImporting = $state(false);
let playlistProgress = $state("");
let playlistAction = $state("");
let featureSaving = $state(false);
let offset = 0;
let loadedPlayback = "";
let generation = 0;
let disposed = false;
let polling = false;
let sourceController: AbortController | undefined;
let searchController: AbortController | undefined;
let pollController: AbortController | undefined;
const requestEntries = $derived(room.entries.filter((track) => !track.isDefault));
const waiting = $derived(requestEntries.filter((track) => track.status === "waiting"));
const played = $derived(requestEntries.filter((track) => track.status === "played"));
const queuedPlaylistTrackIds = $derived(new Set(room.entries.filter((track) => track.isDefault && track.status !== "played").map((track) => track.id)));
const unqueuedPlaylistTracks = $derived(
	room.playbackPlaylist?.tracks.reduce(
		(count, track, index) => count + (index >= room.playbackPlaylist!.nextIndex && !queuedPlaylistTrackIds.has(track.id) ? 1 : 0),
		0,
	) ?? 0,
);
const queueCount = $derived(room.entries.filter((track) => track.status !== "played").length + unqueuedPlaylistTracks);
const featuredTracks = $derived(room.featuredPlaylist?.tracks ?? []);
const playlistCollection = $derived(playlistSection === "personal" ? personalPlaylists : sharedPlaylists);
const visiblePlaylists = $derived(
	playlistCollection.filter((playlist) => `${playlist.name} ${playlist.creator}`.toLocaleLowerCase().includes(playlistQuery.trim().toLocaleLowerCase())),
);
const canRequest = $derived(Boolean(connected && room.viewer?.canRequest));
const requestAllowed = $derived(Boolean(connected && room.viewer?.requestAllowed));
const canSkip = $derived(Boolean(connected && room.viewer?.canSkip));
const canPlayPlaylist = $derived(Boolean(connected && room.viewer?.canPlayPlaylist));
const playlistPlayBlockReason = $derived(
	!connected ? "正在连接茶室" : !canPlayPlaylist ? room.viewer?.requestBlockReason || "当前账号暂时不能播放歌单" : "",
);
const queueWait = $derived(
	(room.current ? Math.max(0, room.current.duration - elapsed) : 0) +
	waiting.reduce((total, track) => total + track.duration, 0),
);
const waitLabel = $derived(
	!waiting.length ? "无需等待" : room.repeat === "one" ? "单曲循环中" : `预计等待 约 ${Math.max(1, Math.ceil(queueWait / 60))} 分`,
);
const activeLine = $derived(
	lines.findLastIndex((line) => line.time <= elapsed),
);
function time(value: number) {
	return `${Math.floor(Math.max(0, value) / 60)}:${Math.floor(
		Math.max(0, value) % 60,
	)
		.toString()
		.padStart(2, "0")}`;
}
function historyTime(track: TeaPlayedTrack) {
	if (!track.playedAt) return "本轮已播";
	return new Intl.DateTimeFormat("zh-CN", {
		month: "numeric",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	}).format(track.playedAt);
}
function playhead() {
	if (!room.current) return 0;
	return Math.min(
		room.current.duration,
		Math.max(0, (Date.now() + offset - room.startedAt) / 1000),
	);
}
function syncAudio(force = false) {
	if (!audio || audio.readyState < 1 || !connected || !room.current) return;
	const target = Math.min(
		playhead(),
		Math.max(0, (audio.duration || room.current.duration) - 0.1),
	);
	if (force || Math.abs(audio.currentTime - target) > 2) audio.currentTime = target;
}
async function play() {
	if (!room.settings.playbackEnabled || !room.current || !audio || !audio.getAttribute("src")) return;
	const manager = window.__fireflyMusic;
	if (manager?.getState().isPlaying) manager.togglePlay();
	syncAudio();
	try {
		await audio.play();
		listening = true;
		if (notice === "点击「开始收听」，和茶友一起听歌") notice = "";
	} catch (reason) {
		listening = false;
		if (reason instanceof DOMException && reason.name === "NotAllowedError")
			notice = "点击「开始收听」，和茶友一起听歌";
		else if (!(reason instanceof DOMException && reason.name === "AbortError"))
			error = "这首歌暂时无法收听，可在队列里切换歌曲";
	}
}
function parseLyrics(source: string): LyricLine[] {
	const shift =
		Number(source.match(/\[offset:([+-]?\d+)\]/iu)?.[1] ?? 0) / 1000;
	return source
		.split(/\r?\n/u)
		.flatMap((row) => {
			const text = row.replace(/\[[^\]]*\]/gu, "").trim();
			return text
				? [...row.matchAll(/\[(\d+):(\d{2})(?:[.:](\d{1,3}))?\]/gu)].map(
						([, m, s, f = "0"]) => ({
							time:
								Number(m) * 60 +
								Number(s) +
								Number(f.padEnd(3, "0")) / 1000 +
								shift,
							text,
						}),
					)
				: [];
		})
		.sort((a, b) => a.time - b.time);
}
async function loadTrack(autoplay: boolean) {
	if (!audio) return;
	const currentGeneration = ++generation;
	sourceController?.abort();
	sourceController = new AbortController();
	const signal = sourceController.signal;
	const track = room.current;
	loadedPlayback = room.playbackId;
	loading = true;
	listening = false;
	error = "";
	lines = [];
	audio.pause();
	audio.removeAttribute("src");
	audio.load();
	if (!track) {
		loading = false;
		lyricsLoading = false;
		return;
	}
	lyricsLoading = true;
	void (async () => {
		try {
			let next: LyricLine[] = [];
			if (track.lyrics) {
				const response = await fetch(track.lyrics, { signal });
				if (response.ok) next = parseLyrics(await response.text());
			} else if (track.mid) {
				const response = await fetch(
					`${endpoint}/music/lyrics/?mid=${encodeURIComponent(track.mid)}`,
					{ signal },
				);
				if (response.ok) next = (await response.json()).lines ?? [];
			}
			if (currentGeneration === generation && !disposed) lines = next;
		} catch {
			/* Lyrics do not block playback. */
		} finally {
			if (currentGeneration === generation && !disposed) lyricsLoading = false;
		}
	})();
	try {
		let url = track.url;
		if (track.mid) {
			const response = await fetch(
				`${endpoint}/music/resolve/?mid=${encodeURIComponent(track.mid)}`,
				{ signal },
			);
			const payload = await response.json();
			if (!response.ok)
				throw new Error(payload.error || "暂时无法获取歌曲音源");
			url = payload.url;
		}
		if (
			disposed ||
			signal.aborted ||
			currentGeneration !== generation ||
			!audio
		)
			return;
		if (!url) throw new Error("这首歌暂时没有可用音源");
		audio.src = url;
		audio.volume = volume;
		audio.load();
		if (autoplay) await play();
	} catch (reason) {
		if (!signal.aborted && !disposed)
			error = reason instanceof Error ? reason.message : "歌曲加载失败";
	} finally {
		if (currentGeneration === generation && !disposed) loading = false;
	}
}
function accept(next: TeaMusicRoom, roundTrip = 0) {
	if (next.version < room.version && connected) return;
	const changed = next.playbackId !== loadedPlayback;
	const continueListening = wantsListening;
	offset = next.serverTime + roundTrip / 2 - Date.now();
	// Clock-only polls must not invalidate every keyed queue/search row.
	if (next.version !== room.version || next.playbackId !== room.playbackId || JSON.stringify(next.viewer) !== JSON.stringify(room.viewer)) room = next;
	connected = true;
	elapsed = playhead();
	if (changed) void loadTrack(continueListening);
	else syncAudio();
}
async function refresh() {
	if (polling || disposed) return;
	polling = true;
	pollController = new AbortController();
	const started = Date.now();
	try {
		const response = await fetch(`${endpoint}/music/room/`, {
			credentials: "same-origin",
			cache: "no-store",
			signal: AbortSignal.any([
				pollController.signal,
				AbortSignal.timeout(12000),
			]),
		});
		if (!response.ok) throw new Error();
		const payload = await response.json();
		if (!disposed) accept(payload.room, Date.now() - started);
	} catch {
		if (!disposed) connected = false;
	} finally {
		polling = false;
		if (!disposed) initialRoomLoading = false;
	}
}
async function search() {
	if (!query.trim()) return;
	searchController?.abort();
	const controller = new AbortController();
	searchController = controller;
	searching = true;
	error = "";
	try {
		const response = await fetch(
			`${endpoint}/music/search/?q=${encodeURIComponent(query.trim())}`,
			{ signal: controller.signal },
		);
		const payload = await response.json();
		if (!response.ok) throw new Error(payload.error || "搜索失败");
		if (!disposed && !controller.signal.aborted) {
			results = payload.tracks ?? [];
			searched = true;
		}
	} catch (reason) {
		if (!controller.signal.aborted && !disposed)
			error = reason instanceof Error ? reason.message : "搜索失败";
	} finally {
		if (!controller.signal.aborted && !disposed) searching = false;
	}
}
function playlistUpdatedAt(timestamp: number) {
	return new Intl.DateTimeFormat("zh-CN", {
		month: "numeric",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		timeZone: "Asia/Shanghai",
	}).format(timestamp);
}
async function refreshPlaylists() {
	playlistLoading = true;
	try {
		const response = await fetch(`${endpoint}/music/playlists/`, {
			credentials: "same-origin",
			signal: AbortSignal.timeout(10000),
		});
		const payload = await response.json().catch(() => ({}));
		if (!response.ok) throw new Error(payload.error || "读取歌单失败");
		personalPlaylists = Array.isArray(payload.personal) ? payload.personal : [];
		sharedPlaylists = Array.isArray(payload.shared) ? payload.shared : [];
	} catch (reason) {
		if (!disposed) error = reason instanceof Error ? reason.message : "读取歌单失败";
	} finally {
		if (!disposed) playlistLoading = false;
	}
}
async function openPlaylist(id: string) {
	playlistAction = id;
	error = "";
	try {
		const response = await fetch(`${endpoint}/music/playlists/detail/?id=${encodeURIComponent(id)}`, {
			credentials: "same-origin",
			signal: AbortSignal.timeout(10000),
		});
		const payload = await response.json();
		if (!response.ok || !payload.playlist) throw new Error(payload.error || "打开歌单失败");
		activePlaylist = payload.playlist;
		featuredOpened = false;
	} catch (reason) {
		error = reason instanceof Error ? reason.message : "打开歌单失败";
	} finally {
		playlistAction = "";
	}
}
function openFeaturedPlaylist() {
	activePlaylist = null;
	featuredOpened = true;
}
function backToPlaylists() {
	activePlaylist = null;
	featuredOpened = false;
	error = "";
}
function choosePlaylist() {
	activePlaylist = null;
	featuredOpened = false;
	playlistSection = "personal";
	playlistQuery = "";
	view = "playlist";
	void refreshPlaylists();
}
function playableTracks(playlist: Pick<PlaylistDetail, "tracks">) {
	return playlist.tracks.filter((track) =>
		track.matched &&
		Boolean(track.mid) &&
		Number.isFinite(track.duration) &&
		track.duration >= 5 &&
		track.duration <= 3600,
	).length;
}
function canDeletePlaylist(playlist: Pick<PlaylistSummary, "isMine">) {
	return Boolean(playlist.isMine || room.viewer?.isAdmin);
}
async function importPlaylist(refreshing: PlaylistDetail | null = null) {
	if (playlistImporting) return;
	const sourceInput = (refreshing?.sourceInput ?? playlistInput).trim();
	if (!sourceInput) {
		error = "先粘贴歌单链接或分享内容";
		return;
	}
	playlistImporting = true;
	playlistProgress = refreshing ? "正在更新歌单" : "正在读取歌单";
	error = "";
	try {
		const requestURL = new URL(endpoint + "/music/playlist/resolve/", window.location.origin);
		requestURL.searchParams.set("q", sourceInput);
		requestURL.searchParams.set("type", "playlist");
		requestURL.searchParams.set("platform", "auto");
		const response = await fetch(requestURL, {
			headers: { Accept: "application/json" },
			signal: AbortSignal.timeout(25000),
		});
		const payload = await response.json();
		if (!response.ok || payload.success === false)
			throw new Error(payload.error?.message || payload.error || "歌单解析失败");
		const envelope = payload.data;
		const result = envelope?.result ?? envelope;
		const platform = String(envelope?.platform ?? result?.platform ?? "") as PlaylistPlatform;
		if (envelope?.kind && envelope.kind !== "playlist") throw new Error("请粘贴一个歌单链接");
		if (!Object.hasOwn(playlistPlatformNames, platform)) throw new Error("这个音乐平台暂不支持导入");
		if (!Array.isArray(result?.tracks) || result.tracks.length < 1)
			throw new Error("歌单没有歌曲");
		const tracks: PlaylistTrack[] = result.tracks.flatMap((item: Record<string, unknown>) => {
			const title = String(item.title ?? item.name ?? "").trim();
			if (!title) return [];
			const externalId = String(item.id ?? item.mid ?? "").trim();
			const directMid = platform === "qqmusic" && item.isAvailable !== false && item.status !== "unavailable" && /^[a-zA-Z0-9_-]{1,80}$/u.test(externalId)
				? externalId
				: "";
			const durationMs = Number(item.durationMs);
			const duration = Number.isFinite(durationMs) && durationMs > 0
				? Math.round(durationMs / 1000)
				: Number.isFinite(Number(item.duration)) ? Math.round(Number(item.duration)) : 0;
			return [{
				externalId,
				mid: directMid,
				title: title.slice(0, 200),
				artist: String(item.artist ?? "未知歌手").trim().slice(0, 200) || "未知歌手",
				album: String(item.album ?? "").trim().slice(0, 200),
				cover: String(item.coverUrl ?? item.cover ?? ""),
				duration: Number.isFinite(duration) && duration > 0 && duration <= 3600 ? duration : 0,
				matched: Boolean(directMid),
			}];
		});
		const unmatched = tracks.flatMap((track, index) => track.mid ? [] : [index]);
		for (let start = 0; start < unmatched.length; start += 50) {
			const indices = unmatched.slice(start, start + 50);
			playlistProgress = `正在匹配歌曲 ${Math.min(start + indices.length, unmatched.length)} / ${unmatched.length}`;
			let matchResponse: Response;
			let matchPayload: Record<string, unknown>;
			while (true) {
				matchResponse = await fetch(`${endpoint}/music/playlist/match/`, {
					method: "POST",
					credentials: "same-origin",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ tracks: indices.map((index) => ({ title: tracks[index].title, artist: tracks[index].artist })) }),
					signal: AbortSignal.timeout(90000),
				});
				matchPayload = await matchResponse.json();
				const retryAfterMs = Number(matchPayload.retryAfterMs);
				if (matchResponse.status !== 429 || !Number.isFinite(retryAfterMs) || retryAfterMs <= 0) break;
				playlistProgress = `匹配请求稍多，等待 ${Math.ceil(retryAfterMs / 1000)} 秒后继续`;
				await new Promise((resolve) => setTimeout(resolve, retryAfterMs + 150));
			}
			if (!matchResponse.ok || !Array.isArray(matchPayload.matches))
				throw new Error(typeof matchPayload.error === "string" ? matchPayload.error : "自动匹配失败，请稍后重试");
			for (let index = 0; index < indices.length; index++) {
				const mid = String(matchPayload.matches[index] ?? "");
				if (/^[a-zA-Z0-9_-]{1,80}$/u.test(mid)) {
					tracks[indices[index]].mid = mid;
					tracks[indices[index]].matched = true;
				}
			}
		}
		playlistProgress = "正在保存歌单";
		const saveResponse = await fetch(`${endpoint}/music/playlists/`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				id: refreshing?.id,
				name: String(result.name ?? result.title ?? "导入的歌单").trim().slice(0, 100) || "导入的歌单",
				creator: String(result.creator ?? "").trim().slice(0, 100),
				platform,
				cover: String(result.coverUrl ?? result.cover ?? ""),
				sourceInput,
				tracks,
			}),
			signal: AbortSignal.timeout(20000),
		});
		const savePayload = await saveResponse.json();
		if (!saveResponse.ok || !savePayload.id) throw new Error(savePayload.error || "保存歌单失败");
		await refreshPlaylists();
		playlistSection = "personal";
		playlistInput = "";
		await openPlaylist(savePayload.id);
		const matched = tracks.filter((track) => track.matched).length;
		notice = `已导入 ${tracks.length} 首，匹配到 ${matched} 首茶室可播放歌曲`;
		noticeTimer = setTimeout(() => { notice = ""; }, 3600);
	} catch (reason) {
		error = reason instanceof Error ? reason.message : "歌单导入失败";
	} finally {
		playlistImporting = false;
		playlistProgress = "";
	}
}
async function togglePlaylistShare(playlist: PlaylistDetail) {
	if (!playlist.isMine || busy) return;
	busy = playlist.id;
	try {
		const response = await fetch(`${endpoint}/music/playlists/share/`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ id: playlist.id, shared: !playlist.shared }),
		});
		const payload = await response.json();
		if (!response.ok) throw new Error(payload.error || "更新分享状态失败");
		activePlaylist = { ...playlist, shared: payload.shared };
		await refreshPlaylists();
		notice = payload.shared ? "已分享给茶友" : "已取消共享";
		noticeTimer = setTimeout(() => { notice = ""; }, 2600);
	} catch (reason) {
		error = reason instanceof Error ? reason.message : "更新分享状态失败";
	} finally {
		busy = "";
	}
}
async function deletePlaylist(playlist: Pick<PlaylistSummary, "id" | "name" | "isMine">) {
	if (!canDeletePlaylist(playlist) || busy) return;
	if (!window.confirm(`确定删除「${playlist.name}」吗？删除后无法恢复。`)) return;
	busy = playlist.id;
	try {
		const response = await fetch(`${endpoint}/music/playlists/delete/`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ id: playlist.id }),
		});
		const payload = await response.json();
		if (!response.ok || !payload.deleted) throw new Error(payload.error || "删除歌单失败");
		if (activePlaylist?.id === playlist.id) activePlaylist = null;
		await refreshPlaylists();
		notice = "已删除个人歌单";
		noticeTimer = setTimeout(() => { notice = ""; }, 2600);
	} catch (reason) {
		error = reason instanceof Error ? reason.message : "删除歌单失败";
	} finally {
		busy = "";
	}
}
async function setFeaturedPlaylist(playlist: PlaylistDetail | null) {
	if (!room.viewer?.isAdmin || featureSaving) return;
	featureSaving = true;
	error = "";
	try {
		const response = await fetch(`${endpoint}/admin/music/featured/`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ playlistId: playlist?.id ?? "" }),
		});
		const payload = await response.json();
		if (!response.ok || !payload.room) throw new Error(payload.error || "设置精选歌单失败");
		accept(payload.room);
		notice = playlist ? `已将「${playlist.name}」设为茶室精选` : "已清除茶室精选歌单";
		noticeTimer = setTimeout(() => { notice = ""; }, 3200);
	} catch (reason) {
		error = reason instanceof Error ? reason.message : "设置精选歌单失败";
	} finally {
		featureSaving = false;
	}
}
async function playPlaylist(playlistId: string, playlistName: string) {
	if (!playlistId || busy || !canPlayPlaylist) return;
	busy = `playlist:${playlistId}`;
	busyAction = "playlist";
	error = "";
	clearTimeout(noticeTimer);
	try {
		const response = await fetch(`${endpoint}/music/playlists/play/`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ playlistId }),
		});
		const payload = await response.json();
		if (!response.ok || !payload.room) throw new Error(payload.error || "播放歌单失败");
		accept(payload.room);
		view = "queue";
		queuePlaylistExpanded = true;
		notice = `已开始播放「${playlistName}」；待播点歌会优先播放`;
		noticeTimer = setTimeout(() => { notice = ""; }, 3200);
	} catch (reason) {
		error = reason instanceof Error ? reason.message : "播放歌单失败";
	} finally {
		busy = "";
		busyAction = "";
	}
}
function playFeaturedPlaylist() {
	const playlist = room.featuredPlaylist;
	if (playlist) void playPlaylist(playlist.sourcePlaylistId, playlist.name);
}
async function playlistQueueAction(action: "promote" | "play" | "remove", trackId: string) {
	if (busy || !canRequest || (action !== "remove" && !canSkip)) return;
	busy = trackId;
	busyAction = action;
	error = "";
	clearTimeout(noticeTimer);
	try {
		const response = await fetch(`${endpoint}/music/playlists/queue/${action}/`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ trackId }),
		});
		const payload = await response.json();
		if (!response.ok || !payload.room) throw new Error(payload.error || "更新播放歌单失败");
		const removeTitle = room.playbackPlaylist?.source === "resident" || room.playbackPlaylist?.source === "featured" ? "已从播放歌单移除这首歌" : "已从本轮播放歌单移除这首歌";
		accept(payload.room);
		notice = action === "promote" ? "已调整当前歌单的播放顺序" : action === "play" ? "已立即播放这首歌" : removeTitle;
		noticeTimer = setTimeout(() => { notice = ""; }, 2600);
	} catch (reason) {
		error = reason instanceof Error ? reason.message : "更新播放歌单失败";
	} finally {
		busy = "";
		busyAction = "";
	}
}
async function mutate(
	action: "add" | "promote" | "play" | "remove",
	id: string,
) {
	if (busy || !canRequest || (action === "add" && !requestAllowed) || ((action === "play" || action === "promote") && !canSkip)) return;
	if (action === "add" && !room.viewer?.isAdmin && room.entries.some((track) => track.mid === id && track.status !== "played")) return;
	busy = id;
	busyAction = action;
	error = "";
	clearTimeout(noticeTimer);
	try {
		const response = await fetch(
			`${endpoint}/music/queue${action === "add" ? "" : `/${action}`}/`,
			{
				method: "POST",
				credentials: "same-origin",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(action === "add" ? { mid: id } : { entryId: id }),
			},
		);
		const payload = await response.json();
		if (!response.ok) throw new Error(payload.error || "操作失败");
		if (disposed) return;
		accept(payload.room);
		notice =
			action === "add"
				? payload.duplicate
					? "这首歌已经在队列中了"
					: "已加入队尾，等待播放"
				: action === "promote"
					? "已置顶，将在当前歌曲结束后播放"
					: action === "play"
						? "已为茶室切换歌曲"
						: "已移除歌曲";
		noticeTimer = setTimeout(() => { notice = ""; }, 2600);
	} catch (reason) {
		if (!disposed)
			error = reason instanceof Error ? reason.message : "操作失败";
	} finally {
		if (!disposed) { busy = ""; busyAction = ""; }
	}
}
async function queueControl(
	action: "clear" | "shuffle" | "mode",
	mode: { order?: TeaMusicOrder; repeat?: TeaMusicRepeat } = {},
) {
	if (busy || !canRequest || (action === "clear" && !room.viewer?.isAdmin) || (action !== "clear" && !canSkip)) return;
	busy = action;
	busyAction = action;
	error = "";
	clearTimeout(noticeTimer);
	try {
		const response = await fetch(`${endpoint}/music/queue/${action}/`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(mode),
		});
		const payload = await response.json();
		if (!response.ok) throw new Error(payload.error || "队列操作失败");
		if (disposed) return;
		accept(payload.room);
		confirmClear = false;
		notice = action === "clear" ? "已清空待播点歌，当前歌曲和播放歌单已保留" : action === "shuffle" ? "已打乱待播歌曲，不打断当前播放" : "已更新茶室播放模式";
		noticeTimer = setTimeout(() => { notice = ""; }, 2600);
	} catch (reason) {
		if (!disposed) error = reason instanceof Error ? reason.message : "队列操作失败";
	} finally {
		if (!disposed) { busy = ""; busyAction = ""; }
	}
}
async function toggleListening() {
	if (!room.settings.playbackEnabled) { notice = "茶室播放已暂停，请等待管理员恢复"; return; }
	if (!room.current) { notice = "现在没有正在播放的歌曲，点歌后会自动开始"; return; }
	wantsListening = !listening;
	if (listening) {
		audio?.pause();
		listening = false;
	} else if (!audio?.getAttribute("src") || error) await loadTrack(true);
	else await play();
}
function canRemove(track: TeaQueueEntry) {
	return (
		canRequest &&
		track.status !== "playing" &&
		(room.viewer?.isAdmin ||
			(!track.isDefault && track.requester?.id === room.viewer?.id))
	);
}
function canRemovePlaylistTrack(index: number) {
	const playlist = room.playbackPlaylist;
	return Boolean(
		canRequest && playlist && playlist.tracks.length > 1 && index >= playlist.nextIndex &&
		(room.viewer?.isAdmin || playlist.selectedBy?.id === room.viewer?.id),
	);
}
function previewSeek(event: Event & { currentTarget: HTMLInputElement }) {
	if (seekDraft === null) seekPlaybackId = room.playbackId;
	seekDraft = Number(event.currentTarget.value);
}
async function commitSeek() {
	if (seekDraft === null) return;
	if (!canSkip || busy || !room.current) { seekDraft = null; return; }
	const seconds = seekDraft;
	const playbackId = seekPlaybackId;
	busy = "seek";
	error = "";
	try {
		const response = await fetch(`${endpoint}/music/seek/`, {
			method: "POST",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ seconds, playbackId }),
		});
		const payload = await response.json();
		if (!response.ok) throw new Error(payload.error || "调整播放进度失败");
		if (!disposed) {
			accept(payload.room);
			syncAudio(true);
		}
	} catch (reason) {
		if (!disposed)
			error = reason instanceof Error ? reason.message : "调整播放进度失败";
	} finally {
		if (!disposed) {
			busy = "";
			seekDraft = null;
		}
	}
}
$effect(() => {
	if (audio) audio.volume = volume;
});
$effect(() => {
	if (!room.settings.playbackEnabled) {
		audio?.pause();
		listening = false;
	} else if (connected && wantsListening && room.current && audio?.getAttribute("src") && !listening) {
		void play();
	}
});
$effect(() => {
	window.dispatchEvent(new CustomEvent(CHAT_MUSIC_STATE, { detail: { expanded } }));
});
$effect(() => {
	if (view !== "lyrics" || activeLine < 0 || !lyricContainer) return;
	const element = lyricContainer.querySelector<HTMLElement>(
		`[data-line="${activeLine}"]`,
	);
	if (element)
		lyricContainer.scrollTo({
			top:
				element.offsetTop -
				lyricContainer.clientHeight / 2 +
				element.clientHeight / 2,
			behavior: "smooth",
		});
});
onMount(() => {
	disposed = false;
	const togglePanel = () => { expanded = !expanded; };
	const closePanel = (event: KeyboardEvent) => { if (event.key === "Escape") expanded = false; };
	window.addEventListener(CHAT_MUSIC_TOGGLE, togglePanel);
	window.addEventListener("keydown", closePanel);
	void refresh();
	// A hidden, paused player only needs a fresh snapshot on return.
	// Keep background playback and track changes in sync while listening.
	const poll = setInterval(() => {
		if (!document.hidden || listening || wantsListening) void refresh();
	}, 3000);
	const clock = setInterval(() => {
		if (connected && (!document.hidden || listening || wantsListening)) {
			if (seekDraft === null) elapsed = playhead();
			if (room.current && elapsed >= room.current.duration) void refresh();
		}
	}, 500);
	const visible = () => {
		if (!document.hidden) {
			if (connected && seekDraft === null) elapsed = playhead();
			void refresh();
		}
	};
	document.addEventListener("visibilitychange", visible);
	return () => {
		window.removeEventListener(CHAT_MUSIC_TOGGLE, togglePanel);
		window.removeEventListener("keydown", closePanel);
		disposed = true;
		generation++;
		clearInterval(poll);
		clearInterval(clock);
		clearTimeout(noticeTimer);
		sourceController?.abort();
		searchController?.abort();
		pollController?.abort();
		document.removeEventListener("visibilitychange", visible);
		audio?.pause();
		audio?.removeAttribute("src");
		audio?.load();
	};
});
</script>

<section id="tea-jukebox" class="jukebox" class:expanded aria-label="听雨点歌台" aria-busy={startupPending}>
	<audio bind:this={audio} preload="auto" onloadedmetadata={() => syncAudio()} onended={() => void refresh()} onerror={() => { if (audio?.getAttribute("src")) { listening = false; error = "音源暂时无法播放，可重试收听或在队列切歌"; } }}></audio>
	<header><div><Icon icon="mingcute:music-2-line" /><h2>听雨点歌台</h2></div><div class="panel-header-actions">{#if !startupPending && room.viewer?.isAdmin}<ChatMusicAdminSettings {endpoint} onroom={accept} roomSettings={room.settings} />{/if}<span class="live" class:offline={startupPending || !connected || !room.settings.playbackEnabled}><i></i>{startupPending ? "连接中" : !connected ? "暂未连接" : room.settings.playbackEnabled ? "一起听" : "已暂停"}</span><button type="button" class="panel-close" aria-label="关闭点歌台" onclick={() => expanded = false}><Icon icon="mingcute:close-line" /></button></div></header>
	<div class="music-layers">
	<div class="music-content" class:tea-startup-content={synchronizedStartup} class:tea-startup-hidden={startupPending} class:standalone-loading={startupPending && !synchronizedStartup} inert={startupPending}>
	<nav class="tabs" aria-label="点歌台视图" style:--active-tab={views.indexOf(view)}><button aria-pressed={view === "lyrics"} class:active={view === "lyrics"} onclick={() => view = "lyrics"}>歌词</button><button aria-pressed={view === "search"} class:active={view === "search"} onclick={() => view = "search"}><Icon icon="mingcute:search-line" />搜索</button><button aria-pressed={view === "queue"} class:active={view === "queue"} onclick={() => view = "queue"}>已点 <span>{queueCount}</span></button><button aria-pressed={view === "playlist"} class:active={view === "playlist"} onclick={() => { view = "playlist"; void refreshPlaylists(); }}><Icon icon="mingcute:music-2-line" />歌单</button><button aria-pressed={view === "history"} class:active={view === "history"} onclick={() => view = "history"}>历史 <span>{room.history.length}</span></button></nav>
	{#if view === "lyrics"}
		<div class="now-playing" class:idle={!room.current}>
		{#if room.current}
			<div class="track-intro"><div class="artwork">{#if room.current.cover}<img src={room.current.cover} alt="" />{:else}<Icon icon="mingcute:music-2-line" />{/if}<span class="equalizer" class:moving={listening}><i></i><i></i><i></i></span></div><div class="track-copy"><span class="eyebrow">{room.settings.playbackEnabled ? "正在播放" : "全室暂停"}</span><h3 title={room.current.title}>{room.current.title}</h3><p title={room.current.artist}>{room.current.artist}</p><span class="requester">{room.current.isDefault ? room.current.defaultSource === "featured" ? "茶室精选" : room.current.defaultSource === "playlist" ? room.playbackPlaylist?.name ?? "歌单播放" : "茶室常驻" : `${room.current.requester?.nick ?? "茶友"} 点播`}</span></div></div>
			<div class="timeline"><input class="timeline-range" aria-label="茶室共享播放进度" aria-valuetext={`${time(seekDraft ?? elapsed)} / ${time(room.current.duration)}`} title={canSkip ? "拖动可调整全茶室播放进度" : "当前账号没有调整进度权限"} type="range" min="0" max={Math.max(0, room.current.duration - 0.1)} step="0.1" value={seekDraft ?? elapsed} style={`--progress: ${Math.min(100, (seekDraft ?? elapsed) / room.current.duration * 100)}%`} disabled={!canSkip || busy === "seek"} oninput={previewSeek} onchange={commitSeek} onpointercancel={() => seekDraft = null} /></div><div class="time-labels"><span>{time(seekDraft ?? elapsed)}</span><span>{time(room.current.duration)}</span></div>
		{:else}
			<div class="idle-state"><Icon icon="mingcute:music-2-line" /><strong>等待茶友点歌</strong><span>{room.settings.playbackEnabled ? "点播歌曲会自动开始播放" : "茶室播放已暂停，队列会保留"}</span></div>
		{/if}
		<div class="listen-controls"><button class="listen" class:active={listening} onclick={toggleListening} disabled={loading || !connected || !room.current || !room.settings.playbackEnabled}><Icon icon={listening ? "mingcute:pause-fill" : "mingcute:play-fill"} />{loading ? "加载音源…" : !room.settings.playbackEnabled ? "茶室已暂停" : !room.current ? "等待点歌" : listening ? "暂停收听" : "开始收听"}</button><label class="volume" title={`本机音量 ${Math.round(volume * 100)}%`}><Icon icon="mingcute:volume-line" /><input aria-label="本机音量" aria-valuetext={`${Math.round(volume * 100)}%`} type="range" min="0" max="1" step="0.01" style={`--volume: ${volume * 100}%`} bind:value={volume} /></label></div>
	</div>
	{/if}

	<div class="feedback" class:active={Boolean(error || notice)} aria-live="polite">{#if error}<p class="error">{error}</p>{:else if notice}<p>{notice}</p>{/if}</div>
	{#if view === "queue"}
		<div class="queue-summary">
			<h4><Icon icon="mingcute:list-check-line" style="font-size: 14px" />播放队列</h4>
			<ChatMusicModeMenu id="tea-music-mode-header" compact value={room.repeat === "one" ? "one" : room.order === "shuffle" ? "shuffle" : "all"} disabled={!canSkip} busy={Boolean(busy)} onselect={(value) => void queueControl("mode", { repeat: value === "one" ? "one" : "all", order: value === "shuffle" ? "shuffle" : "sequence" })} />
			<span class="queue-chip wait-chip" title="等待队尾歌曲开始播放的时间"><Icon icon="mingcute:time-line" />{waitLabel}</span>
		</div>
		<div class="queue-scroll">
			{#each [...(room.current && !room.current.isDefault ? [room.current] : []), ...waiting, ...played] as track (track.entryId)}
				<div class="queue-row" class:current={track.status === "playing"} class:played={track.status === "played"}>
					<div class="result-art queue-art" aria-hidden="true">{#if track.cover}<img src={track.cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div>
					<div class="queue-copy">
						<div class="queue-title"><strong title={track.title}>{track.title}</strong>{#if track.isDefault}<small class="default-badge">{track.defaultSource === "featured" ? "精选" : track.defaultSource === "playlist" ? "歌单" : "常驻"}</small>{/if}</div>
						<span title={`${track.artist}${!track.isDefault ? ` · ${track.requester?.nick ?? "茶友"} 点播` : ""}`}>{track.artist}{#if track.status === "played"}<small> · 已播完</small>{:else if !track.isDefault}<small> · {track.requester?.nick ?? "茶友"} 点播</small>{/if}</span>
					</div>
					{#if track.status !== "playing"}
						<div class="row-actions" role="group" aria-label={`${track.title} 的队列操作`}>
							{#if track.status === "waiting"}<button type="button" onclick={() => mutate("promote", track.entryId)} disabled={!canSkip} aria-disabled={Boolean(busy)} aria-busy={busy === track.entryId && busyAction === "promote"} title="置顶，下一首播放" aria-label={`置顶 ${track.title}`}><Icon icon="mingcute:arrow-up-line" /></button>{/if}
							<button type="button" class="queue-play" onclick={() => mutate("play", track.entryId)} disabled={!canSkip} aria-disabled={Boolean(busy)} aria-busy={busy === track.entryId && busyAction === "play"} title={canSkip ? "立即为茶室播放" : "当前账号没有切歌权限"} aria-label={`立即播放 ${track.title}`}><Icon icon="mingcute:play-fill" /></button>
							{#if canRemove(track)}<button type="button" class="queue-remove" onclick={() => mutate("remove", track.entryId)} aria-disabled={Boolean(busy)} aria-busy={busy === track.entryId && busyAction === "remove"} title="移除歌曲" aria-label={`移除 ${track.title}`}><Icon icon="mingcute:close-line" /></button>{/if}
						</div>
					{:else}<span class="playing-tag"><i></i>{room.settings.playbackEnabled ? "播放中" : "已暂停"}</span>{/if}
				</div>
			{/each}
			{#if room.playbackPlaylist}
				<section class="queue-playlist-group" aria-label="当前自动播放歌单">
					<button type="button" class="queue-playlist-summary" aria-expanded={queuePlaylistExpanded} onclick={() => queuePlaylistExpanded = !queuePlaylistExpanded}>
						<div class="result-art queue-playlist-cover">{#if room.playbackPlaylist.cover}<img src={room.playbackPlaylist.cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div>
						<div class="queue-copy"><div class="queue-title"><strong title={room.playbackPlaylist.name}>{room.playbackPlaylist.name}</strong><small class="default-badge">{room.playbackPlaylist.source === "featured" ? "精选歌单" : room.playbackPlaylist.source === "resident" ? "常驻歌单" : room.playbackPlaylist.source === "shared" ? "共享歌单" : "个人歌单"}</small></div><span>{room.playbackPlaylist.trackCount} 首{room.playbackPlaylist.selectedBy ? ` · ${room.playbackPlaylist.selectedBy.nick} 选择播放` : " · 茶室默认"}</span><small>{room.playbackPlaylist.currentTrackId ? `歌单播放中 · ${room.playbackPlaylist.tracks.find((track) => track.id === room.playbackPlaylist?.currentTrackId)?.title ?? ""}` : room.playbackPlaylist.nextTrackId ? `待播点歌结束后继续 · ${room.playbackPlaylist.tracks.find((track) => track.id === room.playbackPlaylist?.nextTrackId)?.title ?? ""}` : room.settings.loopDefaults ? "本轮结束后继续循环" : "本轮已播完，等待点歌"}</small></div>
						<Icon icon={queuePlaylistExpanded ? "mingcute:up-line" : "mingcute:down-line"} />
					</button>
					<div class="queue-playlist-actions"><button type="button" class="queue-playlist-change" onclick={choosePlaylist}><Icon icon="mingcute:music-2-line" />选择其他歌单</button></div>
					{#if queuePlaylistExpanded}
						<div class="queue-playlist-list">
							{#each room.playbackPlaylist.tracks as track, index (track.id)}
								{@const isCurrent = track.id === room.playbackPlaylist.currentTrackId}
								{@const isPlayed = index < room.playbackPlaylist.nextIndex && !isCurrent}
								{@const isNext = track.id === room.playbackPlaylist.nextTrackId}
								<div class="queue-row" class:current={isCurrent} class:played={isPlayed}>
									<div class="result-art queue-art">{#if track.cover}<img src={track.cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div>
									<div class="queue-copy"><div class="queue-title"><strong title={track.title}>{track.title}</strong>{#if isCurrent}<small class="default-badge">播放中</small>{:else if isNext}<small class="default-badge">下一首</small>{/if}</div><span title={track.artist}>{track.artist} · {time(track.duration)}{#if isPlayed}<small> · 已播完</small>{/if}</span></div>
									{#if isCurrent}<span class="playing-tag"><i></i>播放中</span>{:else}<div class="row-actions" role="group" aria-label={`${track.title} 的歌单播放操作`}>
										{#if !isPlayed && !isNext}<button type="button" onclick={() => void playlistQueueAction("promote", track.id)} disabled={!canSkip} aria-disabled={Boolean(busy)} aria-busy={busy === track.id && busyAction === "promote"} title="设为歌单下一首" aria-label={`设为下一首 ${track.title}`}><Icon icon="mingcute:arrow-up-line" /></button>{/if}
										<button type="button" class="queue-play" onclick={() => void playlistQueueAction("play", track.id)} disabled={!canSkip} aria-disabled={Boolean(busy)} aria-busy={busy === track.id && busyAction === "play"} title={canSkip ? "立即为茶室播放" : "当前账号没有切歌权限"} aria-label={`立即播放 ${track.title}`}><Icon icon="mingcute:play-fill" /></button>
										{#if canRemovePlaylistTrack(index)}<button type="button" class="queue-remove" onclick={() => void playlistQueueAction("remove", track.id)} aria-disabled={Boolean(busy)} aria-busy={busy === track.id && busyAction === "remove"} title={room.playbackPlaylist?.source === "resident" || room.playbackPlaylist?.source === "featured" ? "从播放歌单移除" : "从本轮歌单移除"} aria-label={`从播放歌单移除 ${track.title}`}><Icon icon="mingcute:close-line" /></button>{/if}
									</div>{/if}
								</div>
							{:else}<p class="queue-playlist-empty">这份歌单暂时没有可播放歌曲</p>{/each}
						</div>
					{/if}
				</section>
			{/if}
			{#if !waiting.length}<div class="empty"><Icon icon="mingcute:music-2-line" /><p>{room.current ? "已点歌曲优先播放" : "现在没有正在播放的歌曲"}</p><span>{room.playbackPlaylist && room.settings.loopDefaults ? `待播歌曲结束后将继续「${room.playbackPlaylist.name}」` : room.playbackPlaylist ? "当前歌单本轮已播完，点歌后会重新开始" : "点播歌曲会自动开始播放"}</span><button onclick={() => view = "search"}>去点歌 ＋</button></div>{/if}</div>
	{:else if view === "search"}
		<form class="search-form" onsubmit={(event) => { event.preventDefault(); void search(); }}><Icon icon="mingcute:search-line" /><input bind:value={query} maxlength="80" placeholder="搜索歌曲、歌手" aria-label="搜索歌曲或歌手" /><button disabled={searching || !query.trim()}>{searching ? "搜索中" : "搜索"}</button></form><p class="search-tip">{!connected ? "连接茶室后即可点歌" : !room.settings.playbackEnabled ? "茶室播放已暂停，队列会保留" : !requestAllowed ? room.viewer?.requestBlockReason || "当前账号暂时不能点歌" : room.viewer?.isAdmin ? `管理员点歌会加入常驻歌单并优先播放；待播点歌结束后继续「${room.playbackPlaylist?.name ?? (room.settings.playbackSource === "featured" ? "茶室精选" : "常驻歌单") }」` : "点歌只加入队尾，不打断正在播放的歌"}</p>
		<div class="search-scroll">{#each results as track (track.mid)}{@const queued = room.entries.some((item) => item.mid === track.mid && item.status !== "played")}<div class="search-row"><div class="result-art">{#if track.cover}<img src={track.cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div><div class="queue-copy"><strong title={track.title}>{track.title}</strong><span title={track.artist}>{track.artist}</span></div><button type="button" class="add-song" class:queued onclick={() => mutate("add", track.mid)} disabled={!requestAllowed} title={room.viewer?.requestBlockReason} aria-disabled={Boolean(busy) || (queued && !room.viewer?.isAdmin)} aria-busy={busy === track.mid && busyAction === "add"} aria-label={`点歌 ${track.title}`}>{queued ? "已点" : "＋"}</button></div>{:else}<div class="empty"><Icon icon="mingcute:search-line" /><p>{searched ? "没有找到歌曲，换个关键词试试" : "想听什么，就搜什么"}</p><span>为茶室添一首喜欢的歌</span></div>{/each}</div>
	{:else if view === "playlist"}
		<div class="playlist-content">
			<nav class="playlist-categories" aria-label="歌单分类">
				<button class:active={playlistSection === "featured"} onclick={() => { playlistSection = "featured"; playlistQuery = ""; backToPlaylists(); }}>精选歌单</button>
				<button class:active={playlistSection === "personal"} onclick={() => { playlistSection = "personal"; playlistQuery = ""; backToPlaylists(); }}>个人歌单 <span>{personalPlaylists.length}</span></button>
				<button class:active={playlistSection === "shared"} onclick={() => { playlistSection = "shared"; playlistQuery = ""; backToPlaylists(); }}>共享歌单 <span>{sharedPlaylists.length}</span></button>
			</nav>
			{#if activePlaylist}
				<div class="playlist-detail-head">
					<button class="playlist-back" type="button" onclick={backToPlaylists}><Icon icon="mingcute:arrow-left-line" />返回歌单</button>
					<div class="playlist-identity">
						<div class="playlist-cover">{#if activePlaylist.cover}<img src={activePlaylist.cover} alt="" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div>
						<div class="playlist-heading"><strong title={activePlaylist.name}>{activePlaylist.name}</strong><span>{playlistPlatformNames[activePlaylist.platform]} · {activePlaylist.trackCount} 首 · 可播放 {playableTracks(activePlaylist)} 首{activePlaylist.creator ? ` · ${activePlaylist.creator}` : ""}</span><small>更新于 {playlistUpdatedAt(activePlaylist.updatedAt)}</small></div>
					</div>
					<div class="playlist-actions" aria-label="歌单操作">
						<button type="button" class="play-playlist" title={playlistPlayBlockReason || (playableTracks(activePlaylist) ? "直接播放这份歌单" : "这份歌单没有匹配成功且可播放的歌曲")} aria-busy={busy === `playlist:${activePlaylist.id}`} disabled={!canPlayPlaylist || !playableTracks(activePlaylist)} onclick={() => void playPlaylist(activePlaylist.id, activePlaylist.name)}><Icon icon="mingcute:play-fill" />播放歌单</button>
						{#if room.viewer?.isAdmin}<button type="button" class="set-featured" title="将这份歌单设为全茶室精选" aria-busy={featureSaving} disabled={featureSaving} onclick={() => void setFeaturedPlaylist(activePlaylist)}>{room.featuredPlaylist?.sourcePlaylistId === activePlaylist.id ? "更新精选" : "设为精选"}</button>{/if}
				{#if activePlaylist.isMine}
							<button type="button" title={activePlaylist.shared ? "取消共享" : "分享给茶友"} aria-label={activePlaylist.shared ? "取消共享歌单" : "分享歌单给茶友"} aria-busy={busy === activePlaylist.id} onclick={() => void togglePlaylistShare(activePlaylist)}><Icon icon={activePlaylist.shared ? "mingcute:share-3-fill" : "mingcute:share-3-line"} /></button>
							<button type="button" title="从来源更新歌单" aria-label="从来源更新歌单" disabled={playlistImporting} aria-busy={playlistImporting} onclick={() => void importPlaylist(activePlaylist)}><Icon icon="mingcute:refresh-2-line" /></button>
				{/if}
				{#if canDeletePlaylist(activePlaylist)}
							<button type="button" class="delete-playlist" title="删除个人歌单" aria-label="删除个人歌单" aria-busy={busy === activePlaylist.id} onclick={() => void deletePlaylist(activePlaylist)}><Icon icon="mingcute:delete-2-line" /></button>
						{/if}
					</div>
					{#if activePlaylist.shared && !activePlaylist.isMine}<span class="shared-badge"><Icon icon="mingcute:share-3-line" />茶友共享</span>{/if}
				</div>
				<div class="playlist-track-list" aria-label={`${activePlaylist.name}歌曲`}>
					{#each activePlaylist.tracks as track, index (index)}
						{@const queued = Boolean(track.mid && room.entries.some((item) => item.mid === track.mid && item.status !== "played"))}
						<div class="playlist-track-row">
							<div class="result-art">{#if track.cover}<img src={track.cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div>
							<div class="queue-copy"><strong title={track.title}>{track.title}</strong><span title={track.artist}>{track.artist} · {track.duration ? time(track.duration) : "时长未知"}</span></div>
							{#if track.mid}<button type="button" class="add-song" class:queued onclick={() => mutate("add", track.mid)} disabled={!requestAllowed} title={room.viewer?.requestBlockReason || (queued ? "已在队列中" : "加入茶室队列")} aria-disabled={Boolean(busy) || (queued && !room.viewer?.isAdmin)} aria-busy={busy === track.mid && busyAction === "add"} aria-label={`点播 ${track.title}`}>{queued ? "已点" : "＋"}</button>
							{:else}<button type="button" class="add-song playlist-unmatched" title="未能自动匹配，点这里在茶室搜索" aria-label={`搜索匹配 ${track.title}`} onclick={() => { query = `${track.title} ${track.artist}`.trim(); view = "search"; void search(); }}><Icon icon="mingcute:search-line" /></button>{/if}
						</div>
					{:else}<div class="empty"><Icon icon="mingcute:music-2-line" /><p>这份歌单暂时没有歌曲</p></div>{/each}
				</div>
			{:else if playlistSection === "featured"}
				{#if featuredOpened}
					<div class="playlist-detail-head">
						<button class="playlist-back" type="button" onclick={backToPlaylists}><Icon icon="mingcute:arrow-left-line" />返回歌单</button>
						<div class="playlist-identity"><div class="playlist-cover featured-cover">{#if featuredTracks[0]?.cover}<img src={featuredTracks[0].cover} alt="" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div><div class="playlist-heading"><strong>{room.featuredPlaylist?.name ?? "茶室精选"}</strong><span>{featuredTracks.length} 首 · 精选歌单{room.featuredPlaylist?.creator ? ` · ${room.featuredPlaylist.creator}` : ""}</span><small>{room.playbackPlaylist?.sourcePlaylistId === room.featuredPlaylist?.sourcePlaylistId ? "当前正在播放这份精选歌单" : "可直接播放，接替当前自动播放歌单"}{room.featuredPlaylist?.skippedTrackCount ? ` · ${room.featuredPlaylist.skippedTrackCount} 首未能加入播放` : ""}</small></div></div>
						{#if room.featuredPlaylist}<div class="playlist-actions"><button type="button" class="play-playlist" title="直接播放茶室精选歌单" aria-busy={busy === `playlist:${room.featuredPlaylist.sourcePlaylistId}`} disabled={!canPlayPlaylist || !featuredTracks.length} onclick={playFeaturedPlaylist}><Icon icon="mingcute:play-fill" />播放精选</button></div>{/if}
					</div>
					<div class="playlist-track-list" aria-label="茶室精选歌曲">
						{#each featuredTracks as track, index (index)}
							{@const queued = Boolean(track.mid && room.entries.some((item) => item.mid === track.mid && item.status !== "played"))}
							<div class="playlist-track-row"><div class="result-art">{#if track.cover}<img src={track.cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div><div class="queue-copy"><strong title={track.title}>{track.title}</strong><span title={track.artist}>{track.artist} · {time(track.duration)}</span></div>{#if track.mid}<button type="button" class="add-song" class:queued onclick={() => mutate("add", track.mid || "")} disabled={!requestAllowed} title={room.viewer?.requestBlockReason || "加入茶室队列"} aria-disabled={Boolean(busy) || (queued && !room.viewer?.isAdmin)} aria-busy={busy === track.mid && busyAction === "add"} aria-label={`点播 ${track.title}`}>{queued ? "已点" : "＋"}</button>{/if}</div>
						{:else}<div class="empty"><Icon icon="mingcute:music-2-line" /><p>{room.featuredPlaylist ? "茶室精选歌单还是空的" : "站长还没有设置精选歌单"}</p><span>{room.viewer?.isAdmin ? "从个人歌单或共享歌单中打开一份，再点「设为精选」" : "站长可以从个人歌单或共享歌单中选择"}</span></div>{/each}
					</div>
				{:else}
					<div class="playlist-card featured-card">
						<button type="button" class="playlist-card-open" onclick={openFeaturedPlaylist}>
							<div class="playlist-cover featured-cover">{#if featuredTracks[0]?.cover}<img src={featuredTracks[0].cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div>
							<div class="playlist-heading"><strong>{room.featuredPlaylist?.name ?? "茶室精选"}</strong><span>{featuredTracks.length} 首 · 精选歌单</span><small>{room.playbackPlaylist?.sourcePlaylistId === room.featuredPlaylist?.sourcePlaylistId ? "当前播放歌单" : "点击查看歌单"}</small></div>
							<Icon icon="material-symbols:arrow-right-alt-rounded" />
						</button>
						<button type="button" class="playlist-play" title="直接播放茶室精选歌单" aria-busy={Boolean(room.featuredPlaylist && busy === `playlist:${room.featuredPlaylist.sourcePlaylistId}`)} disabled={!canPlayPlaylist || !room.featuredPlaylist || !featuredTracks.length} onclick={playFeaturedPlaylist}><Icon icon="mingcute:play-fill" /><span>播放</span></button>
					</div>
				{/if}
			{:else}
				{#if playlistSection === "personal"}
					<form class="playlist-import" onsubmit={(event) => { event.preventDefault(); void importPlaylist(); }}>
						<div class="playlist-import-heading"><strong>导入外部歌单</strong><span>Playlist Out</span></div>
						<div class="playlist-import-row"><input bind:value={playlistInput} maxlength="2048" placeholder="粘贴歌单链接或分享内容" aria-label="外部歌单链接" /><button type="submit" disabled={playlistImporting || !playlistInput.trim()}>{playlistImporting ? "导入中" : "导入"}</button></div>
						{#if playlistProgress}<small class="playlist-progress">{playlistProgress}</small>{:else}<small>支持 QQ 音乐、网易云等平台；个人歌单会同步保存到茶室</small>{/if}
					</form>
				{/if}
							{#if playlistPlayBlockReason}<p class="playlist-permission-tip">{playlistPlayBlockReason}</p>{/if}
				<div class="playlist-collection-list">
								{#if playlistCollection.length > 5}<label class="playlist-filter"><Icon icon="mingcute:search-line" /><input bind:value={playlistQuery} placeholder="搜索歌单名称或歌手" aria-label="搜索歌单名称或歌手" />{#if playlistQuery}<button type="button" aria-label="清空搜索" onclick={() => playlistQuery = ""}>×</button>{/if}</label>{/if}
							{#each visiblePlaylists as playlist (playlist.id)}
						<div class="playlist-card">
							<button type="button" class="playlist-card-open" onclick={() => void openPlaylist(playlist.id)} aria-busy={playlistAction === playlist.id}>
								<div class="playlist-cover">{#if playlist.cover}<img src={playlist.cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div>
										<div class="playlist-heading"><strong title={playlist.name}>{playlist.name}</strong><span>{playlistPlatformNames[playlist.platform]} · {playlist.trackCount} 首 · 可播放 {playlist.playableTrackCount} 首{playlist.creator ? ` · ${playlist.creator}` : ""}</span><small>{playlistSection === "shared" ? playlist.isMine ? "你分享的歌单" : "茶友共享" : `更新于 ${playlistUpdatedAt(playlist.updatedAt)}`}</small></div>
								<Icon icon="material-symbols:arrow-right-alt-rounded" />
							</button>
									<div class="playlist-card-actions">
										<button type="button" class="playlist-play" title={playlistPlayBlockReason || (playlist.playableTrackCount ? "直接播放这份歌单" : "这份歌单没有匹配成功且可播放的歌曲")} aria-label={`播放歌单 ${playlist.name}`} aria-busy={busy === `playlist:${playlist.id}`} disabled={!canPlayPlaylist || !playlist.playableTrackCount || busy === `playlist:${playlist.id}`} onclick={() => void playPlaylist(playlist.id, playlist.name)}><Icon icon="mingcute:play-fill" /><span>播放</span></button>
										{#if canDeletePlaylist(playlist)}<button type="button" class="delete-playlist" title="删除歌单" aria-label={`删除歌单 ${playlist.name}`} aria-busy={busy === playlist.id} disabled={Boolean(busy)} onclick={() => void deletePlaylist(playlist)}><Icon icon="mingcute:delete-2-line" /></button>{/if}
									</div>
						</div>
					{:else}
								<div class="empty playlist-empty"><Icon icon={playlistQuery ? "mingcute:search-line" : playlistSection === "personal" ? "mingcute:link-2-line" : "mingcute:share-3-line"} /><p>{playlistLoading ? "正在读取歌单…" : playlistQuery ? "没有找到匹配的歌单" : playlistSection === "personal" ? "还没有个人歌单" : "茶友还没有分享歌单"}</p><span>{playlistQuery ? "试试其他歌单名称或歌手" : playlistSection === "personal" ? "粘贴上方链接，导入喜欢的音乐" : "导入歌单后可以分享给茶友"}</span></div>
					{/each}
				</div>
			{/if}
		</div>
	{:else if view === "history"}
		<div class="history-scroll" aria-label="最近播放历史">
			{#each room.history as track (track.historyId)}
				{@const queued = Boolean(track.mid && room.entries.some((item) => item.mid === track.mid && item.status !== "played"))}
				<div class="search-row history-row">
					<div class="result-art">{#if track.cover}<img src={track.cover} alt="" loading="lazy" />{:else}<Icon icon="mingcute:music-2-line" />{/if}</div>
					<div class="history-copy">
						<div class="history-heading"><strong title={track.title}>{track.title}</strong><small class="history-count" title={track.requestCountIncomplete ? "旧记录未保存完整点播次数，仅显示可确认的次数" : "累计成功点歌次数，自动循环不计入"}>{track.requestCountIncomplete && !track.requestCount ? "未统计" : `点播 ${track.requestCountIncomplete ? "≥" : ""}${track.requestCount ?? 0} 次`}</small></div>
						<div class="history-detail"><span title={track.artist}>{track.artist}</span><small>{historyTime(track)}</small></div>
					</div>
					{#if track.mid}<button type="button" class="add-song history-add" class:queued onclick={() => mutate("add", track.mid || "")} disabled={!requestAllowed} title={room.viewer?.requestBlockReason || "再次点歌"} aria-disabled={Boolean(busy) || (queued && !room.viewer?.isAdmin)} aria-busy={busy === track.mid && busyAction === "add"} aria-label={`再次点歌 ${track.title}`}><span aria-hidden="true">{queued ? "✓" : "＋"}</span><small>{queued ? "已点" : "点歌"}</small></button>{/if}
				</div>
			{:else}
				<div class="empty"><Icon icon="mingcute:history-line" /><p>还没有播放记录</p><span>歌曲播放完毕后会出现在这里</span></div>
			{/each}
		</div>
	{:else}
		<div class="lyrics" bind:this={lyricContainer}>{#each lines as line, index}<p data-line={index} class:highlight={index === activeLine}>{line.text}</p>{:else}<div class="empty"><Icon icon="mingcute:music-2-line" /><p>{lyricsLoading ? "正在寻找歌词…" : "让音乐陪你坐一会儿"}</p><span>{lyricsLoading ? "" : "这首歌暂时没有歌词"}</span></div>{/each}</div>
	{/if}
	{#if view === "queue" && confirmClear}<div class="queue-confirm" role="group" aria-label="确认清空队列"><span>保留当前歌曲与播放歌单</span><button type="button" aria-disabled={Boolean(busy)} aria-busy={busy === "clear"} onclick={() => void queueControl("clear")}>确认清空</button><button type="button" aria-disabled={Boolean(busy)} onclick={() => { if (!busy) confirmClear = false; }}>取消</button></div>{/if}
	{#if view === "queue"}<footer class="queue-toolbar" aria-label="播放队列操作">
		<button type="button" disabled={!canRequest || !room.viewer?.isAdmin || waiting.length < 1} aria-disabled={Boolean(busy)} title={room.viewer?.isAdmin ? "清空待播点歌，保留当前歌曲和播放歌单" : "仅站长可以清空共享队列"} onclick={() => { if (!busy) confirmClear = !confirmClear; }}><Icon icon="mingcute:delete-2-line" />清空点歌</button>
		<div class="repeat-control"><ChatMusicModeMenu id="tea-music-mode-footer" value={room.repeat === "one" ? "one" : room.order === "shuffle" ? "shuffle" : "all"} disabled={!canSkip} busy={Boolean(busy)} onselect={(value) => void queueControl("mode", { repeat: value === "one" ? "one" : "all", order: value === "shuffle" ? "shuffle" : "sequence" })} /></div>
		<button type="button" disabled={!canSkip || waiting.length < 2} aria-disabled={Boolean(busy)} aria-busy={busy === "shuffle"} title="打乱待播歌曲，不打断当前播放" onclick={() => void queueControl("shuffle")}><Icon icon="mingcute:shuffle-line" />全部随机</button>
	</footer>{/if}
	</div>
	{#if startupPending}
		<div class="music-startup-placeholder" out:fade={{ duration: chatStartupFadeDuration() }}>
			<ChatLoadingSkeleton variant="music" />
		</div>
	{/if}
	</div>
</section>

<style>
	.music-layers { position: relative; display: flex; flex-direction: column; flex: 1; min-height: 0; }
	.music-content { display: flex; flex-direction: column; flex: 1; min-height: 0; }
	.music-content.standalone-loading { visibility: hidden; }
	.music-startup-placeholder { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
	.jukebox { --accent: #588ed0; --music-action-bg: #588ed0; --music-muted: #7f8fa3; --music-subtle: #8b98a8; color-scheme: light; position: relative; contain: layout paint; display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; border: 1px solid #829bbb20; border-radius: 22px; background: var(--card-bg, #fff); color: var(--text-color, #334155); box-shadow: 0 8px 32px #7492ba08; font-size: 12px; }
	button { cursor: pointer; transition: background .18s, color .18s; } button:disabled { cursor: default; opacity: .45; } button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
	header { display: flex; align-items: center; justify-content: space-between; padding: 19px 18px 16px; } header > div { display: flex; gap: 8px; align-items: center; } header :global(.icon) { color: var(--accent); } h2 { font-weight: 700; font-size: 14px; } .live { display: flex; align-items: center; gap: 5px; font-size: 10px; color: var(--accent); } .live i { width: 5px; height: 5px; border-radius: 50%; background: #64b8ab; box-shadow: 0 0 0 3px #64b8ab13; } .live.offline { opacity: .6; }
	.now-playing { margin: 0 14px 16px; padding: 14px; border-radius: 16px; background: linear-gradient(135deg, #7dacf017, #eebed518); } .track-intro { display: flex; align-items: center; gap: 12px; } .artwork { position: relative; width: 76px; height: 76px; flex-shrink: 0; border-radius: 12px; overflow: hidden; background: #a5bedc20; display: grid; place-items: center; color: var(--accent); box-shadow: 0 4px 12px #607e9814; } .artwork img { width: 100%; height: 100%; object-fit: cover; } .track-copy { min-width: 0; } .eyebrow { color: var(--accent); font-size: 10px; } h3 { margin: 5px 0 3px; font-size: 16px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .track-copy p { opacity: .55; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; } .requester { display: inline-block; font-size: 9px; margin-top: 6px; opacity: .65; }
	.idle-state { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 105px; gap: 6px; color: #8498ae; text-align: center; } .idle-state :global(.inline-icon) { font-size: 22px; color: var(--accent); opacity: .7; } .idle-state strong { font-size: 12px; font-weight: 650; } .idle-state span { font-size: 10px; opacity: .72; }
	.equalizer { position: absolute; bottom: 5px; right: 5px; display: flex; gap: 2px; align-items: end; height: 15px; padding: 3px; border-radius: 4px; background: #22374e55; } .equalizer i { width: 2px; height: 4px; background: white; } .equalizer.moving i { animation: bars .8s ease-in-out infinite alternate; } .equalizer i:nth-child(2) { height: 8px; animation-delay: -.4s; } .equalizer i:nth-child(3) { height: 6px; animation-delay: -.2s; } @keyframes bars { to { height: 9px; } }
	.timeline { height: 18px; margin-top: 12px; overflow: visible; } .timeline-range { display: block; width: 100%; height: 18px; margin: 0; padding: 0; appearance: none; -webkit-appearance: none; background: transparent; cursor: pointer; } .timeline-range::-webkit-slider-runnable-track { height: 3px; border-radius: 4px; background: linear-gradient(to right, var(--accent) 0%, var(--accent) var(--progress), #8197b324 var(--progress), #8197b324 100%); } .timeline-range::-moz-range-track { height: 3px; border-radius: 4px; background: #8197b324; } .timeline-range::-moz-range-progress { height: 3px; border-radius: 4px; background: var(--accent); } .timeline-range::-webkit-slider-thumb { width: 12px; height: 12px; margin-top: -4.5px; appearance: none; -webkit-appearance: none; border: 2px solid var(--card-bg, #fff); border-radius: 50%; background: var(--accent); box-shadow: 0 1px 5px #355b872e; } .timeline-range::-moz-range-thumb { width: 9px; height: 9px; border: 2px solid var(--card-bg, #fff); border-radius: 50%; background: var(--accent); box-shadow: 0 1px 5px #355b872e; } .timeline-range:disabled { cursor: not-allowed; opacity: .5; } .timeline-range:focus-visible { outline: none; } .timeline-range:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 4px #588ed033; } .timeline-range:focus-visible::-moz-range-thumb { box-shadow: 0 0 0 4px #588ed033; } .time-labels { display: flex; justify-content: space-between; margin-top: 1px; font-size: 9px; opacity: .45; font-variant-numeric: tabular-nums; } .listen-controls { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 9px; } .listen { display: flex; align-items: center; gap: 6px; border-radius: 18px; padding: 7px 12px; background: var(--music-action-bg); color: #fff; font-size: 11px; } .listen.active { background: #7e9ec51f; color: var(--accent); } .volume { display: flex; align-items: center; gap: 8px; padding: 3px 9px; border: 1px solid #819bb91c; border-radius: 18px; background: #fff9; color: var(--accent); } .volume input { width: 72px; height: 20px; margin: 0; appearance: none; -webkit-appearance: none; background: transparent; cursor: pointer; } .volume input::-webkit-slider-runnable-track { height: 4px; border-radius: 4px; background: #8197b324; } .volume input::-moz-range-track { height: 4px; border-radius: 4px; background: #8197b324; } .volume input::-webkit-slider-thumb { width: 12px; height: 12px; margin-top: -4px; appearance: none; -webkit-appearance: none; border: 2px solid #fff; border-radius: 50%; background: var(--accent); box-shadow: 0 1px 4px #355b8735; } .volume input::-moz-range-thumb { width: 9px; height: 9px; border: 2px solid #fff; border-radius: 50%; background: var(--accent); box-shadow: 0 1px 4px #355b8735; }
	.tabs {
		position: relative;
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		flex-shrink: 0;
		gap: 3px;
		margin: 0 12px 12px;
		padding: 4px;
		background: color-mix(in srgb, var(--accent) 7%, transparent);
		border-radius: 14px;
	}
	.tabs::before {
		content: "";
		position: absolute;
		inset: 4px auto 4px 4px;
		width: calc((100% - 20px) / 5);
		border-radius: 10px;
		background: var(--card-bg, #fff);
		box-shadow: 0 1px 5px #30466b1a;
		transform: translateX(calc(var(--active-tab) * (100% + 3px)));
		pointer-events: none;
	}
	.tabs button {
		position: relative;
		display: flex;
		min-width: 0;
		min-height: 36px;
		align-items: center;
		justify-content: center;
		gap: 3px;
		padding: 7px 1px;
		border-radius: 10px;
		font-size: 12px;
		white-space: nowrap;
		opacity: .78;
	}
	.tabs button.active { color: var(--accent); opacity: 1; font-weight: 700; }
	.tabs button span { font-size: 10px; font-variant-numeric: tabular-nums; }
	.tabs button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
	@keyframes tea-player-enter {
		from { opacity: 0; transform: translateY(6px); }
		to { opacity: 1; transform: translateY(0); }
	}
	@media (prefers-reduced-motion: no-preference) {
		.tabs::before { transition: transform 225ms cubic-bezier(.2,.8,.25,1); }
		.tabs button { transition: opacity .15s, color .15s; }
		.music-content > :is(.now-playing, .queue-summary, .queue-scroll, .search-form, .search-scroll, .playlist-content, .history-scroll, .lyrics) {
			animation: tea-player-enter 185ms cubic-bezier(.2,.8,.25,1);
		}
		@media (max-width: 1180px) {
			.jukebox.expanded { animation: tea-player-enter 220ms cubic-bezier(.2,.8,.25,1); }
		}
	}
	.feedback { display: none; flex-shrink: 0; margin: 0 14px; pointer-events: none; }
	.feedback.active { display: block; margin-top: 8px; }
	.feedback p { padding: 8px 10px; border: 1px solid #819bb91f; border-radius: 10px; background: var(--card-bg, #fff); box-shadow: 0 3px 14px #425b7512; font-size: 10px; color: var(--accent); line-height: 1.7; }
	.feedback .error { color: #c4777f; }
	.row-actions button[aria-busy="true"], .add-song[aria-busy="true"] { position: relative; }
	.row-actions button[aria-busy="true"] :global(svg), .add-song[aria-busy="true"] { color: transparent; }
	.row-actions button[aria-busy="true"]::after, .add-song[aria-busy="true"]::after { content: ""; position: absolute; width: 12px; height: 12px; top: calc(50% - 6px); left: calc(50% - 6px); border: 1.5px solid #588ed033; border-top-color: var(--accent); border-radius: 50%; animation: music-pending .75s linear infinite; }
	.add-song.queued { font-size: 10px; }
	@keyframes music-pending { to { transform: rotate(360deg); } }
	.queue-summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px 6px; flex-shrink: 0; }
	.queue-summary h4 { display: flex; align-items: center; gap: 5px; flex-shrink: 0; font-size: 11px; font-weight: 600; color: var(--text-color, #334155); }
	.queue-chip { display: inline-flex; align-items: center; gap: 3px; padding: 4px 5px; border: 1px solid #adc4e11c; border-radius: 999px; background: #8eadd909; color: #7a8da8; font-size: 8px; white-space: nowrap; line-height: 1.2; font-variant-numeric: tabular-nums; }
	.queue-chip :global(.inline-icon) { font-size: 10px; }
	.queue-toolbar { display: flex; align-items: center; flex-shrink: 0; gap: 0; min-height: 42px; margin: 10px 12px 12px; padding: 5px 0; border: 1px solid #b9cde32e; border-radius: 15px; background: linear-gradient(135deg, #eaf2fe88, #f4f0fc66); box-shadow: 0 3px 10px #8198bc12, inset 0 1px 0 #ffffff80; color: #536681; }
	.queue-toolbar > button, .repeat-control { position: relative; display: flex; align-items: center; justify-content: center; gap: 5px; flex: 1; min-width: 0; min-height: 28px; padding: 4px 2px; color: inherit; border-radius: 0; font-size: 10px; white-space: nowrap; }
	.queue-toolbar > :not(:first-child) { border-left: 1px solid #a6bdd92b; }
	.queue-toolbar :global(.inline-icon) { font-size: 15px; }
	.queue-toolbar > button:hover:enabled { color: var(--accent); background: #8caee715; }
	.repeat-control { padding: 0; }
	.queue-confirm { position: absolute; z-index: 5; bottom: 70px; left: 14px; right: 14px; display: flex; align-items: center; gap: 7px; padding: 12px; border: 1px solid #819bb92b; border-radius: 12px; background: var(--card-bg, #fff); box-shadow: 0 4px 18px #425b751a; font-size: 9px; color: #8b9bae; }
	.queue-confirm span { flex: 1; }
	.queue-confirm button { padding: 4px; color: var(--accent); }
	.queue-scroll, .search-scroll, .history-scroll { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 12px 12px; scrollbar-width: thin; }
	.queue-row { position: relative; display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 6px; margin-bottom: 2px; border: 1px solid transparent; border-radius: 8px; }
	.queue-row.current { background: linear-gradient(110deg, #6a9ed013, #6a9ed006); border-color: #6a9ed012; }
	.queue-row.current::before { content: ""; position: absolute; left: -1px; top: 10px; bottom: 10px; width: 2px; border-radius: 2px; background: var(--accent); opacity: .65; }
	.queue-row.played { opacity: .6; }
	.queue-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.queue-title { display: flex; align-items: center; gap: 4px; min-width: 0; }
	.queue-copy strong { display: block; min-width: 0; font-weight: 600; font-size: 12px; line-height: 1.4; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.queue-copy > span { font-size: 10px; line-height: 1.4; opacity: .5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.queue-copy small { font-size: 9px; opacity: .45; }
	.queue-copy .default-badge { flex-shrink: 0; padding: 1px 4px; border: 1px solid #819bb91a; border-radius: 4px; font-size: 8px; line-height: 1.35; color: #8b9bae; opacity: 1; }
	.playing-tag { display: flex; align-items: center; gap: 4px; color: var(--accent); font-size: 9px; flex-shrink: 0; }
	.playing-tag i { width: 4px; height: 4px; border-radius: 50%; background: currentColor; }
	.row-actions { display: flex; align-items: center; flex-wrap: nowrap; gap: 3px; flex-shrink: 0; }
	.row-actions button { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; color: #8399b1; border: 1px solid #819bb918; border-radius: 6px; background: #819bb907; }
	.row-actions :global(.inline-icon) { font-size: 14px; }
	.row-actions .queue-play { color: var(--accent); border-color: #6a9ed01c; background: #6a9ed012; }
	.row-actions .queue-remove { color: #a0a9b6; }
	.row-actions button:hover:not(:disabled) { color: var(--accent); background: #6a9ed020; border-color: #6a9ed02b; }
	.row-actions .queue-remove:hover:not(:disabled) { color: #c4777f; background: #c4777f0e; border-color: #c4777f24; }
	.volume { background: color-mix(in srgb, var(--card-bg, #fff) 70%, transparent); }
	.volume input::-webkit-slider-runnable-track { background: linear-gradient(to right, #588ed0a3 0%, #588ed0a3 var(--volume), #8197b324 var(--volume), #8197b324 100%); }
	.volume input::-moz-range-progress { height: 4px; border-radius: 4px; background: #588ed0a3; }
	.empty { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 34px 5px 20px; color: #8b9aab; } .empty p { margin: 10px 0 7px; font-size: 11px; } .empty > span { font-size: 10px; opacity: .65; } .empty button { margin-top: 17px; border: 1px solid #85a9d235; border-radius: 16px; padding: 7px 17px; color: var(--accent); font-size: 11px; }
	.search-form { display: flex; align-items: center; gap: 6px; margin: 14px 14px 0; padding: 6px 8px; border-radius: 10px; border: 1px solid #819bb926; color: #8d9eb1; } .search-form input { background: transparent; width: 0; min-width: 0; flex: 1; font-size: 11px; color: var(--text-color, #334155); } .search-form button { padding: 4px; font-size: 10px; color: var(--accent); } .search-tip { margin: 8px 18px 12px; opacity: .45; font-size: 10px; line-height: 1.7; } .search-row { display: flex; gap: 8px; align-items: center; min-height: 48px; padding: 6px; border-bottom: 1px solid #8396ad0c; } .result-art { display: grid; place-items: center; width: 32px; height: 32px; flex-shrink: 0; border-radius: 5px; background: #7da0c510; color: #8eaccb; overflow: hidden; } .result-art img { width: 100%; height: 100%; object-fit: cover; } .add-song { width: 28px; height: 28px; flex-shrink: 0; border-radius: 50%; color: var(--accent); background: #6a9ed012; font-size: 14px; } .add-song:disabled { font-size: 10px; }
	.playlist-content { display: flex; flex: 1; flex-direction: column; min-height: 0; }
	.playlist-categories { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); flex-shrink: 0; gap: 4px; margin: 10px 14px 8px; padding: 4px; border-radius: 999px; background: #8096b00c; }
	.playlist-categories button { display: flex; justify-content: center; align-items: center; gap: 4px; min-width: 0; padding: 7px 2px; border-radius: 999px; color: var(--text-color, #334155); font-size: 9px; opacity: .62; white-space: nowrap; }
	.playlist-categories button span { font-size: 8px; opacity: .7; }
	.playlist-categories button.active { background: linear-gradient(115deg, #dce8f5, #e7e4f1); color: #5579a3; opacity: 1; box-shadow: 0 2px 6px #849db612; }
	.playlist-import { flex-shrink: 0; margin: 2px 14px 8px; padding: 11px 12px; border: 1px solid #829bbb24; border-radius: 14px; background: linear-gradient(135deg, #d9e6f52c, #e7e1f329); }
	.playlist-import-heading { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
	.playlist-import-heading strong { font-size: 10px; font-weight: 650; }
	.playlist-import-heading span { color: #8090a4; font-size: 9px; }
	.playlist-import-row { display: flex; align-items: center; gap: 7px; }
	.playlist-import-row input { width: 0; min-width: 0; flex: 1; padding: 8px 9px; border: 1px solid #7c9dca66; border-radius: 10px; outline: 0; background: color-mix(in srgb, var(--card-bg, #fff) 82%, #fff); color: var(--text-color, #334155); font-size: 10px; }
	.playlist-import-row input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px #588ed022; }
	.playlist-import-row button { min-width: 42px; padding: 8px 9px; border-radius: 10px; background: var(--music-action-bg); color: #fff; font-size: 10px; }
	.playlist-import > small { display: block; margin-top: 7px; color: #8795a7; font-size: 8px; line-height: 1.5; }
	.playlist-progress { color: var(--accent) !important; }
	.playlist-permission-tip { flex-shrink: 0; margin: 0 14px 7px; color: #9b6570; font-size: 9px; line-height: 1.5; }
	.playlist-filter { display: flex; flex-shrink: 0; align-items: center; gap: 7px; margin: 2px 2px 7px; padding: 7px 9px; border: 1px solid #819bb926; border-radius: 10px; color: #8b9bae; }
	.playlist-filter :global(.inline-icon) { flex-shrink: 0; font-size: 13px; }
	.playlist-filter input { width: 0; min-width: 0; flex: 1; padding: 0; border: 0; outline: 0; background: transparent; color: var(--text-color, #334155); font-size: 10px; }
	.playlist-filter > button { flex-shrink: 0; padding: 0 2px; color: #8190a1; font-size: 15px; }
	.playlist-collection-list, .playlist-track-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 12px 12px; scrollbar-width: thin; }
	.playlist-card { display: flex; width: 100%; align-items: center; gap: 8px; min-height: 54px; margin: 2px 0; padding: 7px; border: 1px solid #829bbb18; border-radius: 13px; background: #fff7; text-align: left; }
	.playlist-card:hover { background: #b9cbe52b; }
	.playlist-card-open { display: flex; flex: 1; min-width: 0; align-items: center; gap: 9px; min-height: 42px; padding: 0; border: 0; border-radius: 7px; background: transparent; color: inherit; text-align: left; }
	.playlist-card-open:hover { background: transparent; }
	.playlist-card-open > :global(.inline-icon) { flex-shrink: 0; color: #899bb1; font-size: 17px; }
	.playlist-card-actions { display: flex; flex-shrink: 0; align-items: center; gap: 4px; }
	.playlist-card-actions > .delete-playlist { display: grid; place-items: center; width: 28px; height: 30px; padding: 0; border: 1px solid #c4777f20; border-radius: 9px; background: #c4777f0b; color: #a8757e; }
	.playlist-card-actions > .delete-playlist:hover:not(:disabled) { border-color: #c4777f40; background: #c4777f17; color: #c4777f; }
	.playlist-card-actions > .delete-playlist:disabled { opacity: .45; }
	.playlist-play { display: flex; flex-shrink: 0; align-items: center; justify-content: center; gap: 3px; min-width: 48px; min-height: 32px; padding: 4px 7px; border: 1px solid #829bbb20; border-radius: 10px; background: #dce8f566; color: #5579a3; font-size: 9px; }
	.playlist-play :global(.inline-icon) { font-size: 13px; }
	.playlist-play:hover:not(:disabled) { background: #dce8f5; color: var(--accent); }
	.playlist-play:disabled { opacity: .45; }
	.playlist-cover { display: grid; place-items: center; width: 42px; height: 42px; flex-shrink: 0; overflow: hidden; border-radius: 9px; background: linear-gradient(145deg, #cbdcf1, #d9d4e9); color: #6683a6; }
	.playlist-cover img { width: 100%; height: 100%; object-fit: cover; }
	.featured-cover { background: linear-gradient(145deg, #bad3ed, #dcd3eb); }
	.playlist-heading { display: flex; flex: 1; flex-direction: column; min-width: 0; gap: 2px; }
	.playlist-heading strong { overflow: hidden; color: var(--text-color, #334155); font-size: 11px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
	.playlist-heading span { overflow: hidden; color: #8190a1; font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
	.playlist-heading small { color: #8c98a9; font-size: 8px; line-height: 1.4; }
	.playlist-detail-head { flex-shrink: 0; padding: 0 14px 9px; border-bottom: 1px solid #8396ad16; }
	.playlist-back { display: flex; align-items: center; gap: 4px; margin: 0 0 8px; padding: 3px 0; color: #8792a0; font-size: 9px; }
	.playlist-identity { display: flex; align-items: center; gap: 9px; min-width: 0; }
	.playlist-actions { display: flex; justify-content: flex-end; gap: 5px; margin-top: 8px; }
	.playlist-actions button { display: grid; place-items: center; width: 27px; height: 27px; border: 1px solid #8396ad18; border-radius: 8px; background: #fff8; color: #8794a2; }
	.playlist-actions .set-featured { display: flex; width: auto; align-items: center; padding: 0 9px; border-color: #829bbb2e; background: #dce8f5; color: #5579a3; font-size: 9px; white-space: nowrap; }
	.playlist-actions .play-playlist { display: flex; width: auto; align-items: center; gap: 4px; padding: 0 9px; border-color: #829bbb2e; background: #dce8f5; color: #5579a3; font-size: 9px; white-space: nowrap; }
	.playlist-actions .play-playlist :global(.inline-icon) { font-size: 12px; }
	.playlist-actions button:hover { color: var(--accent); background: #e0eaf5aa; }
	.playlist-actions .delete-playlist:hover { color: #c4777f; }
	.queue-playlist-actions { display: flex; justify-content: flex-end; padding: 0 8px 8px; }
	.queue-playlist-change { display: inline-flex; align-items: center; gap: 4px; padding: 4px 7px; border: 1px solid #829bbb2b; border-radius: 999px; background: #8eadd90b; color: #6683a6; font-size: 8px; }
	.queue-playlist-change:hover { border-color: #829bbb55; background: #8caee718; color: var(--accent); }
	.queue-playlist-group { margin: 7px 3px 10px; overflow: hidden; border: 1px solid #829bbb22; border-radius: 13px; background: linear-gradient(135deg, #eaf2fe66, #f4f0fc66); }
	.queue-playlist-summary { display: flex; width: 100%; align-items: center; gap: 8px; min-height: 56px; padding: 8px; background: transparent; text-align: left; }
	.queue-playlist-summary:hover { background: #8caee70b; }
	.queue-playlist-summary > :global(.inline-icon) { flex-shrink: 0; color: #8297b0; font-size: 15px; }
	.queue-playlist-summary .queue-playlist-cover { width: 40px; height: 40px; }
	.queue-playlist-summary .queue-copy { gap: 3px; }
	.queue-playlist-summary .queue-title strong { font-size: 11px; }
	.queue-playlist-summary .queue-copy > span, .queue-playlist-summary .queue-copy > small { color: #8190a1; font-size: 8px; line-height: 1.4; }
	.queue-playlist-list { padding: 2px 5px 5px; border-top: 1px solid #8396ad16; }
	.queue-playlist-empty { margin: 0; padding: 14px 8px; color: #8795a7; text-align: center; font-size: 9px; }
	.shared-badge { display: inline-flex; align-items: center; gap: 4px; margin: 7px 0 0 51px; color: #7189ad; font-size: 9px; }
	.playlist-track-row { display: flex; align-items: center; gap: 8px; min-height: 46px; padding: 5px 4px; border-bottom: 1px solid #8396ad0c; }
	.playlist-track-row .result-art { width: 32px; height: 32px; }
	.playlist-unmatched { color: #8c9ab1; background: #8ea3c018; }
	.featured-card { margin: 5px 14px; width: auto; }
	.playlist-empty { padding-top: 28px; }
	.playlist-content .playlist-track-list { padding-top: 2px; }
	.playlist-content .playlist-collection-list, .playlist-content .playlist-track-list { scrollbar-color: #b6c9e2 transparent; }
	@supports selector(::-webkit-scrollbar) {
		:is(.playlist-content .playlist-collection-list, .playlist-content .playlist-track-list)::-webkit-scrollbar-thumb { background: linear-gradient(180deg, #b8d4f1, #bac7e0); background-clip: padding-box; }
		:is(.playlist-content .playlist-collection-list, .playlist-content .playlist-track-list)::-webkit-scrollbar-thumb:hover { background: linear-gradient(180deg, #9fc4eb, #aebbd9); background-clip: padding-box; }
	}
	.lyrics { flex: 1; min-height: 0; overflow-y: auto; position: relative; text-align: center; padding: 22px 18px; scrollbar-width: thin; overscroll-behavior: contain; } .lyrics > p { line-height: 2.7; color: #8c98a7; font-size: 11px; transition: color .2s; } .lyrics > p.highlight { color: var(--accent); font-weight: 600; }
	.history-row { min-height: 42px; gap: 7px; padding: 5px 4px; }
	.history-row .result-art { width: 28px; height: 28px; border-radius: 5px; }
	.history-copy { display: flex; flex: 1; flex-direction: column; min-width: 0; gap: 3px; }
	.history-heading, .history-detail { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
	.history-heading strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 600; line-height: 1.3; }
	.history-count { flex-shrink: 0; color: #8497b0; font-size: 9px; line-height: 1.3; font-variant-numeric: tabular-nums; }
	.history-detail > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #8b98a8; font-size: 9px; line-height: 1.3; }
	.history-detail > small { flex-shrink: 0; color: #9ca7b5; font-size: 8px; line-height: 1.3; font-variant-numeric: tabular-nums; }
	.history-add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; width: 26px; height: 30px; border-radius: 7px; }
	.history-add > span { font-size: 14px; line-height: 13px; }
	.history-add > small { font-size: 8px; line-height: 10px; }
	.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list {
		scrollbar-color: #c7bee7 transparent;
	}
	@supports selector(::-webkit-scrollbar) {
		.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list {
			/* Native thin scrollbars override the custom thumb and retain arrow buttons. */
			scrollbar-width: auto;
			scrollbar-color: auto;
		}
		:is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list)::-webkit-scrollbar {
			width: 8px;
			height: 8px;
		}
		:is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list)::-webkit-scrollbar-button {
			display: none;
			width: 0;
			height: 0;
		}
		:is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list)::-webkit-scrollbar-track {
			margin-block: 8px;
			border-radius: 999px;
			background: #acbdd710;
		}
		:is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list)::-webkit-scrollbar-thumb {
			min-height: 36px;
			border: 2px solid transparent;
			border-radius: 999px;
			background: linear-gradient(180deg, #b8d4f1, #cbbce7 55%, #eac4d8);
			background-clip: padding-box;
		}
		:is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list)::-webkit-scrollbar-thumb:hover {
			background: linear-gradient(180deg, #9fc4eb, #baa6df 55%, #e3acc9);
			background-clip: padding-box;
		}
		:is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list)::-webkit-scrollbar-corner {
			background: transparent;
		}
	}
	/* Keep all jukebox views on the same dark surface as the tea room. */
	:global(.dark) .jukebox { --accent: #a6c9fa; --music-action-bg: #365f94; --music-muted: #b2bfd2; --music-subtle: #9eacc1; color-scheme: dark; border-color: #aac0df26; box-shadow: 0 8px 32px #080d241a; }
	:global(.dark) .now-playing { background: linear-gradient(135deg, #6f9ed51c, #ac8fb81a); }
	.now-playing.idle { flex: none; padding: 0; background: none; }
	.idle-state { padding: 14px; border-radius: 16px; background: linear-gradient(135deg, #7dacf017, #eebed518); }
	:global(.dark) .idle-state { background: linear-gradient(135deg, #6f9ed51c, #ac8fb81a); }
	.idle .listen-controls { flex-wrap: wrap; margin-top: 12px; padding-inline: 4px; }
	:global(.dark) .tabs, :global(.dark) .playlist-categories { background: #c3d6f00b; }
	:global(.dark) .tabs button, :global(.dark) .playlist-categories button { color: var(--music-muted); opacity: 1; }
	:global(.dark) .tabs::before { background: #c3d6f014; box-shadow: 0 2px 6px #080d2426; }
	:global(.dark) .tabs button.active { color: var(--accent); }
	:global(.dark) .playlist-categories button.active { background: linear-gradient(115deg, #38587d, #514b6a); color: #e5edf8; }
	:global(.dark) :is(.track-copy p, .requester, .queue-copy > span, .queue-copy small, .search-tip, .empty > span) { color: var(--music-muted); opacity: 1; }
	:global(.dark) :is(.time-labels, .idle-state, .empty, .lyrics > p, .playlist-import-heading span, .playlist-import > small, .playlist-heading span, .playlist-back, .queue-playlist-empty, .shared-badge, .history-count, .history-detail > span) { color: var(--music-muted); }
	:global(.dark) :is(.time-labels, .playlist-heading small, .history-detail > small) { color: var(--music-subtle); opacity: 1; }
	:global(.dark) .lyrics > p.highlight { color: var(--accent); }
	:global(.dark) .queue-row.played { color: var(--music-muted); opacity: 1; }
	:global(.dark) .queue-row.current { background: linear-gradient(110deg, #8ab8f320, #8ab8f309); border-color: #8ab8f32b; }
	:global(.dark) :is(.queue-chip, .queue-copy .default-badge, .playlist-unmatched) { border-color: #aac0df29; color: var(--music-muted); background: #c3d6f009; }
	:global(.dark) .queue-toolbar { color: #cfdaed; background: linear-gradient(135deg, #2c405a88, #39334d66); border-color: #b9cde32e; box-shadow: 0 3px 10px #080d241a, inset 0 1px 0 #ffffff09; }
	:global(.dark) .queue-confirm { color: var(--music-muted); border-color: #aac0df33; box-shadow: 0 4px 18px #080d2440; }
	:global(.dark) .feedback p { border-color: #aac0df29; box-shadow: 0 3px 14px #080d2426; }
	:global(.dark) .feedback .error { color: #efa2ae; }
	:global(.dark) :is(.search-form, .volume) { border-color: #aac0df33; color: var(--music-muted); }
	:global(.dark) input::placeholder { color: var(--music-subtle); opacity: 1; }
	:global(.dark) .volume input::-webkit-slider-thumb { border-color: var(--card-bg); }
	:global(.dark) .volume input::-moz-range-thumb { border-color: var(--card-bg); }
	:global(.dark) :is(.row-actions button, .panel-close) { color: var(--music-muted); border-color: #aac0df29; background: #c3d6f009; }
	:global(.dark) :is(.row-actions .queue-play, .add-song) { color: var(--accent); border-color: #8ab8f32e; background: #8ab8f31a; }
	:global(.dark) .add-song[aria-busy="true"] { color: transparent; }
	:global(.dark) :is(.row-actions button:hover:not(:disabled), .playlist-actions button:hover, .playlist-play:hover:not(:disabled)) { color: var(--accent); border-color: #8ab8f345; background: #8ab8f329; }
	:global(.dark) .row-actions .queue-remove:hover:not(:disabled), :global(.dark) .playlist-actions .delete-playlist:hover { color: #efa2ae; background: #efa2ae16; }
	:global(.dark) .playlist-import { border-color: #9bb4d12e; background: linear-gradient(135deg, #263d5766, #39344f66); }
	:global(.dark) .playlist-import-row input { border-color: #6c8eb780; background: var(--card-bg); color: var(--text-color); }
	:global(.dark) .playlist-card { border-color: #afc5e026; background: #dbe8ff08; }
	:global(.dark) .playlist-card:hover { background: #8caee715; }
	:global(.dark) .playlist-filter { border-color: #aac0df33; color: var(--music-muted); }
	:global(.dark) .playlist-permission-tip { color: #efa2ae; }
	:global(.dark) .playlist-card-actions > .delete-playlist { border-color: #efa2ae29; background: #efa2ae0b; color: #d6a0aa; }
	:global(.dark) .playlist-card-actions > .delete-playlist:hover:not(:disabled) { border-color: #efa2ae55; background: #efa2ae16; color: #efa2ae; }
	:global(.dark) .playlist-play { border-color: #9bb4d133; background: #38587d66; color: #c9dcf5; }
	:global(.dark) .playlist-cover { background: linear-gradient(145deg, #304863, #45415a); color: var(--accent); }
	:global(.dark) .featured-cover { background: linear-gradient(145deg, #38587d, #514b6a); }
	:global(.dark) :is(.playlist-detail-head, .playlist-track-row, .search-row, .queue-playlist-list) { border-color: #aac0df1f; }
	:global(.dark) .playlist-actions button { border-color: #a8c3e029; background: #dbe8ff0b; color: var(--music-muted); }
	:global(.dark) .playlist-actions :is(.set-featured, .play-playlist) { border-color: #9bb4d145; background: #38587d; color: #e5edf8; }
	:global(.dark) .queue-playlist-group { border-color: #9bb4d12e; background: linear-gradient(135deg, #263d5744, #39344f44); }
	:global(.dark) .queue-playlist-change { border-color: #aac0df33; background: #c3d6f009; color: var(--music-muted); }
	:global(.dark) .queue-playlist-change:hover { background: #8ab8f329; color: var(--accent); }
	:global(.dark) .queue-playlist-summary:hover { background: #8caee711; }
	:global(.dark) .queue-playlist-summary :is(.queue-copy > span, .queue-copy > small) { color: var(--music-muted); }
	:global(.dark) :is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list) { scrollbar-color: #7688aa transparent; }
	@supports selector(::-webkit-scrollbar) {
		:global(.dark) :is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list) { scrollbar-color: auto; }
		:global(.dark) :is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list)::-webkit-scrollbar-thumb { background: linear-gradient(180deg, #6689af, #8b769f); background-clip: padding-box; }
		:global(.dark) :is(.lyrics, .queue-scroll, .search-scroll, .history-scroll, .playlist-collection-list, .playlist-track-list)::-webkit-scrollbar-thumb:hover { background: linear-gradient(180deg, #84a7cf, #a48bb9); background-clip: padding-box; }
	}
	.panel-close { display: none; }
	@media (max-width: 1180px) {
		.panel-close { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: #819bb90c; color: #8399b1; }
		.jukebox { display: none; position: fixed; z-index: 44; right: 16px; top: 88px; bottom: 154px; width: min(340px, calc(100vw - 32px)); height: auto; box-shadow: 0 12px 70px #32456335; }
		.jukebox.expanded { display: flex; }
	}
	@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }
</style>
