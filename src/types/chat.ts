export interface ChatUser {
	id: string;
	nick: string;
	kind: "guest" | "member" | "admin";
	/** Permissions for this browser session; supplied only for the signed-in user. */
	sessionKind?: "guest" | "member" | "admin";
	avatar?: string;
	website?: string;
	websiteLocked?: boolean;
	nicknameLocked?: boolean;
	primaryLabel?: string;
	extraLabels?: string[];
	source?: { protocol: "matrix"; server: string; siteName: string; userId: string; siteUrl?: string };
	matrixUserId?: string;
	matrixRoomRole?: "owner" | "admin";
	presence?: "online" | "unavailable" | "offline" | "unknown";
	isBridge?: boolean;
}

export interface ChatProgress {
	messageCount: number;
	level: number;
	levelXp: number;
	nextLevelXp: number | null;
}

export interface ChatMatrixPresence {
	enabled: boolean;
	state: "connected" | "connecting" | "offline" | "disabled";
	members: ChatUser[];
	matrixOnline: number;
	bridgeOnline: number;
	online: number;
	users: ChatUser[];
	seats: ChatSeat[];
}

export interface ChatProfile extends ChatUser {
	bindingStatus?: ChatBindingStatus;
	requestedWebsite?: string;
	bio: string;
	online: boolean;
	messageCount: number;
	lastMessageAt: number | null;
	hasCustomAvatar: boolean;
}

export interface ChatSeat extends ChatUser {
	online: boolean;
}

export interface ChatMember extends ChatUser {
	online: boolean;
	lastMessageAt: number | null;
}

export interface ChatManagedMember extends ChatMember {
	email: string;
	originalNick: string;
	bio: string;
	walineLinked: boolean;
	bindingStatus: ChatBindingStatus;
	bindingApproved: boolean;
	requestedWebsite: string;
	bindingReviewedAt: number;
	revision: number;
	changes?: ChatMemberChange[];
	fixedNickname: string;
	primaryLabelOverride: string;
	automaticLabel: string;
}

export type ChatBindingStatus = "unbound" | "pending" | "approved" | "rejected";
export interface ChatMemberChange {
	id: number;
	action: string;
	createdAt: number;
	before: Record<string, string | boolean | string[]>;
	after: Record<string, string | boolean | string[]>;
}

export interface ChatMemberPage {
	members: ChatMember[];
	total: number;
	allCount: number;
	onlineCount: number;
	hasMore: boolean;
	nextOffset: number | null;
}

export interface ChatUserDeletion {
	id: string;
	removedIds: number[];
	deletedMessageCount: number;
}

export interface ChatPoll {
	question: string;
	answers: { id: string; text: string }[];
	max: number;
	disclosed: boolean;
	closed?: boolean;
	counts?: Record<string, number>;
	myAnswers?: string[];
}

export interface ChatShareCard {
	kind: "article" | "friend";
	title: string;
	description: string;
	url: string;
	image: string;
	friendCircle?: { name: string; date?: string };
}

export interface ChatShareOption extends ChatShareCard {
	preview: string;
	category?: string;
	date?: string;
	tags?: string[];
	recommendation?: string;
	friendDetails?: {
		ownSite: boolean;
		avatarColor?: string;
		rss?: { datetime: string; date: string; label: string };
		latency: { state: string; value: string; label: string };
	};
}

export interface ChatMessage {
	id: number;
	clientId?: string;
	xiaoaiSummary?: boolean;
	xiaoaiReport?: ChatXiaoaiReport;
	author: ChatUser;
	text: string;
	replyTo: number | null;
	threadRootId?: number | null;
	inThread?: boolean;
	threadReplyCount?: number;
	threadCount?: number;
	threadParticipants?: ChatUser[];
	matrixURL?: string;
	matrixHTML?: string;
	matrixInline?: { source: string; url: string }[];
	share?: ChatShareCard;
	poll?: ChatPoll;
	createdAt: number;
	deleted: boolean;
	editedAt?: number;
	removed?: boolean;
	retractedAt?: number | null;
	deletedOrigin?: "local" | "matrix";
	reactions?: ChatReaction[];
	image?: { id: string; url: string; width: number; height: number; sticker?: boolean; label?: string } | null;
	voice?: ChatVoice | null;
	file?: { name: string; size: number | null; url: string; videoType?: string; videoWidth?: number; videoHeight?: number; videoPoster?: string };
	readReceipts?: ChatReadReceipts;
	poke?: { id: string; nick: string } | null;
	mentions?: string[];
	mentionLabels?: string[];
	matrixMentionUserIds?: string[];
	matrixMentionNames?: Record<string, string>;
	mentionAll?: boolean;
	replyToAuthorId?: string | null;
}

