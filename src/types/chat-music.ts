export interface TeaTrack {
	id: string;
	source: "local" | "qq";
	mid?: string;
	title: string;
	artist: string;
	album?: string;
	cover?: string;
	url?: string;
	lyrics?: string;
	duration: number;
}

export interface TeaQueueEntry extends TeaTrack {
	entryId: string;
	requester: { id: string; nick: string } | null;
	isDefault: boolean;
	defaultSource?: "resident" | "featured" | "playlist";
	playlistId?: string;
	status: "playing" | "waiting" | "played";
}

export interface TeaPlayedTrack extends TeaTrack {
	historyId: string;
	playedAt: number;
	requestCount: number;
	requestCountIncomplete?: boolean;
}

export type TeaMusicOrder = "sequence" | "shuffle";
export type TeaMusicRepeat = "all" | "one";
export type TeaMusicPlaybackSource = "resident" | "featured";

export interface TeaFeaturedPlaylist {
	sourcePlaylistId: string;
	name: string;
	creator: string;
	platform: "qqmusic" | "netease" | "kugou" | "kuwo" | "qishui" | "migu";
	trackCount: number;
	skippedTrackCount: number;
	updatedAt: number;
	tracks: TeaTrack[];
}

export interface TeaPlaybackPlaylist {
	sourcePlaylistId: string;
	source: "resident" | "featured" | "personal" | "shared";
	name: string;
	creator: string;
	platform?: string;
	cover: string;
	trackCount: number;
	tracks: TeaTrack[];
	currentTrackId: string;
	nextTrackId: string;
	nextIndex: number;
	selectedBy: { id: string; nick: string } | null;
}

export interface TeaMusicSettings {
	playbackEnabled: boolean;
	pauseAfterCurrent: boolean;
	allowGuestRequests: boolean;
	skipPermission: "everyone" | "admin";
	loopDefaults: boolean;
	playbackSource: TeaMusicPlaybackSource;
	maxPendingPerUser: number;
	cooldownSeconds: number;
}

export interface TeaMusicRoom {
	version: number;
	maximum: number;
	serverTime: number;
	startedAt: number;
	playbackId: string;
	current: TeaQueueEntry | null;
	entries: TeaQueueEntry[];
	history: TeaPlayedTrack[];
	defaultCount: number;
	featuredPlaylist: TeaFeaturedPlaylist | null;
	playbackPlaylist: TeaPlaybackPlaylist | null;
	order: TeaMusicOrder;
	repeat: TeaMusicRepeat;
	settings: TeaMusicSettings;
	viewer?: {
		id: string;
		nick: string;
		isAdmin: boolean;
		canRequest: boolean;
		canSkip: boolean;
		canPlayPlaylist: boolean;
		requestAllowed: boolean;
		requestBlockReason: string;
	} | null;
}