export interface ChatVoice { id: string; url: string; durationMs: number; waveform: number[]; }
export interface ChatReader { id: string; nick: string; avatar: string; siteName?: string; }
export interface ChatReadReceipts { count: number; readers: ChatReader[]; }
export interface ChatBlockedUser extends ChatUser { blockedAt: number; }

export interface ChatReaction {
	emoji: string;
	count: number;
	actorIds: string[];
}

export interface ChatReadingPosition {
	lastReadId: number;
	receiptId?: number;
	unreadCount: number;
	firstUnreadId: number | null;
	mentionCount: number;
	mentionAuthorCount?: number;
	firstMentionId: number | null;
}

export interface ChatHistory {
	threadRootId?: number;
	matrixPins?: ChatMessage[];
	messages: ChatMessage[];
	hasMore: boolean;
	hasNewer?: boolean;
	online?: number;
	seats?: ChatSeat[];
	pinnedMessage?: ChatMessage | null;
}

export interface ChatConfig {
	enabled: boolean;
	musicEnabled?: boolean;
	title: string;
	description: string;
	apiBase: string;
	matrixMentionOwners?: { userId: string; label: string }[];
	rules: string[];
}

export interface ChatPreferences {
	mentionEmail: boolean;
	messageSound: boolean;
	pokeSound: boolean;
	browserNotifications: boolean;
	quietEnabled: boolean;
	quietStart: string;
	quietEnd: string;
	fontSize: number;
	density: "comfortable" | "compact";
	autoLoadImages: boolean;
}

export type ChatXiaoaiSummarySource = Pick<ChatMessage, "id" | "author" | "createdAt" | "image">;

export interface ChatXiaoaiLookup {
	days: number;
	count: number;
	people: number;
	groups: Array<{ author: ChatUser; details: Array<{ text: string; source: ChatXiaoaiSummarySource }> }>;
	recent: Array<ChatXiaoaiSummarySource & { action: string }>;
}

export type ChatXiaoaiReport = ChatXiaoaiSummary | { lookup: ChatXiaoaiLookup };

export interface ChatXiaoaiSummary {
	title?: string;
	days?: number;
	overview: string;
	count: number;
	startedAt: number | null;
	endedAt: number | null;
	topics: Array<{ title: string; text: string; sources: ChatXiaoaiSummarySource[]; participants?: ChatUser[] }>;
	range: ChatXiaoaiSummarySource[];
}

export interface ChatRoomSettings {
	xiaoai?: { person: ChatUser; access: "all" | "admin" | "off" } | null;
	xiaoaiChatScope: "all" | "admin" | "off";
	xiaoaiSummaryScope: "all" | "admin";
	xiaoaiModel: "default" | "siliconflow" | "deepseek-flash" | "deepseek-v4-pro";
	xiaoaiOpenAIModel: string;
	xiaoaiOpenAIBaseURL: string;
	xiaoaiReasoningEffort: "low" | "medium" | "high";
	xiaoaiFallbackModel: "deepseek-flash" | "deepseek-v4-pro";
	xiaoaiCallsPerMinute: number;
	announcementEnabled: boolean;
	announcement: string;
	guestCanSpeak: boolean;
	sendIntervalSeconds: number;
	imageUploads: boolean;
	voiceMessages: boolean;
	maxImageKB: number;
	allMuted: boolean;
	unusedImageDays: number;
	backupEnabled: boolean;
	backupIntervalHours: number;
	backupKeep: number;
	pinnedMessageId: number;
}

export interface ChatBan extends ChatUser { bannedUntil: number; reason: string; }
export interface ChatMaintenance {
	members: number; messages: number; images: number; imageBytes: number; unusedImages: number; unusedBytes: number;
	backups: { id: string; createdAt: number; bytes: number }[];
	busy: boolean; lastCleanup: number; lastError: string;
}
export interface ChatDiagnosticCheck { id: string; status: "ok" | "warning" | "error"; detail?: Record<string, unknown> | string; }
export interface ChatDiagnostics { checkedAt: string; durationMs: number; status: "ok" | "warning" | "error"; checks: ChatDiagnosticCheck[]; }
