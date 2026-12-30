<script lang="ts">
	import { siteConfig } from "@/config";
	import pinIcon from "@/assets/chat/pinned-sakura-v1.webp?url";
	import { onMount, tick } from "svelte";
	import { SvelteMap } from "svelte/reactivity";
	import { io, type Socket } from "socket.io-client";
	import type { ChatConfig, ChatHistory, ChatMember, ChatMemberPage, ChatMessage, ChatReadReceipts, ChatSeat, ChatUser, ChatUserDeletion, ChatPreferences, ChatReadingPosition, ChatMatrixPresence as MatrixPresenceSnapshot, ChatRoomSettings as RoomSettings } from "@/types/chat";
	import { chatMessageKey, loadChatDraft, pendingChatMessage, saveChatDraft, type ChatDelivery, type ChatDraft, type ChatDraftPart, type ChatTimelineMessage } from "@/utils/chat-drafts";
	import { ChatRowOffsets } from "@/utils/chat-row-offsets";
	import ChatSearch from "./ChatSearch.svelte";
	import ChatXiaoaiSummaryView from "./ChatXiaoaiSummary.svelte";
	import type { ChatXiaoaiReport } from "@/types/chat";
	import { chatReactions, chatReaction } from "@/utils/chat-reactions";
	import ChatAvatar from "./ChatAvatar.svelte";
	import ChatConfirmDialog from "./ChatConfirmDialog.svelte";
	import ChatImage from "./ChatImage.svelte";
	import ChatComposerIcon from "./ChatComposerIcon.svelte";
	import ChatLogoutIcon from "./ChatLogoutIcon.svelte";
	import ChatRefreshIcon from "./ChatRefreshIcon.svelte";
	import ChatAnnouncementCard from "./ChatAnnouncementCard.svelte";
	import ChatSelfCard from "./ChatSelfCard.svelte";
	import ChatLoadingSkeleton from "./ChatLoadingSkeleton.svelte";
	import { fade } from "svelte/transition";
	import { chatStartupFadeDuration, chatStartupReady, finishChatStartup } from "@/utils/chat-startup";
	import ChatAnnouncementDialog from "./ChatAnnouncementDialog.svelte";
	import ChatMemberDirectory from "./ChatMemberDirectory.svelte";
	import ChatProfileDialog from "./ChatProfileDialog.svelte";
	import ChatRoomSettings from "./ChatRoomSettings.svelte";
	import { defaultChatPreferences, defaultRoomSettings, isChatQuiet, playChatSound, unlockChatSound } from "@/utils/chat-preferences";
	import ChatBadges from "./ChatBadges.svelte";
	import ChatName from "./ChatName.svelte";
	import { chatPrimaryLabel } from "@/utils/chat-profile";
	import type { ChatProfile, ChatProgress } from "@/types/chat";
	import ChatEmojiPicker from "./ChatEmojiPicker.svelte";
	import ChatText from "./ChatText.svelte";
	import ChatVoice from "./ChatVoice.svelte";
	import ChatVoiceRecorder from "./ChatVoiceRecorder.svelte";
	import ChatFederationNotice from "./ChatFederationNotice.svelte";
	import ChatMatrixPresence from "./ChatMatrixPresence.svelte";
	import { chatDeletionLabel } from "@/utils/chat-deletion";
	import ChatRosterMember from "./ChatRosterMember.svelte";
	import { localEmojiGroups, loadChatEmojiGroups, type ChatEmojiGroup } from "@/utils/chat-emojis";
	import { prepareChatImage, clipboardImageParts, type ComposerPart } from "@/utils/chat-images";
	import { activeMention, matchesMentionQuery, qualifiedMentionName, resolveMentionIds } from "@/utils/chat-mentions";
	import ChatFile from "./ChatFile.svelte";
	import ChatMatrixRichText from "./ChatMatrixRichText.svelte";
	import ChatPollCard from "./ChatPollCard.svelte";
	import ChatShareCard from "./ChatShareCard.svelte";
	import ChatSharePicker from "./ChatSharePicker.svelte";
	import type { ChatShareOption } from "@/types/chat";
	import ChatMatrixDialogs from "./ChatMatrixDialogs.svelte";
	import { MAX_CHAT_FILE, chatFileSize } from "@/utils/chat-files";
	import ChatReadReceiptsView from "./ChatReadReceipts.svelte";
	import { isDirectChatSticker } from "@/utils/chat-stickers";
	import { registerChatWebMcp } from "@/utils/chat-webmcp";
	import Icon from "@/components/common/Icon.svelte";
	import { CHAT_MUSIC_STATE, CHAT_MUSIC_TOGGLE } from "@/utils/chat-music-controls";

let { config, walineURL, emojiSources = [], shareCatalog = [], musicEnabled = false, synchronizedStartup = false }: { config: ChatConfig; walineURL: string; emojiSources?: string[]; shareCatalog?: ChatShareOption[]; musicEnabled?: boolean; synchronizedStartup?: boolean } = $props();
	let musicExpanded = $state(false);
	function toggleMusic() { window.dispatchEvent(new Event(CHAT_MUSIC_TOGGLE)); }
	onMount(() => {
		const musicState = (event: Event) => { musicExpanded = Boolean((event as CustomEvent<{ expanded: boolean }>).detail?.expanded); };
		window.addEventListener(CHAT_MUSIC_STATE, musicState);
		return () => window.removeEventListener(CHAT_MUSIC_STATE, musicState);
	});
	type QueuedPart = ChatDraftPart & { preview?: string };
	type Delivery = ChatDelivery & { preview?: string };
	const SEND_RETRY_DELAY = 10000;
	const SEND_ATTEMPTS = 4;
	let queued = $state<QueuedPart[]>([]);
	let outbox = $state<Delivery[]>([]);
	let drainingOutbox = $state(false);
	let activeDelivery: { id: string; controller: AbortController } | undefined;
	const deletingDeliveries = new Set<string>();
	const sendConfirmations = new Map<string, { authorId: string; resolve: (message: ChatMessage) => void }>();
	const mainDeliveries = $derived(outbox.filter(part => part.threadRootId === null));
	const threadDeliveries = $derived(outbox.filter(part => part.threadRootId === threadId));
	let emojiGroups = $state<ChatEmojiGroup[]>(localEmojiGroups);
	const emojiMap = $derived(new Map(emojiGroups.flatMap((group) => group.items.map((item) => [item.token, item] as const))));
	const preparing = $derived(queued.some((part) => part.kind === "image" && part.state !== "ready"));
	let imageInput = $state<HTMLInputElement>();
	let fileInput = $state<HTMLInputElement>();
	let imageDialog: HTMLDialogElement;
	let previewMessage = $state<ChatMessage | null>(null);
	let imageZoom = $state(1);

	function zoomPreview(viewport: HTMLDivElement) {
		async function onWheel(event: WheelEvent) {
			const image = viewport.querySelector("img");
			if (!image || !event.deltaY || event.ctrlKey) return;
			event.preventDefault();
			const direction = Math.sign(event.deltaY);
			const nextZoom = Math.max(1, Math.min(4, imageZoom * 1.2 ** -direction));
			if (nextZoom === imageZoom) return;

			const before = image.getBoundingClientRect();
			if (!before.width || !before.height) return;
			const x = Math.max(0, Math.min(1, (event.clientX - before.left) / before.width));
			const y = Math.max(0, Math.min(1, (event.clientY - before.top) / before.height));
			imageZoom = nextZoom;
			await tick();
			const after = image.getBoundingClientRect();
			viewport.scrollLeft += after.left - before.left + x * (after.width - before.width);
			viewport.scrollTop += after.top - before.top + y * (after.height - before.height);
		}

		viewport.addEventListener("wheel", onWheel, { passive: false });
		return { destroy: () => viewport.removeEventListener("wheel", onWheel) };
	}
	const previewURLs = new Set<string>();
	type Reply<T> = T & { ok: boolean; error?: string; status?: number; retryAfterMs?: number };
	type WalineProfile = { token: string; display_name: string; remember?: boolean };
	let user = $state<ChatUser | null>(null);
	const pollSelections = new SvelteMap<number, string[]>();
	let selfProgress = $state<ChatProgress | null>(null);
	let selfBio = $state<string>();
	const selfId = $derived(user?.id);
	let messages = $state<ChatMessage[]>([]);
	const submittedTimes = new SvelteMap<number, number>();
	const timelineTime = (message: ChatMessage) => submittedTimes.get(message.id) ?? message.createdAt;
	const timelineMessages = $derived.by((): ChatTimelineMessage[] => {
		const author = user;
		if (!author || !mainDeliveries.length) return messages;
		const confirmed = new Set(messages.filter(message => message.author.id === author.id).map(message => message.clientId));
		const lastMessage = messages.at(-1);
		let lastTime = lastMessage ? timelineTime(lastMessage) : 0;
		const pending = mainDeliveries.filter(part => !confirmed.has(part.id)).map(part => {
			const message = pendingChatMessage(part, author);
			lastTime = Math.max(lastTime, message.createdAt);
			return { ...message, createdAt: lastTime };
		});
		return [...messages, ...pending];
	});
	const pendingThreadMessages = $derived.by(() => {
		const author = user;
		return author ? threadDeliveries.map(part => pendingChatMessage(part, author)) : [];
	});
	const rowHeights = new Map<string, number>();
	let rowHeightRevision = $state(0);
	let listOffset = $state(0);
	let viewportHeight = $state(700);
	let listStart: HTMLDivElement;
	let rowObserver: ResizeObserver | undefined;
	const rowLayout = $derived(new ChatRowOffsets(timelineMessages.map(message => {
		const key = chatMessageKey(message);
		return { key, height: rowHeights.get(key) ?? (message.share?.kind === "article" ? 240 : message.share ? 130 : message.image ? 220 : 80) };
	})));
	const rowOffsets = $derived.by(() => {
		void rowHeightRevision;
		return { layout: rowLayout };
	});
	const OVERSCAN = 650;
	const ROW_BATCH = 6;
	const renderedStart = $derived(Math.floor(rowOffsets.layout.indexAt(Math.max(0, listOffset - OVERSCAN)) / ROW_BATCH) * ROW_BATCH);
	const renderedEnd = $derived(Math.min(timelineMessages.length, Math.ceil((rowOffsets.layout.indexAt(listOffset + viewportHeight + OVERSCAN) + 1) / ROW_BATCH) * ROW_BATCH));
	const renderedRange = $derived({ start: renderedStart, end: renderedEnd });
	const renderedMessages = $derived(timelineMessages.slice(renderedRange.start, renderedRange.end));
	let pinnedMessage = $state<ChatMessage | null>(null);
	let matrixPins = $state<ChatMessage[]>([]);
	let pinsOpen = $state(false);
	const visiblePins = $derived([
		...(pinnedMessage ? [pinnedMessage] : []),
		...matrixPins.filter(pin => pin.id !== pinnedMessage?.id),
	].filter(pin => !pin.deleted && !pin.removed && !blockedIds.includes(pin.author.id)));
	let typingPeople = $state<{ id: string; nick: string }[]>([]);
	const visibleTypists = $derived(typingPeople.filter(person => person.id !== user?.id && !blockedIds.includes(person.id)));
	let typingAt = 0;
	let typingActive = false;
	let typingTimeout: ReturnType<typeof setTimeout>;
	let threadId = $state<number | null>(null);
	let threadTargetId = $state<number | null>(null);
	let threadComposerSize = $state<{ surface: number; editor: number } | null>(null);
	const composerDrafts = new Map<number | null, {
		draft: string; queued: typeof queued; replyTo: ChatMessage | null; mentions: ChatUser[];
	}>();
	let latestThreadMessage = $state<ChatMessage | null>(null);
	let pollDialog = $state(false);
	function switchThread(next: number | null) {
		if (next === threadId) return true;
		if (preparing || editing) {
			status = editing ? "请先保存或取消当前编辑" : "请等附件处理完成";
			return false;
		}
		if (next !== null && threadId === null) {
			const surface = composerDock?.querySelector(".composer")?.getBoundingClientRect().height;
			const input = editor?.getBoundingClientRect().height;
			if (surface && input) threadComposerSize = { surface, editor: input };
		} else if (next === null) threadComposerSize = null;
		clearTimeout(draftTimer);
		if (draftReady && threadId === null) void persistDraft();
		composerDrafts.set(threadId, { draft, queued, replyTo, mentions: [...mentionTargets.values()] });
		announceTyping(false);
		showEmojis = false; closeComposerTools(); mentionQuery = null; status = "";
		mentionTargets.clear();
		const saved = composerDrafts.get(next);
		if (saved) for (const person of saved.mentions) mentionTargets.set(person.id, person);
		draft = saved?.draft ?? ""; queued = saved?.queued ?? []; replyTo = saved?.replyTo ?? null;
		threadId = next;
		requestComposerLayout?.();
		return true;
	}
	function openThread(message: ChatMessage) {
		if (switchThread(message.threadRootId ?? message.id)) { threadTargetId = message.threadRootId ? message.id : null; closeMessageMenu(); }
	}
	async function sendSpecial(payload: object) {
		const message = await submitMessage({ ...payload, threadRootId: threadId });
		if (!receivedLiveIds.has(message.id)) receive(message);
	}
	const shareAttempts = new Map<string, string>();
	let sendingShare = false;
	async function sendShare(option: ChatShareOption) {
		if (!canOpenComposerTools || !user) throw new Error("请在茶室恢复连接后重试");
		if (sendingShare) throw new Error("上一条分享正在发送，请稍候");
		const key = JSON.stringify([user.id, threadId, option.kind, option.url]);
		const clientId = shareAttempts.get(key) ?? crypto.randomUUID();
		shareAttempts.set(key, clientId);
		const { kind, title, description, url, image } = option;
		sendingShare = true;
		try {
			await sendSpecial({ clientId, share: { kind, title, description, url, image } });
			shareAttempts.delete(key);
		} finally { sendingShare = false; }
	}
	async function submitPoll(id: number, answers?: string[]) {
		const result = await ask<{ message: ChatMessage; answers: string[] | null }>("chat:poll", { id, ...(answers ? { answers } : { close: true }) });
		if (result.answers) pollSelections.set(id, result.answers);
		const current = messages.find(message => message.id === id);
		if (!current || JSON.stringify(current.poll?.counts) !== JSON.stringify(result.message.poll?.counts) || current.poll?.closed !== result.message.poll?.closed) receiveUpdate(result.message);
	}
	async function removeMatrixPin(id: number) {
		if (!canManage || actionBusy) return;
		actionBusy = true;
		try { await ask("chat:matrix-unpin", { id }); closeMessageMenu(); status = "已请求取消 Matrix 置顶"; }
		catch (error) { status = error instanceof Error ? error.message : "取消置顶失败"; }
		finally { actionBusy = false; }
	}
	function removePin(id: number) {
		return pinnedMessage?.id === id ? unpin() : removeMatrixPin(id);
	}
	async function copyMessageLink(message: ChatMessage) {
		const url = new URL(location.href);
		url.hash = `tea-message-${message.id}`;
		try { await navigator.clipboard.writeText(url.href); showCopyNotice("消息链接已复制"); closeMessageMenu(); }
		catch { status = "无法复制消息链接"; }
	}
	async function copyMessageText(message: ChatMessage) {
		try { await navigator.clipboard.writeText(message.text); showCopyNotice("消息纯文本已复制"); closeMessageMenu(); }
		catch { status = "无法复制消息纯文本"; }
	}
	async function openMatrixSource(message: ChatMessage) {
		if (!user) { closeMessageMenu(); openIdentity(); return; }
		const requestId = ++matrixSourceRequest;
		matrixSource = "";
		matrixSourceError = "";
		matrixSourceBusy = true;
		closeMessageMenu();
		matrixSourceDialog.showModal();
		try {
			const { source } = await ask<{ source: Record<string, unknown> }>("chat:matrix-source", { id: message.id });
			if (requestId === matrixSourceRequest) matrixSource = JSON.stringify(source, null, 2);
		} catch (error) {
			if (requestId === matrixSourceRequest) matrixSourceError = (error as Error).message;
		} finally {
			if (requestId === matrixSourceRequest) matrixSourceBusy = false;
		}
	}
	function announceTyping(active: boolean) {
		if (!user || connection !== "connected" || active && !canSpeak) return;
		clearTimeout(typingTimeout);
		if (active) typingTimeout = setTimeout(() => announceTyping(false), 4500);
		if (active === typingActive && (!active || Date.now() - typingAt < 3500)) return;
		typingAt = Date.now();
		typingActive = active;
		void ask("chat:typing", { active }).catch(() => {});
	}
	let blockedIds = $state<string[]>([]);
	let summaryRevision = $state(0);
	let showVoiceRecorder = $state(false);
	const removedMessageIds = new Set<number>();
	const receivedLiveIds = new Set<number>();
	let people = $state<ChatUser[]>([]);
	let matrixMembers = $state<ChatUser[]>([]);
	let seats = $state<ChatSeat[]>([]);
	let recentRosterMembers = $state<ChatMember[]>([]);
	let recentRosterReady = $state(false);
	const rosterLimit = 6;
	const presenceRoster = $derived.by(() => {
		const members = new Map(seats.map((person) => [person.id, person]));
		for (const person of people) {
			members.set(person.id, { ...members.get(person.id), ...person, online: true, presence: person.source ? "online" : undefined });
		}
		for (const person of matrixMembers) {
			members.set(person.id, { ...person, online: person.presence === "online" && !person.isBridge });
		}
		const statusRank = (person: ChatSeat) => {
			if (person.isBridge) return 3;
			if (person.online) return 0;
			return person.presence === "unavailable" ? 1 : 2;
		};
		return [...members.values()].sort((a, b) => statusRank(a) - statusRank(b) || Number(b.kind === "admin") - Number(a.kind === "admin"));
	});
	const openRosterSeats = $derived(Math.max(0, rosterLimit - presenceRoster.filter((person) => !person.isBridge).length));
	const needsRoster = $derived(openRosterSeats > 0);
	const roster = $derived.by(() => {
		if (!openRosterSeats) return presenceRoster;
		const present = new Set(presenceRoster.map((person) => person.id));
		const fill = recentRosterMembers
			.filter((person) => !present.has(person.id) && !blockedIds.includes(person.id))
			.slice(0, openRosterSeats);
		return [...presenceRoster, ...fill];
	});
	const rosterPreview = $derived(roster.filter((person) => !person.isBridge).slice(0, rosterLimit));
	const onlineCount = $derived(roster.filter((person) => person.online && !person.isBridge).length);
	function receiveMatrixPresence(value: MatrixPresenceSnapshot) {
		matrixMembers = value.members;
		if (connection === "connected") {
			people = [...people.filter(person => !person.source), ...value.users.filter(person => person.source)];
			seats = [...seats.filter(person => !person.source), ...value.seats.filter(person => person.source)];
		} else { people = value.users; seats = value.seats; }
	}
	let connection = $state<"loading" | "connected" | "offline" | "browsing">("loading");
	let loading = $state(true);
	const rosterPending = $derived(loading || (connection !== "offline" && !recentRosterReady && openRosterSeats > 0));
	const rosterPlaceholderCount = $derived(rosterPending ? rosterLimit - rosterPreview.length : 0);
	// Keep the two islands in step on fast connections, but never hold a
	// positioned transcript behind a slow music request or member directory.
	let showRoomFirst = $state(false);
	const startupPending = $derived(synchronizedStartup && !$chatStartupReady && !showRoomFirst);
	const transcriptPending = $derived(synchronizedStartup ? startupPending : loading);
	$effect(() => {
		if (!synchronizedStartup || loading) return;
		finishChatStartup("room");
		if ($chatStartupReady || showRoomFirst) return;
		const grace = window.setTimeout(() => { showRoomFirst = true; }, 100);
		return () => window.clearTimeout(grace);
	});
	let hasMore = $state(false);
	let loadingOlder = $state(false);
	let olderLoadFailed = $state(false);
	let restoringOlderAnchor = false;
	let scrollFrame: number | undefined;
	let status = $state("");
	let copyNoticeTimer: ReturnType<typeof setTimeout> | undefined;
	function showCopyNotice(message: string) {
		clearTimeout(copyNoticeTimer);
		status = message;
		copyNoticeTimer = setTimeout(() => { if (status === message) status = ""; }, 3000);
	}
	let pokeCooldownSeconds = $state<number | null>(null);
	let xiaoaiCooldownSeconds = $state<number | null>(null);
	let xiaoaiCooldownTimer: ReturnType<typeof setInterval> | undefined;
	let pokeNoticeTimer: ReturnType<typeof setInterval> | undefined;
	let pokeNoticeHideTimer: ReturnType<typeof setTimeout> | undefined;
	let draft = $state("");
	let editing = $state<ChatMessage | null>(null);
	let editText = $state("");
	let editError = $state("");
	let editBusy = $state(false);
	let draftSelection: [number, number] | undefined;
	const editMentionTargets = new Map<string, ChatUser>();
	const composerText = () => editing ? editText : draft;
	function setComposerText(value: string) { if (editing) editText = value; else draft = value; }
	let nick = $state("");
	let email = $state("");
	let website = $state("");
	let entering = $state(false);
	let loggingOut = $state(false);
	let identityError = $state("");
	let cachedAccount = $state<WalineProfile | null>(null);
	let replyTo = $state<ChatMessage | null>(null);
	let unread = $state(0);
	let hasNewer = $state(false);
	let loadingNewer = $state(false);
	let loadingForward = $state(false);
	let forwardLoadFailed = $state(false);
	let deferredLiveRevision = 0;
	let locating = $state(false);
	let highlightedId = $state<number | null>(null);
	let highlightTimer: ReturnType<typeof setTimeout> | undefined;
	let showSearch = $state(false);
	let reading = $state<ChatReadingPosition | null>(null);
	let entryReading = $state<ChatReadingPosition | null>(null);
	const readingSummary = $derived(entryReading ?? (!nearBottom ? reading : null));
	let readDividerId = $state<number | null>(null);
	let syncedReader = "";
	let readTimer: ReturnType<typeof setTimeout> | undefined;
	let receiptTimer: ReturnType<typeof setTimeout> | undefined;
	let receiptKey = "";
	let receiptRevision = 0;
	let receiptRequest = false;
	let lastReadSent = 0;
	let readInFlight = false;
	let locationVersion = 0;
	let scrollingTimeline = false;
	let serverOffset = 0;
	let clock = $state(Date.now());
	let draftOwner = $state("");
	let draftReady = $state(false);
	let draftWrites = Promise.resolve();
	let draftTimer: ReturnType<typeof setTimeout> | undefined;
	let draftStorageError = $state("");
	let messageMenu: HTMLDivElement;
	let menuMessage = $state<ChatMessage | null>(null);
	let menuDeliveryId = $state<string | null>(null);
	let menuView = $state<"actions" | "reactions">("actions");
	let menuAnchor = { x: 0, y: 0 };
	let matrixSourceDialog: HTMLDialogElement;
	let matrixSourceRequest = 0;
	let matrixSource = $state("");
	let matrixSourceBusy = $state(false);
	let matrixSourceError = $state("");
	let actionBusy = $state(false);
	let holdTimer: ReturnType<typeof setTimeout> | undefined;
	let holdOrigin: { x: number; y: number } | undefined;
	let ignoreClickUntil = 0;
	let nearBottom = $state(true);
	let showPeople = $state(false);
	function toggleRoster() {
		const sidebar = document.getElementById("tea-people");
		if (!showPeople && sidebar?.getClientRects().length) {
			openMemberDirectory("browse");
			return;
		}
		showPeople = !showPeople;
	}
	let showMemberDirectory = $state(false);
	let showAnnouncement = $state(false);
	let memberDirectoryMode = $state<"browse" | "mention">("browse");
	let profilePersonId = $state<string | null>(null);
	let showRoomSettings = $state(false);
	let preferences = $state<ChatPreferences>({ ...defaultChatPreferences });
	let roomSettings = $state<RoomSettings>({ ...defaultRoomSettings });
	$effect(() => { if (showVoiceRecorder && (!canSpeak || !roomSettings.voiceMessages)) showVoiceRecorder = false; });
	let roomSettingsLoaded = $state(false);
	let readAnnouncement = $state("");
	const announcementParagraphs = $derived(roomSettings.announcement.split(/\n\s*\n/u).map((part) => part.trim()).filter(Boolean));
	const unreadAnnouncement = $derived(!startupPending && roomSettingsLoaded && roomSettings.announcementEnabled && announcementParagraphs.length > 0 && readAnnouncement !== roomSettings.announcement && !showRoomSettings);
	const canManage = $derived(user?.sessionKind === "admin");
	const canSpeak = $derived(Boolean(user && (canManage || (!roomSettings.allMuted && ((user.sessionKind ?? "guest") !== "guest" || roomSettings.guestCanSpeak)))));
	const speakNotice = $derived(roomSettings.allMuted ? "茶室正在全员禁言，只有站长可以发言。" : "当前仅允许注册成员发言，请使用账号进入茶室。");
	const deletedUserIds = new Set<string>();
	let showEmojis = $state(false);
	let showComposerTools = $state(false);
	let showSharePicker = $state(false);
	let composerToolsButton: HTMLButtonElement;
	let composerToolsMenu: HTMLDivElement;
	const composerToolAsset = `${import.meta.env.BASE_URL}images/chat/composer-`;
	const canOpenComposerTools = $derived(!editing && canSpeak && draftReady && connection === "connected");
	$effect(() => { if (!canOpenComposerTools || !user) showComposerTools = false; });
	$effect(() => { if (!user || editing) showSharePicker = false; });
	async function toggleComposerTools() {
		if (showSharePicker) { showSharePicker = false; return; }
		showComposerTools = !showComposerTools;
		if (!showComposerTools) return;
		showEmojis = false;
		mentionQuery = null;
		await tick();
		composerToolsMenu?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
	}
	function closeComposerTools(restoreFocus = false) {
		showComposerTools = false;
		if (restoreFocus) composerToolsButton?.focus({ preventScroll: true });
	}
	function closeSharePicker(restoreFocus = false) {
		showSharePicker = false;
		if (restoreFocus) composerToolsButton?.focus({ preventScroll: true });
	}
	function composerToolsKey(event: KeyboardEvent) {
		if (event.key === "Escape") {
			event.stopPropagation();
			closeComposerTools(true);
			return;
		}
		if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
		const options = [...composerToolsMenu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
		if (!options.length) return;
		event.preventDefault();
		const current = options.indexOf(document.activeElement as HTMLButtonElement);
		const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
			: (current + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
		options[next]?.focus({ preventScroll: true });
	}
	let moderation = $state<number | null>(null);
	let moderating = $state(false);
	let moderationError = $state("");
	let menuPerson = $state<ChatUser | null>(null);
	let menuX = $state(0);
	let menuY = $state(0);
	let avatarMenu: HTMLDivElement;
	let poking = $state(false);
	let shakenId = $state("");
	let shakeTimer: ReturnType<typeof setTimeout> | undefined;
	let pendingPoke: { id: string; clientId: string } | undefined;
	const mentionTargets = new Map<string, ChatUser>();
	let mentionQuery = $state<{ start: number; query: string; end: number } | null>(null);
	let directoryMentionQuery = $state<typeof mentionQuery>(null);
	let mentionIndex = $state(0);
	let mentionEmailEnabled = $state(false);
	let mentionDirectoryMembers = $state<ChatMember[]>([]);
	let mentionDirectoryHasMore = $state(true);
	let mentionDirectoryLoading = $state(false);
	let mentionDirectoryError = $state(false);
	const xiaoai = $derived(roomSettings.xiaoai);
	const isXiaoai = (person: ChatUser) => person.id === xiaoai?.person.id;
	const mentionOwners = $derived(new Map(config.matrixMentionOwners?.map(({ userId, label }, index) => [userId, { label, index }])));
	const mentionOwner = (person: ChatUser) => person.matrixUserId && !person.isBridge ? mentionOwners.get(person.matrixUserId) : undefined;
	function canChooseMention(person: ChatUser) {
		return person.id !== user?.id && (!isXiaoai(person) || xiaoai?.access !== "off");
	}
	const mentionPeople = $derived.by(() => {
		const directory = new Map([...mentionDirectoryMembers, ...matrixMembers].map((person) => [person.id, person]));
		const latestMessages = new Map<string, number>();
		for (const message of messages) latestMessages.set(message.author.id, Math.max(latestMessages.get(message.author.id) ?? 0, message.createdAt));
		const onlineLocalIds = new Set(people.filter((person) => !person.source).map((person) => person.id));
		const owner = user?.kind === "admin" ? [user] : [];
		const isLocalOnline = (person: ChatUser) => {
			const directoryPerson = directory.get(person.id);
			return !person.source && (onlineLocalIds.has(person.id) || Boolean(directoryPerson && "online" in directoryPerson && directoryPerson.online));
		};
		const group = (person: ChatUser) => {
			if (person.kind === "admin") return -1;
			const promoted = mentionOwner(person);
			if (promoted) return promoted.index;
			return mentionOwners.size + (isXiaoai(person) ? 0 : person.source ? 3 : isLocalOnline(person) ? 1 : 2);
		};
		return [...new Map([...mentionDirectoryMembers, ...matrixMembers, ...messages.map((message) => message.author), ...people, ...owner, ...(xiaoai ? [xiaoai.person] : [])].map((person) => [person.id, person])).values()]
			.filter((person) => person.id !== user?.id || person.kind === "admin")
			.sort((a, b) => group(a) - group(b)
				|| (a.source && b.source ? Number(b.presence === "online") - Number(a.presence === "online") || (a.source.siteName || "").localeCompare(b.source.siteName || "", "zh-CN") : 0)
				|| Math.max(latestMessages.get(b.id) ?? 0, directory.get(b.id)?.lastMessageAt ?? 0) - Math.max(latestMessages.get(a.id) ?? 0, directory.get(a.id)?.lastMessageAt ?? 0)
				|| a.nick.localeCompare(b.nick, "zh-CN"));
	});
	const offerRoomMention = $derived(canManage && !editing && mentionQuery !== null && "全员".startsWith(mentionQuery.query));
	const mentionChoices = $derived.by(() => {
		if (!mentionQuery) return [];
		const query = mentionQuery.query.toLowerCase();
		return mentionPeople.filter((person) => matchesMentionQuery(person, query)
			|| mentionOwner(person)?.label.toLowerCase().includes(query)
			|| isXiaoai(person) && "xiaoai".startsWith(query));
	});
	function mentionPersonMeta(person: ChatUser) {
		if (isXiaoai(person)) return xiaoai?.access === "all" ? "在线" : xiaoai?.access === "admin" ? "仅站长可用" : "已关闭";
		if (person.kind === "admin") return person.id === user?.id ? "你 · 茶室主理人" : "茶室主理人";
		if (person.source) {
			const presence = person.presence === "online" ? "在线" : person.presence === "unavailable" ? "暂离" : person.presence === "offline" ? "离线" : "状态未知";
			const site = person.source.siteName || person.source.server;
			return mentionOwner(person) ? `${site} · 站长` : `Matrix · ${site} · ${presence}`;
		}
		return `${people.some((onlinePerson) => !onlinePerson.source && onlinePerson.id === person.id) || mentionDirectoryMembers.some((member) => member.id === person.id && member.online) ? "在线 · 本站" : "本站离线"} · ${chatPrimaryLabel(person)}`;
	}
	$effect(() => {
		if (!mentionChoices.length) { mentionIndex = 0; return; }
		if (mentionIndex >= mentionChoices.length || !canChooseMention(mentionChoices[mentionIndex])) {
			const firstSelectable = mentionChoices.findIndex(canChooseMention);
			mentionIndex = firstSelectable >= 0 ? firstSelectable : 0;
		}
	});
	let feed: HTMLDivElement;
	let conversation: HTMLDivElement;
	let messageStream: HTMLDivElement;
	let composerDock: HTMLDivElement;
	let editor = $state<HTMLTextAreaElement>();
	let requestComposerLayout: (() => void) | undefined;
	let flushComposerLayout: (() => void) | undefined;
	$effect(() => { composerText(); editing; editor; replyTo; queued; requestComposerLayout?.(); });
	$effect(() => { if (editing && user?.id !== editing.author.id) resetEdit(); });
	$effect(() => {
		if (!draftReady || !draftOwner || threadId !== null) return;
		const snapshot = draftSnapshot(); const owner = draftOwner;
		clearTimeout(draftTimer);
		draftTimer = setTimeout(() => { void persistDraft(owner, snapshot); }, 200);
	});
	$effect(() => {
		if (!draftReady || drainingOutbox || !user || loggingOut || connection === "loading") return;
		const next = outbox.reduce((time, delivery) => Math.min(time, delivery.retryAt ?? Infinity), Infinity);
		if (!Number.isFinite(next)) return;
		const timer = setTimeout(() => void drainOutbox(), Math.max(0, next - Date.now()));
		return () => clearTimeout(timer);
	});
	let identityDialog: HTMLDialogElement;
	let socket: Socket | undefined;
	let alive = false;
	let stopPopup: (() => void) | undefined;
	const requests = new AbortController();
	const wallpaperImage = `${import.meta.env.BASE_URL}images/chat/tingyu-wallpaper.webp`;
	const stateIllustration = `${import.meta.env.BASE_URL}images/chat/tea-state-kitten-v1.webp`;
	const paths = {
		settings: "M9.67 4.136a2.34 2.34 0 0 1 4.66 0 2.34 2.34 0 0 0 3.32 1.915 2.34 2.34 0 0 1 2.33 4.035 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.32 1.915 2.34 2.34 0 0 1-4.66 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831 2.34 2.34 0 0 1 2.33-4.035 2.34 2.34 0 0 0 3.32-1.915ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
		cup: "M4 8h12v6a6 6 0 0 1-12 0V8Zm12 1h2a3 3 0 1 1 0 6h-2M3 21h15M7 2v2m5-2v2",
		rain: "M7 13a4 4 0 0 1 0-8 5 5 0 0 1 9.6 1A3.5 3.5 0 1 1 18 13H7Zm1 4-1 3m6-3-1 3m6-3-1 3",
		people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M15 3.13a4 4 0 0 1 0 7.75M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
		send: "m22 2-7 20-4-9-9-4L22 2Zm0 0L11 13",
		close: "m6 6 12 12M6 18 18 6",
		edit: "m16 4 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z",
		code: "m8 7-5 5 5 5m8-10 5 5-5 5m-2-13-4 16",
		reply: "m9 10-5 5 5 5M4 15h11a5 5 0 0 0 0-10h-3",
		reaction: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 13c1.5 3 6.5 3 8 0M9 8a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM15 8a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z",
		undo: "M3 10h11a6 6 0 0 1 0 12M3 10l5-5M3 10l5 5",
		trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
		arrow: "M12 4v16m-6-6 6 6 6-6",
		shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-4-10 3 3 5-6",
		microphone: "M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3Zm-7-4v1a7 7 0 0 0 14 0v-1m-7 8v3m-4 0h8",
		login: "M10 17l5-5-5-5m5 5H3M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6",
		calendar: "M7 3v4m10-4v4M4 11h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Zm2 10h3m4 0h3m-10 3h3",
		search: "m21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
	};
	const time = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai" }).format;
	const day = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Shanghai" }).format;
	const sentAt = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Shanghai" }).format;
	type QuotePreview = { authorId: string; nick: string; excerpt: string } | { deleted: true };
	const quotePreviews = new SvelteMap<number, QuotePreview | { loading: true } | "failed" | null>();
	const messagesById = $derived(new Map(messages.map((message) => [message.id, message])));
	const messageExcerpt = (message: ChatMessage) => {
		if (message.inThread || message.threadRootId) return "[讨论串回复]";
		if (message.image) return "[图片]";
		if (message.file) return `文件：${message.file.name}`;
		if (message.voice) return "[语音]";
		if (message.poll) return "[投票]";
		return message.text.slice(0, 65) || "[消息]";
	};
	function quoted(message: ChatMessage) {
		const id = message.replyTo;
		if (!id) return null;
		if (message.replyToAuthorId && blockedIds.includes(message.replyToAuthorId)) return null;
		const original = messagesById.get(id);
		if (original && !blockedIds.includes(original.author.id)) {
			if (original.deleted) return { deleted: true } as const;
			return { authorId: original.author.id, nick: original.author.nick, excerpt: messageExcerpt(original) };
		}
		const preview = quotePreviews.get(id);
		if (preview && typeof preview === "object" && "authorId" in preview && blockedIds.includes(preview.authorId)) return null;
		return preview;
	}
	async function loadQuotePreviews(ids: number[]) {
		const pending = { loading: true } as const;
		for (const id of ids) quotePreviews.set(id, pending);
		let quotes: Record<number, QuotePreview> | undefined;
		try {
			({ quotes } = await api<{ quotes: Record<number, QuotePreview> }>(`/messages/quotes?ids=${ids.join(",")}`, undefined, 12000));
		} catch { /* A failed preview does not prevent jumping to the message. */ }
		for (const id of ids) {
			if (quotePreviews.get(id) === pending) quotePreviews.set(id, quotes ? quotes[id] ?? null : "failed");
		}
	}
	$effect(() => {
		selfId; blockedIds; connection;
		quotePreviews.clear();
	});
	$effect(() => {
		if (transcriptPending) return;
		const ids = new Set<number>();
		for (const message of renderedMessages) {
			if (!message.deleted && message.replyTo && quoted(message) === undefined) ids.add(message.replyTo);
		}
		const missing = [...ids];
		for (let index = 0; index < missing.length; index += 100) void loadQuotePreviews(missing.slice(index, index + 100));
	});
	function continuesMessage(message: ChatMessage | undefined, previous: ChatMessage | undefined) {
		if (!message || !previous || message.id === readDividerId
			|| message.deleted || previous.deleted || message.poke || previous.poke
			|| message.author.id !== previous.author.id) return false;
		const currentTime = timelineTime(message);
		const previousTime = timelineTime(previous);
		return currentTime >= previousTime && currentTime - previousTime <= 5 * 60_000
			&& day(currentTime) === day(previousTime);
	}
	function receiveBlocks(result: { blockedIds?: string[]; reading?: ChatReadingPosition }) {
		if (!result.blockedIds) return;
		const restoring = blockedIds.some((id) => !result.blockedIds!.includes(id));
		blockedIds = result.blockedIds;
		messages = messages.filter((message) => !blockedIds.includes(message.author.id));
		if (replyTo && blockedIds.includes(replyTo.author.id)) replyTo = null;
		if (pinnedMessage && blockedIds.includes(pinnedMessage.author.id)) pinnedMessage = null;
		if (previewMessage && blockedIds.includes(previewMessage.author.id)) imageDialog?.close();
		if (result.reading) { reading = result.reading; lastReadSent = result.reading.lastReadId; }
		if (restoring && alive && user) void latestMessages({ refresh: true });
	}
	async function togglePersonalBlock(person: ChatUser) {
		if (!user) { openIdentity(); return; }
		closeAvatarMenu(); closeMessageMenu();
		try {
			const result = await api<{ blockedIds: string[]; reading: ChatReadingPosition }>("/blocks", { id: person.id, blocked: !blockedIds.includes(person.id) });
			receiveBlocks(result); window.dispatchEvent(new CustomEvent("tingyu:blocks", { detail: result }));
			status = result.blockedIds.includes(person.id) ? `已屏蔽 ${person.nick}，可在个人设置中解除` : `已解除对 ${person.nick} 的屏蔽`;
		} catch (error) { status = (error as Error).message; }
	}
	function queueVoice(blob: Blob, durationMs: number) {
		const preview = URL.createObjectURL(blob); previewURLs.add(preview);
		queued = [...queued, { id: crypto.randomUUID(), kind: "voice", blob, durationMs, preview }];
	}

	async function api<T>(path: string, body?: object, timeout?: number): Promise<T> {
		try {
			// Astro's trailingSlash: always guard runs before Vite's development proxy.
			const [pathname, query] = path.split("?");
			const response = await fetch(`${config.apiBase}${pathname}/${query ? `?${query}` : ""}`, {
				method: body ? "POST" : "GET", credentials: "same-origin", signal: timeout ? AbortSignal.any([requests.signal, AbortSignal.timeout(timeout)]) : requests.signal,
				headers: body ? { "Content-Type": "application/json" } : undefined,
				body: body ? JSON.stringify(body) : undefined,
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.error || "茶室暂时没有连上，请稍后重试");
			return result as T;
		} catch (error) {
			if (error instanceof Error && !["TypeError", "SyntaxError", "TimeoutError"].includes(error.name)) throw error;
			throw new Error("茶室暂时没有连上，请稍后重试");
		}
	}
	$effect(() => {
		const id = selfId;
		selfBio = undefined;
		if (!id) return;
		let current = true;
		void api<{ profile: ChatProfile }>(`/profile?${new URLSearchParams({ id })}`).then(({ profile }) => {
			if (current && selfBio === undefined) selfBio = profile.bio;
		}).catch(() => { /* The rest of the card remains available. */ });
		return () => { current = false; };
	});
	$effect(() => {
		if ((!synchronizedStartup && loading) || !needsRoster) return;
		void api<ChatMemberPage>("/members?scope=all", undefined, 12000).then(({ members }) => {
			if (alive) recentRosterMembers = members.filter((person) => !person.online && !person.source && !deletedUserIds.has(person.id));
		}).catch(() => { /* The live roster still works if the directory is unavailable. */ }).finally(() => {
			if (alive) recentRosterReady = true;
		});
	});
	function savedProfile(): WalineProfile | null {
		for (const getStore of [() => sessionStorage, () => localStorage]) {
			try {
				const store = getStore();
				const account = JSON.parse(store.getItem("WALINE_USER") || "null");
				const meta = JSON.parse(store.getItem("TINGYU_GUEST_META") || "null");
				if (meta) { nick ||= typeof meta.nick === "string" ? meta.nick : ""; email ||= typeof meta.mail === "string" ? meta.mail : ""; website ||= typeof meta.link === "string" ? meta.link : ""; }
				if (account && typeof account.token === "string" && typeof account.display_name === "string") return account;
			} catch { /* Browser storage may be disabled. */ }
		}
		return null;
	}
	function openIdentity() { identityError = ""; identityDialog.showModal(); }
	function openMemberDirectory(mode: "browse" | "mention") {
		showPeople = false;
		memberDirectoryMode = mode;
		directoryMentionQuery = mode === "mention" ? mentionQuery : null;
		mentionQuery = null;
		showMemberDirectory = true;
	}
	function browseAllMentionTargets() { openMemberDirectory("mention"); }
	function openSearch() {
		showPeople = false;
		showSearch = true;
	}
	function openSettings() {
		showPeople = false;
		if (user?.kind === "admin" && !canManage) openIdentity();
		else if (canManage) showRoomSettings = true;
		else if (user) profilePersonId = user.id;
		else openIdentity();
	}
	function clearStoredAccount() {
		for (const getStore of [() => sessionStorage, () => localStorage]) {
			try {
				const store = getStore();
				store.removeItem("WALINE_USER");
				store.removeItem("TINGYU_GUEST_META");
			} catch { /* The server session is still revoked if storage is unavailable. */ }
		}
	}
	async function logout() {
		if (!user || loggingOut) return;
		loggingOut = true;
		try {
			await api<{ ok: boolean }>("/logout", {});
			clearStoredAccount();
			socket?.disconnect();
			socket = undefined;
			user = null;
			syncedReader = "";
			entryReading = null;
			readDividerId = null;
			blockedIds = []; showVoiceRecorder = false;
			people = [];
			seats = [];
			showPeople = false;
			showRoomSettings = false;
			profilePersonId = null;
			connection = "browsing";
			status = "已退出茶室，可重新进入";
			cachedAccount = null;
			draft = "";
			for (const part of queued) if ((part.kind === "image" || part.kind === "voice") && part.preview) { URL.revokeObjectURL(part.preview); previewURLs.delete(part.preview); }
			for (const part of outbox) revokePartPreview(part);
			outbox = [];
			queued = [];
			threadId = null;
			for (const saved of composerDrafts.values()) for (const part of saved.queued) {
				if ((part.kind === "image" || part.kind === "voice") && part.preview) { URL.revokeObjectURL(part.preview); previewURLs.delete(part.preview); }
			}
			composerDrafts.clear();
			replyTo = null;
			draftOwner = "";
			draftReady = false;
		} catch (error) {
			status = (error as Error).message;
		} finally {
			loggingOut = false;
		}
	}
	async function bottom(behavior: ScrollBehavior = "instant") {
		await tick();
		if (!alive || !feed || hasNewer || locating || scrollingTimeline) return;
		feed.scrollTo({ top: feed.scrollHeight, behavior }); updateMessageViewport(); nearBottom = true; unread = 0; scheduleRead();
	}
	function stopTimelineScroll() {
		scrollingTimeline = false;
	}
	async function scrollToLatest(version: number, { replacedWindow = false, instant = false } = {}) {
		if (document.visibilityState !== "visible") { await bottom(); return; }
		scrollingTimeline = true;
		const startTop = feed.scrollTop;
		const distance = feed.scrollHeight - feed.clientHeight - startTop;
		const animate = !instant && !replacedWindow && distance >= 2 && distance <= feed.clientHeight * 0.75
			&& renderedRange.end === timelineMessages.length
			&& !matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)").matches;
		try {
			if (animate) {
				const start = performance.now();
				let progress = 0;
				while (progress < 1) {
					const time = await new Promise<number>(resolve => requestAnimationFrame(resolve));
					if (!alive || version !== locationVersion || !scrollingTimeline) return;
					progress = Math.min(1, Math.max(0, (time - start) / 170));
					const endTop = Math.max(0, feed.scrollHeight - feed.clientHeight);
					feed.scrollTop = startTop + (endTop - startTop) * (1 - (1 - progress) ** 3);
					updateMessageViewport();
				}
			}
			// Jump straight to the last rows, then account for their measured heights.
			feed.scrollTop = feed.scrollHeight;
			updateMessageViewport();
			let stableFrames = 0;
			for (let frame = 0; frame < 8 && stableFrames < 2; frame++) {
				await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
				if (!alive || version !== locationVersion || !scrollingTimeline) return;
				const endTop = Math.max(0, feed.scrollHeight - feed.clientHeight);
				if (Math.abs(endTop - feed.scrollTop) < 2 && renderedRange.end === timelineMessages.length) stableFrames++;
				else {
					stableFrames = 0;
					feed.scrollTop = endTop;
					updateMessageViewport();
				}
			}
		} finally {
			if (version === locationVersion) {
				stopTimelineScroll();
				if (alive) feedScrolled();
			}
		}
	}
	function draftSnapshot(): ChatDraft {
		const main = threadId === null ? { draft, queued, replyTo } : composerDrafts.get(null);
		return {
			draft: main?.draft ?? "",
			queued: (main?.queued ?? []).map(({ preview: _preview, ...part }) => part),
			outbox: outbox.filter(part => !deletingDeliveries.has(part.id)).map(({ preview: _preview, ...part }) => ({ ...part, mentions: part.mentions ? [...part.mentions] : undefined })),
			replyToId: main?.replyTo?.id ?? null,
			updatedAt: Date.now(),
		};
	}
	async function persistDraft(owner = draftOwner, snapshot = draftSnapshot()) {
		if (!owner) return;
		const key = `${config.apiBase}:${owner}`;
		draftWrites = draftWrites.catch(() => {}).then(async () => {
			try { await saveChatDraft(key, snapshot); if (alive) draftStorageError = ""; }
			catch { if (alive) draftStorageError = "浏览器未能保存草稿，请暂时不要刷新页面。"; }
		});
		await draftWrites;
	}
	async function restoreDraft(owner: string) {
		if (draftOwner === owner && draftReady) return;
		resetEdit();
		if (draftReady) { clearTimeout(draftTimer); await persistDraft(); }
		if (draftOwner !== owner) { composerDrafts.clear(); threadId = null; }
		draftReady = false; draftOwner = owner;
		for (const part of queued) if ((part.kind === "image" || part.kind === "voice") && part.preview) { URL.revokeObjectURL(part.preview); previewURLs.delete(part.preview); }
		for (const part of outbox) revokePartPreview(part);
		outbox = [];
		draft = ""; queued = []; replyTo = null;
		try {
			const saved = await loadChatDraft(`${config.apiBase}:${owner}`);
			if (!alive || user?.id !== owner) return;
			if (saved) {
				draft = saved.draft.slice(0, 1000);
				queued = saved.queued.filter(part => !part.sendState).map(restorePartPreview);
				const previousSends = saved.queued.filter(part => part.sendState).map(part => ({
					...part, threadRootId: null, attempts: 0, retryAt: part.sendState === "sending" ? Date.now() + SEND_RETRY_DELAY : null,
				}));
				outbox = [...(saved.outbox ?? []), ...previousSends].map(part => ({
					...part, ...restorePartPreview(part), createdAt: part.createdAt ?? saved.updatedAt,
					retryAt: part.attempts >= SEND_ATTEMPTS ? null : part.retryAt,
				}));
				replyTo = messages.find((message) => message.id === saved.replyToId && !message.deleted) ?? null;
				for (const message of messages) confirmSentMessage(message);
				if (draft || queued.length) status = "已恢复上次的草稿";
				for (const part of queued) if (part.kind === "image" && part.state === "compressing") void prepareImage(part.id, part.file);
			}
		} catch { draftStorageError = "当前浏览器无法保存草稿，离开前请先发送。"; }
		if (alive && user?.id === owner) draftReady = true;
	}
	function scheduleRead() {
		if (!user) return;
		clearTimeout(readTimer);
		readTimer = setTimeout(() => void recordVisibleRead(), 700);
	}
	async function refreshReading() {
		if (!user || !reading?.unreadCount) return;
		const owner = user.id;
		try {
			const result = await api<{ reading: ChatReadingPosition }>("/reading");
			if (alive && user?.id === owner && result.reading.lastReadId >= lastReadSent) { reading = result.reading; lastReadSent = result.reading.lastReadId; }
		} catch { /* Reconnect also refreshes the unread state. */ }
	}
	function visibleReadId() {
		if (threadId || pinsOpen) return 0;
		if (!feed || !composerDock) return 0;
		const bounds = feed.getBoundingClientRect();
		const topEdge = bounds.top + (Number.parseFloat(getComputedStyle(feed).scrollPaddingTop) || 0);
		const bottomEdge = Math.min(bounds.bottom, composerDock.getBoundingClientRect().top - 8);
		let id = 0;
		for (const element of feed.querySelectorAll<HTMLElement>("[data-message-id]")) {
			const rect = element.getBoundingClientRect();
			if (rect.bottom > topEdge && rect.bottom <= bottomEdge + 2) id = Math.max(id, Number(element.dataset.messageId));
		}
		return id;
	}
	function readThreshold() { return Math.min(lastReadSent, reading?.receiptId ?? lastReadSent); }
	async function recordVisibleRead() {
		if (!alive || !user || syncedReader !== user.id || document.visibilityState !== "visible" || document.querySelector("dialog[open]") || loading || locating || scrollingTimeline || readInFlight || !feed) return;
		const id = visibleReadId();
		if (id <= readThreshold()) return;
		const owner = user.id; readInFlight = true;
		try {
			const result = socket?.connected ? await ask<{ reading: ChatReadingPosition }>("chat:read", { id }) : await api<{ reading: ChatReadingPosition }>("/reading", { id });
			if (alive && user?.id === owner) { lastReadSent = Math.max(lastReadSent, result.reading.lastReadId); reading = result.reading; }
		} catch { /* A later scroll, reconnect or page exit retries the visible position. */ }
		finally { readInFlight = false; }
	}
	function scheduleReceiptCounts() {
		if (!socket?.connected) return;
		clearTimeout(receiptTimer);
		receiptTimer = setTimeout(() => void refreshReceiptCounts(), 650);
	}
	async function refreshReceiptCounts() {
		if (!alive || !feed || locating || receiptRequest || !socket?.connected) return;
		const bounds = feed.getBoundingClientRect();
		const ids = [...feed.querySelectorAll<HTMLElement>(".message:not(.removed,.has-continuation)[data-message-id]")].filter(element => {
			const rect = element.getBoundingClientRect();
			return rect.bottom > bounds.top && rect.top < bounds.bottom;
		}).slice(0, 100).map(element => element.dataset.messageId).join(",");
		const key = `${receiptRevision}:${ids}`;
		if (!ids || key === receiptKey) return;
		const version = receiptRevision;
		receiptRequest = true;
		try {
			const { receipts } = await api<{ receipts: Record<number, ChatReadReceipts> }>(`/messages/receipts?ids=${ids}`);
			if (!alive || version !== receiptRevision) return;
			receiptKey = key;
			for (const [id, receipt] of Object.entries(receipts)) {
				const message = messagesById.get(Number(id));
				if (message) message.readReceipts = receipt;
			}
		} catch { /* Scroll or the next receipt update retries the request. */ }
		finally { receiptRequest = false; if (version !== receiptRevision && alive) scheduleReceiptCounts(); }
	}
	function messageListTop() {
		return listStart.getBoundingClientRect().top - feed.getBoundingClientRect().top;
	}
	// The list origin only changes with layout (history marker, notices,
	// viewport resize). Reuse it between measurements during native scrolling.
	let listInset: number | undefined;
	function updateMessageViewport() {
		if (!feed || !listStart) {
			listInset = undefined;
			return;
		}
		listOffset = -messageListTop();
		listInset = feed.scrollTop - listOffset;
		viewportHeight = feed.clientHeight;
	}
	// Virtualized history mounts the same rows repeatedly. Only animate a
	// live arrival, without translating the row used for scroll anchoring.
	const arrivingRows = new Set<string>();
	function measureMessageRow(node: HTMLElement, key: string) {
		if (arrivingRows.delete(key) && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
			node.querySelector(".message-body")?.animate(
				[{ opacity: 0.4, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }],
				{ duration: 210, easing: "cubic-bezier(.2,.8,.25,1)" },
			);
		}
		rowObserver ??= new ResizeObserver((entries) => {
			if (!feed || !listStart) return;
			const scrollTop = feed.scrollTop;
			const stickToBottom = nearBottom && !hasNewer && !locating && !loadingOlder && renderedRange.end === timelineMessages.length;
			const preserveViewport = !stickToBottom && !locating && !restoringOlderAnchor && !scrollingTimeline;
			const top = preserveViewport ? feed.getBoundingClientRect().top : 0;
			let adjustment = 0, changed = false;
			for (const { target, borderBoxSize } of entries) {
				if (!(target instanceof HTMLElement) || !target.isConnected) continue;
				const rowKey = target.dataset.rowId;
				if (!rowKey) continue;
				const height = borderBoxSize?.[0]?.blockSize ?? target.getBoundingClientRect().height;
				const previous = rowHeights.get(rowKey);
				if (!height || height === previous) continue;
				rowHeights.set(rowKey, height);
				rowLayout.update(rowKey, height);
				changed = true;
				// Mounted rows already contribute their real height to the layout.
				if (preserveViewport && previous !== undefined && target.getBoundingClientRect().top + previous <= top + 1) adjustment += height - previous;
			}
			if (!changed) { updateMessageViewport(); return; }
			rowHeightRevision += 1;
			if (adjustment) feed.scrollBy({ top: adjustment, behavior: "instant" });
			updateMessageViewport();
			if (stickToBottom && !locating && !loadingOlder) void tick().then(() => {
				if (feed && !locating && !loadingOlder && !scrollingTimeline && Math.abs(feed.scrollTop - scrollTop) <= 2) {
					feed.scrollTop = feed.scrollHeight;
					updateMessageViewport();
				}
			});
		});
		node.dataset.rowId = key;
		rowObserver.observe(node, { box: "border-box" });
		return { destroy: () => rowObserver?.unobserve(node) };
	}
	function visibleRowAnchor(retained?: Set<string>) {
		const viewport = feed.getBoundingClientRect();
		for (const row of feed.querySelectorAll<HTMLElement>(".message-row")) {
			if (retained && !retained.has(row.dataset.rowId ?? "")) continue;
			const bounds = row.getBoundingClientRect();
			if (bounds.top >= viewport.bottom) break;
			if (bounds.bottom > viewport.top) return { row, offset: bounds.top - viewport.top };
		}
	}
	function restoreRowAnchor(anchor: ReturnType<typeof visibleRowAnchor>) {
		if (!anchor?.row.isConnected) return;
		// Cache real heights before correcting scrollTop. Otherwise the corrected
		// offset can cross the same window boundary again using the old estimates.
		let measured = false;
		for (const row of feed.querySelectorAll<HTMLElement>(".message-row")) {
			if (row === anchor.row) break;
			const key = row.dataset.rowId;
			const height = row.getBoundingClientRect().height;
			if (!key || !height || rowHeights.get(key) === height) continue;
			rowHeights.set(key, height);
			rowLayout.update(key, height);
			measured = true;
		}
		if (measured) rowHeightRevision += 1;
		const shift = anchor.row.getBoundingClientRect().top - feed.getBoundingClientRect().top - anchor.offset;
		if (Math.abs(shift) >= 1) feed.scrollBy({ top: shift, behavior: "instant" });
	}
	function queueFeedScroll() {
		if (scrollingTimeline || scrollFrame !== undefined) return;
		scrollFrame = requestAnimationFrame(async () => {
			scrollFrame = undefined;
			if (!alive || scrollingTimeline) return;
			const previousStart = renderedStart;
			if (listStart && listInset !== undefined) listOffset = feed.scrollTop - listInset;
			else updateMessageViewport();
			if (previousStart !== renderedStart && !locating && !restoringOlderAnchor) {
				// Replacing part of the top spacer with real rows can change its height.
				const anchor = visibleRowAnchor(new Set(renderedMessages.map(chatMessageKey)));
				const version = locationVersion;
				await tick();
				if (!alive || version !== locationVersion || scrollingTimeline) return;
				restoreRowAnchor(anchor);
				updateMessageViewport();
			}
			feedScrolled(false);
		});
	}
	function feedScrolled(measureViewport = true) {
		if (measureViewport) updateMessageViewport();
		if (scrollingTimeline) return;
		nearBottom = !hasNewer && feed.scrollHeight - feed.scrollTop - feed.clientHeight < 100;
		if (nearBottom) unread = 0;
		prefetchOlder();
		prefetchNewer();
		scheduleRead();
		scheduleReceiptCounts();
	}
	function feedWheeled(event: WheelEvent) {
		stopTimelineScroll();
		if (event.deltaY > 0) prefetchNewer();
	}
	function prefetchOlder() {
		if (!feed || !listStart || !hasMore || nearBottom || threadId || pinsOpen || loading || locating || loadingNewer || scrollingTimeline || loadingOlder || olderLoadFailed) return;
		if (listOffset < Math.max(1800, viewportHeight * 4)) void older();
	}
	function linkedMessageId(hash: string) {
		const match = /^#tea-message-(\d+)$/u.exec(hash);
		const id = match ? Number(match[1]) : 0;
		return Number.isSafeInteger(id) && id > 0 ? id : null;
	}
	function prefetchNewer() {
		if (!feed || !hasNewer || forwardLoadFailed) return;
		if (feed.scrollHeight - feed.scrollTop - feed.clientHeight < Math.max(900, viewportHeight * 2)) void loadForward();
	}
	function followXiaoaiLink(href: string) {
		const link = new URL(href);
		const site = new URL(siteConfig.site_url || location.origin);
		if (![site.origin, location.origin].includes(link.origin) || link.pathname !== location.pathname || link.search) return false;
		const id = linkedMessageId(link.hash);
		if (!id) return false;
		void locateMessage(id);
		return true;
	}
	function messageScrollTop(id: number, index: number) {
		const element = feed.querySelector<HTMLElement>(`#tea-message-${id}`);
		const styles = getComputedStyle(feed);
		const inset = Math.max(48, Number.parseFloat(styles.scrollPaddingTop) || 0);
		const bottomInset = Number.parseFloat(styles.scrollPaddingBottom) || 0;
		const visibleHeight = Math.max(120, feed.clientHeight - bottomInset);
		const height = element?.getBoundingClientRect().height ?? rowOffsets.layout.heightAt(index);
		const rowTop = element ? element.getBoundingClientRect().top - feed.getBoundingClientRect().top : messageListTop() + rowOffsets.layout.heightBefore(index);
		const top = feed.scrollTop + rowTop - Math.max(inset, (visibleHeight - height) / 2);
		return Math.max(0, Math.min(feed.scrollHeight - feed.clientHeight, top));
	}
	async function scrollToPinnedMessage(id: number, index: number, version: number) {
		const start = feed.scrollTop;
		const distance = Math.abs(messageScrollTop(id, index) - start);
		const duration = Math.min(700, Math.max(220, distance / 4));
		const row = messages[index];
		if (!row || row.id !== id) return false;
		if (distance < 2) return true;
		scrollingTimeline = true;
		let started: number | undefined;
		try {
			for (let progress = 0; progress < 1;) {
				const time = await new Promise<number>(resolve => requestAnimationFrame(resolve));
				if (!alive || version !== locationVersion || !scrollingTimeline) return false;
				started ??= time;
				progress = Math.min(1, (time - started) / duration);
				feed.scrollTo({ top: start + (messageScrollTop(id, index) - start) * progress, behavior: "instant" });
				updateMessageViewport();
			}
			await tick();
			if (!alive || version !== locationVersion || !scrollingTimeline) return false;
			feed.scrollTo({ top: messageScrollTop(id, index), behavior: "instant" });
			updateMessageViewport();
			return true;
		} finally {
			if (version === locationVersion) stopTimelineScroll();
		}
	}
	async function locateMessage(id: number, { animate = false } = {}) {
		stopTimelineScroll();
		const version = ++locationVersion; locating = true; nearBottom = false; showSearch = false; status = ""; closeMessageMenu();
		forwardLoadFailed = false;
		const linearScroll = animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
		let entryEdge: "start" | "end" | undefined;
		try {
			if (!messages.some((message) => message.id === id)) {
				if (linearScroll) entryEdge = id < (messages[0]?.id ?? id) ? "end" : "start";
				const result = await api<ChatHistory>(`/messages?around=${id}`);
				if (!alive || version !== locationVersion) return;
				if (result.threadRootId) {
					if (switchThread(result.threadRootId)) threadTargetId = id;
					return;
				}
				messages = result.messages.filter((message) => !removedMessageIds.has(message.id)); hasMore = result.hasMore; hasNewer = Boolean(result.hasNewer);
			}
			await tick();
			if (!alive || version !== locationVersion) return;
			if (threadId && !switchThread(null)) return;
			const index = messages.findIndex((message) => message.id === id);
			if (index < 0) throw new Error("这条消息已不存在或已被你屏蔽");
			if (linearScroll && listStart) {
				if (entryEdge) {
					feed.scrollTo({ top: entryEdge === "end" ? feed.scrollHeight : 0, behavior: "instant" });
					updateMessageViewport();
					await tick();
					if (!alive || version !== locationVersion) return;
				}
				if (!await scrollToPinnedMessage(id, index, version)) return;
			}
			const outsideWindow = index < renderedRange.start || index >= renderedRange.end;
			if (!linearScroll && outsideWindow && listStart) {
				feed.scrollTop += messageListTop() + rowOffsets.layout.heightBefore(index) - feed.clientHeight / 3;
				updateMessageViewport();
				await tick();
				if (!alive || version !== locationVersion) return;
			}
			const element = document.getElementById(`tea-message-${id}`);
			if (!element) throw new Error("这条消息已不存在或已被你屏蔽");
			if (!linearScroll) feed.scrollTo({ top: messageScrollTop(id, index), behavior: outsideWindow || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
			updateMessageViewport();
			clearTimeout(highlightTimer); highlightedId = id;
			highlightTimer = setTimeout(() => { highlightedId = null; }, 2400);
		} catch (error) { if (alive && version === locationVersion) status = (error as Error).message; }
		finally { if (version === locationVersion) { locating = false; scheduleRead(); prefetchNewer(); } }
	}
	async function latestMessages({ refresh = false, animate = false } = {}) {
		if (loadingNewer) return;
		stopTimelineScroll();
		const version = ++locationVersion; loadingNewer = true; locating = true;
		let replacedWindow = false;
		try {
			if (refresh || hasNewer || connection !== "connected" || !socket?.connected) {
				const result = await api<ChatHistory>("/messages");
				if (!alive || version !== locationVersion) return;
				const latest = result.messages.filter((message) => !removedMessageIds.has(message.id) && !blockedIds.includes(message.author.id));
				const first = latest[0];
				const overlaps = animate && first && messages.some(message => message.id === first.id);
				replacedWindow = !overlaps;
				messages = overlaps ? [...messages.filter(message => message.id < first.id), ...latest] : latest;
				pinnedMessage = result.pinnedMessage ?? null;
				matrixPins = result.matrixPins ?? [];
				hasMore = overlaps ? hasMore : result.hasMore; hasNewer = false;
				if (replacedWindow) {
					listOffset = Math.max(0, rowOffsets.layout.heightBefore(timelineMessages.length) - viewportHeight);
				}
			}
			await tick();
			if (!alive || version !== locationVersion) return;
			if (animate) nearBottom = false;
			locating = false; clearTimeout(highlightTimer); highlightedId = null;
			flushComposerLayout?.();
			await scrollToLatest(version, { replacedWindow, instant: !animate });
		} catch (error) { if (alive && version === locationVersion) status = (error as Error).message; }
		finally { if (version === locationVersion) locating = false; loadingNewer = false; }
	}
	function syncThreadCount(message: ChatMessage) {
		const count = message.threadReplyCount;
		const root = messages.find(item => item.id === message.threadRootId);
		if (!root || count === undefined) return;
		const participants = message.threadParticipants ?? [];
		const previous = root.threadParticipants ?? [];
		if (root.threadCount === count && participants.length === previous.length && participants.every((person, index) =>
			person.id === previous[index].id && person.avatar === previous[index].avatar && person.nick === previous[index].nick)) return;
		messages = messages.map(item => item.id === root.id ? { ...item, threadCount: count, threadParticipants: participants } : item);
	}
	function receiveUpdate(message: ChatMessage) {
		if (message.deleted) quotePreviews.set(message.id, { deleted: true });
		else quotePreviews.delete(message.id);
		latestThreadMessage = message;
		matrixPins = matrixPins.map(pin => pin.id === message.id ? preservePinAnswers(message, pin) : pin).filter(pin => !pin.deleted && !pin.removed);
		if (message.inThread || message.threadRootId) syncThreadCount(message);
		if (message.removed) { receiveRemovals([message.id]); return; }
		if (message.inThread || message.threadRootId) {
			if (messages.some(item => item.id === message.id)) messages = messages.filter(item => item.id !== message.id);
		} else messages = messages.map((item) => item.id === message.id
			? message.poll && item.poll?.myAnswers ? { ...message, poll: { ...message.poll, myAnswers: item.poll.myAnswers } } : message
			: item);
		if (pinnedMessage?.id === message.id) pinnedMessage = message.deleted ? null : preservePinAnswers(message, pinnedMessage);
		if (replyTo?.id === message.id) replyTo = message.deleted ? null : message;
		if (message.deleted && message.id > lastReadSent) void refreshReading();
		if (message.deleted) { if (replyTo?.id === message.id) replyTo = null; if (previewMessage?.id === message.id) imageDialog?.close(); if (menuMessage?.id === message.id) closeMessageMenu(); }
	}
	function preservePinAnswers(pin: ChatMessage, previous?: ChatMessage) {
		const myAnswers = pin.poll?.myAnswers ?? previous?.poll?.myAnswers;
		return pin.poll && myAnswers ? { ...pin, poll: { ...pin.poll, myAnswers } } : pin;
	}
	function receive(message: ChatMessage) {
		const wasPending = message.author.id === user?.id && outbox.some(part => part.id === message.clientId);
		confirmSentMessage(message);
		latestThreadMessage = message;
		if (message.inThread || message.threadRootId) {
			syncThreadCount(message);
			receivedLiveIds.add(message.id);
			return;
		}
		if (blockedIds.includes(message.author.id)) return;
		if (message.removed || removedMessageIds.has(message.id)) { receiveRemovals([message.id]); return; }
		// The live stream normally appends in id order. Reconnects and edits
		// can still deliver older ids, which go through the ordered merge below.
		const append = !messages.length || message.id > messages[messages.length - 1].id;
		const existsInFeed = !append && messages.some((item) => item.id === message.id);
		const existing = existsInFeed || receivedLiveIds.has(message.id);
		if (existsInFeed && message.clientId && message.author.id === user?.id && !message.deleted) return;
		const mentioned = user ? isMentioned(message, user.id) : false;
		receivedLiveIds.add(message.id);
		if (message.deleted) { receiveUpdate(message); return; }
		if (!existing && !message.deleted && reading && user && message.author.id !== user.id && message.id > reading.lastReadId) {
			reading = { ...reading, unreadCount: reading.unreadCount + 1, firstUnreadId: reading.firstUnreadId ?? message.id, mentionCount: reading.mentionCount + (mentioned ? 1 : 0), firstMentionId: reading.firstMentionId ?? (mentioned ? message.id : null) };
		}
		if (!existing && !message.deleted && user && message.author.id !== user.id && connection === "connected" && !isChatQuiet(preferences)) {
			if (message.poke ? message.poke.id === user.id && preferences.pokeSound : preferences.messageSound) playChatSound(Boolean(message.poke));
		}
		if (!existing && !message.deleted && user && message.author.id !== user.id) notifyBrowserMessage(message);
		if (!existing && message.poke) {
			clearTimeout(shakeTimer); shakenId = message.poke.id;
			shakeTimer = setTimeout(() => shakenId = "", 700);
		}
		if (!existing && mentioned) status = mentionNotice(message);
		if (hasNewer && !existsInFeed) {
			deferredLiveRevision += 1;
			if (!existing) unread += 1;
			return;
		}
		if (append && !existing && !wasPending && !loading && !locating && nearBottom && !threadId && !pinsOpen) {
			const key = chatMessageKey(message);
			arrivingRows.add(key);
			void tick().then(() => arrivingRows.delete(key));
		}
		messages = append
			? [...messages, message]
			: [...messages.filter((item) => item.id !== message.id), message].sort((a, b) => a.id - b.id);
		if (nearBottom || (message.author.id === user?.id && !wasPending)) void bottom();
		else if (!existing && !wasPending) unread += 1;
	}
	function isMentioned(message: ChatMessage, personId: string) {
		return message.author.id !== personId && (message.mentionAll || message.mentions?.includes(personId));
	}
	function mentionNotice(message: ChatMessage) {
		return `${message.author.nick} ${message.mentionAll ? "提到了全员" : "提到了你"}`;
	}
	function notifyBrowserMessage(message: ChatMessage) {
		if (!preferences.browserNotifications || !user || document.visibilityState === "visible" || typeof Notification === "undefined" || Notification.permission !== "granted" || isChatQuiet(preferences)) return;
		const replied = message.replyToAuthorId === user.id || (!message.replyToAuthorId && Boolean(message.replyTo && messages.some((item) => item.id === message.replyTo && item.author.id === user.id)));
		const mentioned = isMentioned(message, user.id);
		if (!mentioned && !replied) return;
		const title = mentioned ? mentionNotice(message) : `${message.author.nick} 回复了你`;
		const body = messageExcerpt(message);
		try {
			const notification = new Notification(title, { body, tag: `tingyu-chat-${message.id}` });
			notification.onclick = () => { window.focus(); void locateMessage(message.id); notification.close(); };
		} catch { /* 浏览器通知失败不应影响聊天收发。 */ }
	}
	function receiveProfile(person: ChatUser & { bio?: string }) {
		if (deletedUserIds.has(person.id)) return;
		for (const [id, preview] of quotePreviews) {
			if (preview && typeof preview === "object" && "authorId" in preview && preview.authorId === person.id && preview.nick !== person.nick) {
				quotePreviews.set(id, { ...preview, nick: person.nick });
			}
		}
		if (user?.id === person.id) {
			user = { ...user, ...person };
			if (person.bio !== undefined) selfBio = person.bio;
		}
		people = people.map((item) => item.id === person.id ? { ...item, ...person } : item);
		seats = seats.map((item) => item.id === person.id ? { ...item, ...person } : item);
		recentRosterMembers = recentRosterMembers.map((item) => item.id === person.id ? { ...item, ...person } : item);
		matrixMembers = matrixMembers.map((item) => item.id === person.id ? { ...item, ...person } : item);
		messages = messages.map((message) => message.author.id === person.id ? { ...message, author: { ...message.author, ...person } } : message);
		if (replyTo?.author.id === person.id) replyTo = { ...replyTo, author: { ...replyTo.author, ...person } };
		if (previewMessage?.author.id === person.id) previewMessage = { ...previewMessage, author: { ...previewMessage.author, ...person } };
		if (menuPerson?.id === person.id) menuPerson = { ...menuPerson, ...person };
		if (mentionTargets.has(person.id)) mentionTargets.set(person.id, person);
	}
	function receiveDeletions(ids: number[]) {
		if (ids.length) summaryRevision += 1;
		for (const id of ids) quotePreviews.set(id, { deleted: true });
		const removed = new Set(ids);
		messages = messages.map((message) => removed.has(message.id) ? { ...message, text: "", deleted: true, deletedOrigin: "local", image: null, voice: null, poke: null, mentions: [] } : message);
		matrixPins = matrixPins.filter(pin => !removed.has(pin.id));
		if (pinnedMessage && removed.has(pinnedMessage.id)) pinnedMessage = null;
		if (replyTo && removed.has(replyTo.id)) replyTo = null;
		if (previewMessage && removed.has(previewMessage.id)) imageDialog?.close();
		if (menuMessage && removed.has(menuMessage.id)) closeMessageMenu();
		if (ids.some((id) => id > lastReadSent)) void refreshReading();
	}
	function receiveRemovals(ids: number[]) {
		for (const id of ids) removedMessageIds.add(id);
		receiveDeletions(ids);
		for (const id of ids) quotePreviews.set(id, null);
		const removed = new Set(ids);
		messages = messages.filter((message) => !removed.has(message.id));
	}
	function receiveUserDeletion(result: ChatUserDeletion) {
		receiveRemovals(result.removedIds);
		if (deletedUserIds.has(result.id)) return;
		deletedUserIds.add(result.id);
		const removed = new Set(result.removedIds);
		messages = messages.filter((message) => message.author.id !== result.id && message.poke?.id !== result.id).map((message) => ({ ...message, replyTo: message.replyTo && removed.has(message.replyTo) ? null : message.replyTo, mentions: message.mentions?.filter((id) => id !== result.id) }));
		people = people.filter((person) => person.id !== result.id);
		matrixMembers = matrixMembers.filter((person) => person.id !== result.id);
		seats = seats.filter((person) => person.id !== result.id);
		recentRosterMembers = recentRosterMembers.filter((person) => person.id !== result.id);
		mentionTargets.delete(result.id);
		if (profilePersonId === result.id) profilePersonId = null;
		if (menuPerson?.id === result.id) closeAvatarMenu();
		if (menuMessage?.author.id === result.id) closeMessageMenu();
		if (user?.id === result.id) {
			draftReady = false; clearTimeout(draftTimer);
			void persistDraft(result.id, { draft: "", queued: [], outbox: [], replyToId: null, updatedAt: Date.now() });
			draftOwner = ""; user = null; draft = ""; replyTo = null;
			for (const part of queued) if ((part.kind === "image" || part.kind === "voice") && part.preview) URL.revokeObjectURL(part.preview);
			for (const part of outbox) revokePartPreview(part);
			outbox = [];
			queued = []; status = "当前茶室身份已被站长删除，请重新进入茶室";
		}
		window.dispatchEvent(new CustomEvent("tingyu:member-deleted", { detail: result }));
	}
	function ask<T>(event: string, payload: object): Promise<Reply<T>> {
		return new Promise((resolve, reject) => {
			if (!socket?.connected) return reject(new Error("连接已断开，请等待重连后再试"));
			socket.timeout(20000).emit(event, payload, (error: Error | null, result: Reply<T>) => {
				if (error) reject(new Error("暂未收到确认，请重试；同一条消息不会重复发送"));
				else if (!result?.ok) reject(Object.assign(new Error(result?.error || "操作失败，请重试"), { retryAfterMs: result?.retryAfterMs, status: result?.status }));
				else resolve(result);
			});
		});
	}
	function confirmSentMessage(message: ChatMessage) {
		if (!message.clientId || message.author.id !== user?.id) return;
		const pending = sendConfirmations.get(message.clientId);
		if (pending?.authorId === message.author.id) pending.resolve(message);
		const delivery = outbox.find(part => part.id === message.clientId);
		if (!delivery) return;
		if (delivery.threadRootId === null) {
			// The acknowledgement time can cross a group boundary while the bubble is on screen.
			const pendingRow = timelineMessages.find(item => item.delivery?.id === delivery.id);
			if (pendingRow) submittedTimes.set(message.id, pendingRow.createdAt);
		}
		if (menuDeliveryId === delivery.id) closeMessageMenu();
		revokePartPreview(delivery);
		outbox = outbox.filter(part => part.id !== delivery.id);
		void persistDraft();
	}
	async function submitMessage(payload: object & { clientId?: unknown }): Promise<ChatMessage> {
		const clientId = payload.clientId;
		const authorId = user?.id;
		if (typeof clientId !== "string" || !authorId) throw new Error("请重新进入茶室后再发送");
		const broadcast = new Promise<ChatMessage>(resolve => sendConfirmations.set(clientId, { authorId, resolve }));
		try {
			const acknowledgement = ask<{ message: ChatMessage }>("chat:send", payload).then(result => result.message);
			return await Promise.race([broadcast, acknowledgement]);
		} finally { sendConfirmations.delete(clientId); }
	}
	function connect() {
		socket?.disconnect();
		connection = "loading";
		let finishInitialSync: () => void = () => {};
		const initialSync = new Promise<void>((resolve) => { finishInitialSync = resolve; });
		const current = io({ path: `${config.apiBase}/socket.io`, withCredentials: true, autoConnect: false, reconnectionDelayMax: 5000, transports: ["websocket", "polling"], tryAllTransports: true });
		socket = current;
		current.on("connect", async () => {
			try {
				const previousLocationVersion = locationVersion;
				const previousAnchor = !nearBottom && feed ? [...feed.querySelectorAll<HTMLElement>("[data-message-id]")].find((element) => element.getBoundingClientRect().bottom > feed.getBoundingClientRect().top + 48)?.dataset.messageId : undefined;
				const result = await ask<ChatHistory & { user: ChatUser; progress?: ChatProgress; users: ChatUser[]; blockedIds?: string[]; preferences?: ChatPreferences; settings?: RoomSettings; reading: ChatReadingPosition; serverNow: number }>("chat:sync", {});
				if (!alive || socket !== current) return;
				user = result.user;
				pollSelections.clear();
				selfProgress = result.progress ?? null;
				blockedIds = result.blockedIds || [];
				messages = result.messages.filter((message) => !removedMessageIds.has(message.id)); pinnedMessage = result.pinnedMessage ?? null; matrixPins = result.matrixPins ?? []; hasMore = result.hasMore; people = result.users;
				for (const message of messages) confirmSentMessage(message);
				seats = result.seats ?? result.users.map((person) => ({ ...person, online: true })).sort((left, right) => Number(right.kind === "admin") - Number(left.kind === "admin"));
				preferences = { ...defaultChatPreferences, ...result.preferences }; roomSettings = { ...roomSettings, ...result.settings }; roomSettingsLoaded = true;
				serverOffset = result.serverNow - Date.now(); clock = result.serverNow;
				connection = "connected"; status = ""; reading = result.reading; lastReadSent = result.reading.lastReadId; hasNewer = false;
				const enteringRoom = syncedReader !== result.user.id;
				if (enteringRoom) {
					// Keep the arrival counts after the latest visible message is marked read.
					entryReading = result.reading.unreadCount ? result.reading : null;
					readDividerId = result.reading.firstUnreadId;
				}
				await tick();
				if (!alive || socket !== current) return;
				syncedReader = result.user.id;
				flushComposerLayout?.();
				if (previousLocationVersion !== locationVersion || (loadingNewer && !enteringRoom)) return;
				if (enteringRoom) await scrollToLatest(previousLocationVersion, { instant: true });
				else if (previousAnchor) await locateMessage(Number(previousAnchor));
				else await bottom();
			} catch (error) { if (alive) { status = (error as Error).message; connection = "offline"; } }
			finally { finishInitialSync(); }
		});
		current.on("chat:message", receive);
		current.on("chat:matrix-pins", (pins: (ChatMessage | null)[]) => {
			const previous = new Map(matrixPins.map(pin => [pin.id, pin]));
			matrixPins = pins.flatMap(pin => pin && !removedMessageIds.has(pin.id) ? [preservePinAnswers(pin, previous.get(pin.id))] : []);
		});
		current.on("chat:matrix-link", ({ id, url }: { id: number; url: string }) => {
			const message = messages.find(item => item.id === id) || (latestThreadMessage?.id === id ? latestThreadMessage : null);
			if (message) receiveUpdate({ ...message, matrixURL: url });
			if (menuMessage?.id === id) menuMessage = { ...menuMessage, matrixURL: url };
		});
		current.on("chat:typing", (people: { id: string; nick: string }[]) => { typingPeople = people; });
		current.on("chat:message-updated", receiveUpdate);
		current.on("chat:poll-choice", ({ id, answers }: { id: number; answers: string[] }) => pollSelections.set(id, answers));
		current.on("chat:reading", (value: ChatReadingPosition) => { if (value.lastReadId >= lastReadSent) { reading = value; lastReadSent = value.lastReadId; } });
		current.on("chat:receipts", () => { receiptRevision += 1; scheduleReceiptCounts(); });
		current.on("chat:profile", receiveProfile);
		current.on("chat:activity", (progress: ChatProgress) => {
			if (alive && socket === current && user) selfProgress = progress;
		});
		current.on("chat:member-deleted", receiveUserDeletion);
		current.on("chat:messages-deleted", receiveDeletions);
		current.on("chat:messages-removed", receiveRemovals);
		current.on("chat:presence", (users: ChatUser[]) => { people = users; });
		current.on("chat:seats", (users: ChatSeat[]) => { seats = users; });
		current.on("chat:notice", (notice: string) => { status = notice; });
		current.on("chat:xiaoai-cooldown", ({ retryAfterMs }: { retryAfterMs: number }) => showXiaoaiCooldown(retryAfterMs));
		current.on("chat:preferences", (value: ChatPreferences) => preferences = { ...defaultChatPreferences, ...value });
		current.on("chat:blocks", (value) => { receiveBlocks(value); window.dispatchEvent(new CustomEvent("tingyu:blocks", { detail: value })); });
		current.on("chat:settings", (value: RoomSettings) => { roomSettings = { ...roomSettings, ...value }; roomSettingsLoaded = true; });
		current.on("chat:pinned", (value: { message: ChatMessage }) => {
			if (!blockedIds.includes(value.message.author.id)) pinnedMessage = preservePinAnswers(value.message, matrixPins.find(pin => pin.id === value.message.id));
		});
		current.on("chat:unpinned", () => { pinnedMessage = null; });
		current.on("disconnect", (reason: string) => {
			finishInitialSync();
			if (!alive || socket !== current) return;
			connection = "offline";
			if (reason === "io server disconnect") { user = null; people = []; seats = []; status ||= "会话已结束，请重新进入茶室"; }
		});
		current.on("connect_error", (error: Error) => { connection = "offline"; status = error.message === "xhr poll error" ? "连接暂时中断，正在尝试重连…" : error.message; finishInitialSync(); });
		current.connect();
		return initialSync;
	}
	async function enterAccount(profile: WalineProfile) {
		const result = await api<{ user: ChatUser; progress?: ChatProgress }>("/waline", { token: profile.token });
		if (!alive) return;
		user = result.user; selfProgress = result.progress ?? null; await restoreDraft(user.id); identityDialog?.close(); await connect();
	}
	async function joinGuest() {
		entering = true; identityError = "";
		try {
			const result = await api<{ user: ChatUser; progress?: ChatProgress }>("/guest", { nick, email, website });
			if (!alive) return;
			user = result.user;
			selfProgress = result.progress ?? null;
			await restoreDraft(user.id);
			try {
				localStorage.setItem("TINGYU_GUEST_META", JSON.stringify({ nick: result.user.nick, mail: email.trim().toLowerCase(), link: result.user.website || "" }));
			} catch { /* The HttpOnly session still works without local storage. */ }
			identityDialog.close(); connect();
		} catch (error) { identityError = (error as Error).message; }
		finally { entering = false; }
	}
	async function useSavedAccount() {
		if (!cachedAccount) return;
		entering = true; identityError = "";
		try { await enterAccount(cachedAccount); }
		catch (error) { identityError = (error as Error).message; cachedAccount = null; }
		finally { entering = false; }
	}
	function openWaline() {
		stopPopup?.(); identityError = "";
		const origin = new URL(walineURL).origin;
		const popup = window.open(`${walineURL.replace(/\/$/u, "")}/ui/login?lng=zh-CN`, "rainzt-waline-login", "popup,width=1024,height=680");
		if (!popup) { identityError = "登录窗口被浏览器拦截，请允许打开后重试"; return; }
		entering = true;
		const started = Date.now();
		let received = false;
		const cleanup = () => { clearInterval(timer); window.removeEventListener("message", receiveLogin); entering = false; stopPopup = undefined; };
		const receiveLogin = async (event: MessageEvent) => {
			if (event.origin !== origin || event.source !== popup || event.data?.type !== "userInfo") return;
			const profile = event.data.data;
			if (!profile || typeof profile.token !== "string" || typeof profile.display_name !== "string" || received) return;
			received = true;
			try {
				await enterAccount(profile);
				try {
					const store = profile.remember ? localStorage : sessionStorage;
					store.setItem("WALINE_USER", JSON.stringify(profile));
					(profile.remember ? sessionStorage : localStorage).removeItem("WALINE_USER");
				} catch { /* Account verification succeeded independently of storage. */ }
				cachedAccount = profile; popup.close();
			} catch (error) { identityError = (error as Error).message; }
			finally { cleanup(); }
		};
		const timer = window.setInterval(() => {
			if (received) return;
			if (popup.closed || Date.now() - started > 180000) { cleanup(); if (!popup.closed) identityError = "登录等待已结束，可以重新打开登录窗口"; }
		}, 500);
		window.addEventListener("message", receiveLogin);
		stopPopup = cleanup;
	}
	async function initialize() {
		loading = true; status = "";
		try {
			const [history, session, room] = await Promise.all([
				api<ChatHistory>("/messages", undefined, 12000),
				api<{ user: ChatUser | null; progress?: ChatProgress | null; blockedIds?: string[]; mentionEmailEnabled?: boolean; preferences?: ChatPreferences }>("/session", undefined, 12000),
				api<{ settings: RoomSettings }>("/settings", undefined, 12000),
			]);
			if (!alive) return;
			blockedIds = session.blockedIds || [];
			const blocked = new Set(blockedIds);
			messages = history.messages.filter((message) => !removedMessageIds.has(message.id) && !blocked.has(message.author.id));
			matrixPins = history.matrixPins ?? []; pinnedMessage = history.pinnedMessage ?? null; hasMore = history.hasMore; user = session.user;
			selfProgress = session.progress ?? null;
			seats = history.seats ?? [];
			mentionEmailEnabled = session.mentionEmailEnabled ?? false;
			preferences = { ...defaultChatPreferences, ...session.preferences }; roomSettings = { ...roomSettings, ...room.settings }; roomSettingsLoaded = true;
			if (user) { await restoreDraft(user.id); await connect(); }
			else if (cachedAccount) {
				try { await enterAccount(cachedAccount); }
				catch { connection = "browsing"; cachedAccount = null; }
			} else connection = "browsing";
		} catch (error) { if (alive) { connection = "offline"; status = (error as Error).message; } }
		finally {
			// Keep the transcript hidden until its real content and composer have been positioned.
			await tick();
			if (alive) {
				flushComposerLayout?.();
				const linkedId = linkedMessageId(location.hash);
				if (linkedId) await locateMessage(linkedId);
				else if (!syncedReader || nearBottom) await bottom();
				loading = false;
				scheduleRead();
			}
		}
	}
	async function older() {
		if (!feed || !messages.length || !hasMore || loadingOlder) return;
		olderLoadFailed = false;
		loadingOlder = true; status = "";
		const version = locationVersion;
		const before = messages[0].id;
		try {
			const result = await api<ChatHistory>(`/messages?before=${before}`, undefined, 12000);
			if (!alive || version !== locationVersion || threadId || messages[0]?.id !== before) return;
			const prepended = result.messages.filter((item) => item.id < before && !removedMessageIds.has(item.id) && !blockedIds.includes(item.author.id));
			const anchor = visibleRowAnchor();
			restoringOlderAnchor = true;
			messages = [...prepended, ...messages];
			hasMore = result.hasMore && messages[0].id < before;
			// Keep the same rows mounted while Svelte applies the new spacer.
			listOffset += rowOffsets.layout.heightBefore(prepended.length);
			await tick();
			if (!alive || version !== locationVersion) return;
			restoreRowAnchor(anchor);
			updateMessageViewport();
		} catch {
			if (alive && version === locationVersion) olderLoadFailed = true;
		} finally {
			restoringOlderAnchor = false;
			loadingOlder = false;
			if (alive && version === locationVersion) {
				prefetchOlder();
				prefetchNewer();
			}
		}
	}
	async function loadForward() {
		const lastId = messages.at(-1)?.id;
		if (!alive || !feed || lastId === undefined || !hasNewer || threadId || pinsOpen || loading || startupPending || locating || scrollingTimeline || loadingOlder || loadingNewer || loadingForward) return;
		loadingForward = true;
		forwardLoadFailed = false;
		const version = locationVersion;
		const isCurrent = () => alive && version === locationVersion && !threadId && !pinsOpen && hasNewer;
		let after = lastId;
		try {
			while (isCurrent()) {
				const liveRevision = deferredLiveRevision;
				const result = await api<Pick<ChatHistory, "messages" | "hasNewer">>(`/messages?after=${after}`, undefined, 12000);
				if (!isCurrent()) return;
				const nextId = result.messages.at(-1)?.id ?? after;
				const appended = result.messages.filter(message => message.id > after && !removedMessageIds.has(message.id) && !blockedIds.includes(message.author.id));
				const more = (Boolean(result.hasNewer) && nextId > after) || deferredLiveRevision !== liveRevision;
				if (appended.length || !more) {
					messages = [...messages, ...appended];
					hasNewer = more;
					await tick();
					if (alive && version === locationVersion && !threadId && !pinsOpen) feedScrolled();
					return;
				}
				// A full page can be filtered out locally. Advance using the server cursor.
				after = nextId;
			}
		} catch {
			if (isCurrent()) forwardLoadFailed = true;
		} finally {
			loadingForward = false;
			if (alive) prefetchNewer();
		}
	}
	function send(sticker?: string) {
		if (editing || loggingOut) return;
		if (!user) { openIdentity(); return; }
		if (!canSpeak) { status = speakNotice; return; }
		if (!draftReady || (!sticker && preparing)) return;
		const text = draft.trim();
		const parts: QueuedPart[] = sticker ? [{ id: crypto.randomUUID(), kind: "sticker", token: sticker }] : queued.filter(part => part.kind !== "text" || part.text.trim());
		if (!sticker && text) parts.push({ id: crypto.randomUUID(), kind: "text", text });
		if (!parts.length) return;
		const authorId = user.id;
		const now = Date.now();
		const lastMessage = messages.at(-1);
		outbox = [...outbox, ...parts.map((part, index): Delivery => ({
			...part,
			threadRootId: threadId,
			replyToId: index === 0 ? replyTo?.id ?? null : null,
			mentions: part.kind === "text" ? resolveMentionIds(part.text.trim(), mentionPeople, [...mentionTargets.values()], authorId) : [],
			createdAt: Math.max(now + serverOffset, lastMessage ? timelineTime(lastMessage) : 0),
			attempts: 0,
			retryAt: now,
		}))];
		if (!sticker) { draft = ""; queued = []; mentionTargets.clear(); }
		replyTo = null; mentionQuery = null; status = ""; showEmojis = false;
		editor?.focus({ preventScroll: true });
		void persistDraft();
		if (!threadId) { if (hasNewer) void latestMessages(); else void bottom(); }
		void drainOutbox();
	}
	function retryDelivery(id: string) {
		if (deletingDeliveries.has(id)) return;
		outbox = outbox.map(part => part.id === id && part.retryAt === null ? { ...part, attempts: 0, retryAt: Date.now(), sendError: undefined } : part);
		void persistDraft();
		void drainOutbox();
	}
	async function deleteDelivery(id: string) {
		closeMessageMenu();
		const part = outbox.find(item => item.id === id);
		if (!part || deletingDeliveries.has(id)) return;
		deletingDeliveries.add(id);
		if (activeDelivery?.id === id) activeDelivery.controller.abort();
		clearTimeout(draftTimer);
		void persistDraft().then(() => {
			revokePartPreview(part);
			outbox = outbox.filter(item => item.id !== id);
			deletingDeliveries.delete(id);
		});
		if (!part.attempts) return;
		const owner = user?.id;
		try {
			const { message } = await ask<{ message: ChatMessage | null }>("chat:cancel-send", { clientId: id });
			if (message && user?.id === owner) {
				if (!receivedLiveIds.has(message.id)) receive(message);
				status = "消息已送达，可以撤回";
			}
		} catch {
			if (user?.id === owner) status = "已停止重试，暂无法确认服务器是否已收到";
		}
	}
	async function drainOutbox() {
		const authorId = user?.id;
		if (drainingOutbox || !authorId || !draftReady) return;
		drainingOutbox = true;
		try {
			while (alive && !loggingOut && user?.id === authorId && connection !== "loading") {
				const now = Date.now();
				const part = outbox.find(item => !deletingDeliveries.has(item.id) && item.retryAt !== null && item.retryAt <= now);
				if (!part) break;
				const attempts = part.attempts + 1;
				outbox = outbox.map(item => item.id === part.id ? { ...item, attempts, retryAt: now + SEND_RETRY_DELAY } : item);
				const saved = persistDraft();
				const controller = new AbortController();
				activeDelivery = { id: part.id, controller };
				const signal = AbortSignal.any([requests.signal, controller.signal]);
				try {
					if (connection !== "connected" || !socket?.connected) throw new Error("连接已断开");
					if (part.kind === "image" || part.kind === "voice" || part.kind === "file") await saved;
					signal.throwIfAborted();
					const content = await deliveryPayload(part, signal);
					if (signal.aborted || !alive || user?.id !== authorId || !outbox.some(item => item.id === part.id)) continue;
					const message = await submitMessage({ ...content, clientId: part.id, replyTo: part.replyToId, threadRootId: part.threadRootId });
					if (user?.id !== authorId) continue;
					if (receivedLiveIds.has(message.id)) confirmSentMessage(message);
					else receive(message);
				} catch (error) {
					if (signal.aborted || user?.id !== authorId || !outbox.some(item => item.id === part.id)) continue;
					const failure = error as Error & { retryAfterMs?: number };
					const retryAt = attempts < SEND_ATTEMPTS ? Date.now() + Math.max(SEND_RETRY_DELAY, failure.retryAfterMs ?? 0) : null;
					outbox = outbox.map(item => item.id === part.id ? { ...item, retryAt, sendError: failure.message } : item);
					void persistDraft();
				} finally { activeDelivery = undefined; }
			}
		} finally { drainingOutbox = false; }
	}
	async function deliveryPayload(part: Delivery, signal: AbortSignal) {
		if (part.kind === "text") return { text: part.text.trim(), mentions: part.mentions };
		if (part.kind === "sticker") return { sticker: part.token };
		if (part.kind === "file") {
			const params = new URLSearchParams({ name: part.file.name, clientId: part.id });
			const response = await fetch(`${config.apiBase}/files/upload/?${params}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: part.file, credentials: "same-origin", signal });
			const upload = await response.json().catch(() => null);
			if (!response.ok || !upload) throw new Error(upload?.error || (response.status === 413 ? "单个文件最大 20 MB" : "文件上传失败，请重试"));
			return { fileId: upload.fileId };
		}
		const endpoint = part.kind === "voice" ? "voices" : "images";
		let uploadedId = part.uploadedId;
		if (!uploadedId) {
			if (!part.blob) throw new Error("附件内容不存在");
			const response = await fetch(`${config.apiBase}/${endpoint}/`, { method: "POST", headers: { "Content-Type": part.blob.type }, body: part.blob, credentials: "same-origin", signal });
			const upload = await response.json();
			if (!response.ok) throw new Error(upload.error || "附件上传失败，请重试");
			uploadedId = (part.kind === "voice" ? upload.voice.id : upload.image.id) as string;
			outbox = outbox.map(item => item.id === part.id && (item.kind === "voice" || item.kind === "image") ? { ...item, uploadedId } : item);
			void persistDraft();
		}
		return part.kind === "voice" ? { voiceId: uploadedId } : { imageId: uploadedId };
	}
	function restorePartPreview(part: ChatDraftPart): QueuedPart {
		const preview = (part.kind === "image" || part.kind === "voice") && part.blob ? URL.createObjectURL(part.blob) : undefined;
		if (preview) previewURLs.add(preview);
		return { ...part, preview };
	}
	function revokePartPreview(part: QueuedPart) {
		if (!part.preview) return;
		URL.revokeObjectURL(part.preview); previewURLs.delete(part.preview);
	}
	function removeQueued(id: string) {
		const part = queued.find(item => item.id === id);
		if (part) revokePartPreview(part);
		queued = queued.filter(item => item.id !== id);
	}
	function editQueuedText(id: string, value: string) {
		queued = queued.map((part) => part.id === id && part.kind === "text" ? { ...part, text: value } : part);
	}
	async function prepareImage(id: string, file: File) {
		try {
			const blob = prepareChatImage(file, roomSettings.maxImageKB);
			if (!alive || !queued.some((item) => item.id === id)) return;
			const preview = URL.createObjectURL(blob); previewURLs.add(preview);
			queued = queued.map((item) => item.id === id && item.kind === "image" ? { ...item, blob, preview, state: "ready" } : item);
		} catch (error) { queued = queued.map((item) => item.id === id && item.kind === "image" ? { ...item, state: "failed", error: (error as Error).message } : item); }
	}
	function insertParts(parts: (ComposerPart | { kind: "file"; file: File })[]) {
		if (editing || !parts.length) return;
		if (!canSpeak) { status = speakNotice; return; }
		if (!roomSettings.imageUploads && parts.some((part) => part.kind === "image")) { status = "茶室暂时关闭了图片上传"; return; }
		const oversized = parts.find(part => part.kind === "file" && part.file.size > MAX_CHAT_FILE);
		if (oversized?.kind === "file") { status = `「${oversized.file.name}」超过 20 MB`; return; }
		if (parts.some(part => part.kind === "file" && !part.file.size)) { status = "请选择非空文件"; return; }
		status = "";
		mentionQuery = null;
		if (queued.filter((item) => item.kind === "image").length + parts.filter((part) => part.kind === "image").length > 9) { status = "一次最多选择 9 张图片，每张会单独发送"; return; }
		const start = editor?.selectionStart ?? draft.length;
		const end = editor?.selectionEnd ?? start;
		const prefix = draft.slice(0, start); const suffix = draft.slice(end);
		const inserted: QueuedPart[] = [];
		const addText = (value: string) => { for (let offset = 0; offset < value.length; offset += 1000) { const body = value.slice(offset, offset + 1000).trim(); if (body) inserted.push({ id: crypto.randomUUID(), kind: "text", text: body }); } };
		addText(prefix);
		for (const part of parts) {
			if (part.kind === "text") addText(part.text);
			else if (part.kind === "file") inserted.push({ id: crypto.randomUUID(), kind: "file", file: part.file });
			else inserted.push({ id: crypto.randomUUID(), kind: "image", file: part.file, state: "compressing" });
		}
		queued = [...queued, ...inserted]; draft = suffix;
		for (const part of inserted) if (part.kind === "image") void prepareImage(part.id, part.file);
		void tick().then(() => { editor?.focus(); editor?.setSelectionRange(0, 0); });
	}
	function paste(event: ClipboardEvent) {
		if (editing || !event.clipboardData) return;
		const parts = clipboardImageParts(event.clipboardData);
		if (!parts.length) return;
		event.preventDefault(); insertParts(parts);
	}
	function drop(event: DragEvent) {
		const files = Array.from(event.dataTransfer?.files || []);
		if (!files.length) return;
		event.preventDefault();
		if (editing) { editError = "保存或取消编辑后即可发送附件"; return; }
		insertParts(files.map((file) => ({ kind: file.type.startsWith("image/") ? "image" : "file", file })));
	}
	function insertEmoji(token: string) {
		if (!editing && isDirectChatSticker(token)) { send(token); return; }
		const value = composerText();
		const start = editor?.selectionStart ?? value.length; const end = editor?.selectionEnd ?? start;
		if (value.length - (end - start) + token.length > 1000) return;
		setComposerText(value.slice(0, start) + token + value.slice(end)); showEmojis = false; mentionQuery = null;
		void tick().then(() => { editor?.focus(); editor?.setSelectionRange(start + token.length, start + token.length); });
	}
	function closeAvatarMenu() { avatarMenu?.hidePopover(); menuPerson = null; }
	function closeMessageMenu() { messageMenu?.hidePopover(); menuMessage = null; menuDeliveryId = null; }
	function canRetract(message: ChatMessage) { return message.author.id === user?.id && !message.deleted && !message.poke && clock - message.createdAt <= 120000; }
	function canEdit(message: ChatMessage) {
		if (message.poll || message.share) return false;
		return canSpeak && !editing && message.author.id === user?.id && !message.deleted && !message.poke && !message.image && !message.voice && !message.file
			&& (Boolean(message.editedAt) || !emojiMap.has(message.text.trim()) && !isDirectChatSticker(message.text));
	}
	function openEdit(message: ChatMessage) {
		if (!canEdit(message)) return;
		closeMessageMenu();
		if (editor) draftSelection = [editor.selectionStart, editor.selectionEnd];
		editing = message; editText = message.text; editError = "";
		mentionQuery = null; showEmojis = false;
		void tick().then(() => { editor?.focus(); editor?.setSelectionRange(editText.length, editText.length); });
	}
	function resetEdit() {
		editing = null; editText = ""; editError = ""; mentionQuery = null; showEmojis = false;
		editMentionTargets.clear(); draftSelection = undefined;
	}
	function closeEdit() {
		const selection = draftSelection;
		resetEdit();
		void tick().then(() => { editor?.focus(); if (selection) editor?.setSelectionRange(...selection); });
	}
	async function saveEdit() {
		if (!editing || !user || editBusy || !editText.trim() || editText.trim() === editing.text) return;
		editBusy = true; editError = "";
		try {
			const mentions = resolveMentionIds(editText, mentionPeople, [...editMentionTargets.values()], user.id);
			const result = await ask<{ message: ChatMessage }>("chat:edit", { id: editing.id, editedAt: editing.editedAt, text: editText, mentions });
			receiveUpdate(result.message);
			closeEdit();
		} catch (error) { editError = (error as Error).message; }
		finally { editBusy = false; }
	}
	function submitComposer() { announceTyping(false); if (editing) void saveEdit(); else send(); }
	async function openMessageMenu(message: ChatTimelineMessage, x: number, y: number, view: "actions" | "reactions" = "actions") {
		const deliveryId = message.delivery?.id;
		if (message.deleted || message.poke || (deliveryId && (deletingDeliveries.has(deliveryId) || !outbox.some(part => part.id === deliveryId)))) return;
		closeAvatarMenu();
		menuDeliveryId = deliveryId ?? null;
		menuMessage = deliveryId ? null : message;
		menuAnchor = { x, y };
		await showMessageMenuView(view);
	}
	async function showMessageMenuView(view: "actions" | "reactions") {
		menuView = view;
		const { x, y } = menuAnchor;
		await tick();
		if (!menuMessage && !menuDeliveryId) return;
		if (!messageMenu.matches(":popover-open")) messageMenu.showPopover();
		const menuBounds = messageMenu.getBoundingClientRect();
		const maxX = Math.max(8, window.innerWidth - menuBounds.width - 8);
		const maxY = Math.max(8, window.innerHeight - menuBounds.height - 8);
		menuX = Math.min(Math.max(8, x), maxX);
		menuY = Math.min(Math.max(8, y), maxY);
		await tick();
		const target = view === "reactions" ? messageMenu.querySelector<HTMLButtonElement>(".reaction-choices button") : messageMenu;
		target?.focus({ preventScroll: true });
	}
	function openQuickReactions(message: ChatMessage, event: MouseEvent) {
		const bounds = (event.currentTarget as HTMLButtonElement).getBoundingClientRect();
		void openMessageMenu(message, bounds.left, bounds.bottom + 6, "reactions");
	}
	async function reactTo(message: ChatMessage, emoji: string) {
		if (!user) { closeMessageMenu(); openIdentity(); return; }
		if (actionBusy) return;
		actionBusy = true;
		const active = !message.reactions?.find((reaction) => reaction.emoji === emoji)?.actorIds.includes(user.id);
		try { const result = await ask<{ message: ChatMessage }>("chat:react", { id: message.id, emoji, active }); receiveUpdate(result.message); closeMessageMenu(); }
		catch (error) { status = (error as Error).message; }
		finally { actionBusy = false; }
	}
	async function retract(message: ChatMessage) {
		if (actionBusy) return;
		actionBusy = true;
		try { const result = await ask<{ message: ChatMessage }>("chat:retract", { id: message.id }); receiveUpdate(result.message); closeMessageMenu(); }
		catch (error) { status = (error as Error).message; }
		finally { actionBusy = false; }
	}
	async function pin(message: ChatMessage) {
		if (!canManage || actionBusy) return;
		actionBusy = true;
		try { const result = await ask<{ message: ChatMessage }>("chat:pin", { id: message.id }); pinnedMessage = result.message; closeMessageMenu(); status = "消息已置顶"; }
		catch (error) { status = (error as Error).message; }
		finally { actionBusy = false; }
	}
	async function unpin() {
		if (!canManage || actionBusy) return;
		actionBusy = true;
		try { await ask<{ messageId: number }>("chat:unpin", {}); pinnedMessage = null; closeMessageMenu(); status = "已取消置顶"; }
		catch (error) { status = (error as Error).message; }
		finally { actionBusy = false; }
	}
	function cancelHold() { clearTimeout(holdTimer); holdOrigin = undefined; }
	function startHold(event: PointerEvent) {
		cancelHold(); if (event.button !== 0 || !(event.target instanceof Element) || event.target.closest("button, a, textarea, input, [data-chat-user-id]")) return;
		const message = contextMessage(event.target);
		if (!message || message.deleted || message.poke) return;
		holdOrigin = { x: event.clientX, y: event.clientY };
		holdTimer = setTimeout(() => { ignoreClickUntil = Date.now() + 800; window.getSelection()?.removeAllRanges(); void openMessageMenu(message, event.clientX, event.clientY); }, 500);
	}
	function moveHold(event: PointerEvent) { if (holdOrigin && Math.hypot(event.clientX - holdOrigin.x, event.clientY - holdOrigin.y) > 10) cancelHold(); }
	function contextMessage(target: EventTarget | null): ChatTimelineMessage | undefined {
		if (!(target instanceof Element)) return;
		const deliveryId = target.closest<HTMLElement>("[data-delivery-id]")?.dataset.deliveryId;
		if (deliveryId) {
			const delivery = outbox.find(part => part.id === deliveryId);
			return delivery && user ? pendingChatMessage(delivery, user) : undefined;
		}
		const id = Number(target.closest<HTMLElement>("[data-message-id]")?.dataset.messageId);
		return messages.find(item => item.id === id);
	}
	async function contextMenu(event: MouseEvent) {
		event.preventDefault();
		const id = (event.target instanceof Element ? event.target.closest<HTMLElement>("[data-chat-user-id]") : null)?.dataset.chatUserId;
		const person = people.find((item) => item.id === id) || messages.find((item) => item.author.id === id)?.author;
		if (!person || person.id === user?.id) {
			closeAvatarMenu();
			const message = contextMessage(event.target);
			if (message) await openMessageMenu(message, event.clientX, event.clientY); else closeMessageMenu();
			return;
		}
		closeMessageMenu();
		menuPerson = person; menuX = Math.max(8, Math.min(event.clientX, window.innerWidth - 200)); menuY = Math.max(8, Math.min(event.clientY, window.innerHeight - 130));
		await tick(); avatarMenu.showPopover(); avatarMenu.querySelector<HTMLButtonElement>("button")?.focus();
	}
	function mention() {
		const person = menuPerson; closeAvatarMenu();
		if (!person) return;
		if (!user) { openIdentity(); return; }
		chooseMention(person, null);
	}
	function updateMention() {
		if (!editor || editor.selectionStart !== editor.selectionEnd) { mentionQuery = null; return; }
		const match = activeMention(composerText(), editor.selectionStart);
		mentionQuery = match ? { ...match, end: editor.selectionStart } : null;
		mentionIndex = 0;
		if (match) { showEmojis = false; void loadMoreMentionTargets(); }
	}
	async function loadMoreMentionTargets() {
		if (mentionDirectoryLoading || !mentionDirectoryHasMore) return;
		mentionDirectoryLoading = true;
		mentionDirectoryError = false;
		try {
			const response = await fetch(`${config.apiBase}/members/?scope=all&offset=${mentionDirectoryMembers.length}`, { credentials: "same-origin", signal: requests.signal });
			const result: ChatMemberPage & { error?: string } = await response.json();
			if (!response.ok) throw new Error(result.error || "暂时无法读取茶友名单");
			if (!alive || requests.signal.aborted) return;
			const known = new Set(mentionDirectoryMembers.map((person) => person.id));
			mentionDirectoryMembers = [...mentionDirectoryMembers, ...result.members.filter((person) => !known.has(person.id))];
			mentionDirectoryHasMore = result.hasMore;
		} catch {
			if (alive && !requests.signal.aborted) mentionDirectoryError = true;
		} finally {
			mentionDirectoryLoading = false;
		}
	}
	function mentionListScrolled(event: Event) {
		const list = event.currentTarget as HTMLUListElement;
		if (list.scrollTop + list.clientHeight >= list.scrollHeight - 48) void loadMoreMentionTargets();
	}
	function chooseMention(person: ChatUser, target = mentionQuery) {
		if (!canChooseMention(person)) return;
		const value = composerText();
		const start = target?.start ?? editor?.selectionStart ?? value.length;
		const end = target?.end ?? editor?.selectionEnd ?? start;
		const qualified = qualifiedMentionName(person);
		const duplicate = mentionPeople.some(candidate => candidate.id !== person.id && qualifiedMentionName(candidate) === qualified);
		const name = person.matrixUserId && (duplicate || mentionOwner(person)) ? person.matrixUserId.slice(1) : qualified;
		const token = `@${name} `;
		if (value.length - (end - start) + token.length > 1000) return;
		const targets = editing ? editMentionTargets : mentionTargets;
		for (const [id, previous] of targets) if (!person.matrixUserId && qualifiedMentionName(previous) === name) targets.delete(id);
		targets.set(person.id, person);
		setComposerText(value.slice(0, start) + token + value.slice(end));
		mentionQuery = null; showEmojis = false;
		void tick().then(() => { editor?.focus(); editor?.setSelectionRange(start + token.length, start + token.length); });
	}
	function chooseRoomMention() {
		if (!offerRoomMention || !mentionQuery) return;
		const { start, end } = mentionQuery;
		const value = composerText();
		const token = "@全员 ";
		if (value.length - (end - start) + token.length > 1000) return;
		setComposerText(value.slice(0, start) + token + value.slice(end));
		mentionQuery = null;
		showEmojis = false;
		void tick().then(() => { editor?.focus(); editor?.setSelectionRange(start + token.length, start + token.length); });
	}
	function mentionFromDirectory(person: ChatUser) {
		if (!person.source && person.matrixUserId && !mentionPeople.some(candidate => candidate.id === person.id && candidate.matrixUserId === person.matrixUserId)) {
			// A local Matrix identity may be shown for reference while mentions still use the local account.
			person = { ...person, matrixUserId: undefined };
		}
		if (memberDirectoryMode === "mention") { chooseMention(person, directoryMentionQuery); return; }
		if (editor) editor.setSelectionRange(composerText().length, composerText().length);
		chooseMention(person, null);
	}
	async function poke() {
		const person = menuPerson; closeAvatarMenu();
		if (!person || poking) return;
		if (!user) { openIdentity(); return; }
		if (pendingPoke?.id !== person.id) pendingPoke = { id: person.id, clientId: crypto.randomUUID() };
		poking = true; status = "";
		try { const result = await ask<{ message: ChatMessage }>("chat:poke", pendingPoke); receive(result.message); pendingPoke = undefined; }
		catch (error) {
			const wait = (error as Error & { retryAfterMs?: number }).retryAfterMs;
			if (typeof wait === "number" && Number.isFinite(wait) && wait > 0) showPokeCooldown(wait);
			else status = (error as Error).message;
		}
		finally { poking = false; }
	}
	function clearXiaoaiCooldown() {
		clearInterval(xiaoaiCooldownTimer);
		xiaoaiCooldownTimer = undefined;
		xiaoaiCooldownSeconds = null;
	}
	function showXiaoaiCooldown(wait: number) {
		clearXiaoaiCooldown();
		if (!Number.isFinite(wait) || wait <= 0) return;
		const until = Date.now() + wait;
		const update = () => {
			const seconds = Math.ceil((until - Date.now()) / 1000);
			if (seconds <= 0) clearXiaoaiCooldown();
			else xiaoaiCooldownSeconds = seconds;
		};
		xiaoaiCooldownTimer = setInterval(update, 250);
		update();
	}
	function clearPokeNotice() {
		clearInterval(pokeNoticeTimer); clearTimeout(pokeNoticeHideTimer);
		pokeNoticeTimer = undefined; pokeNoticeHideTimer = undefined; pokeCooldownSeconds = null;
	}
	function showPokeCooldown(wait: number) {
		clearPokeNotice(); status = "";
		const until = Date.now() + wait;
		const update = () => { pokeCooldownSeconds = Math.max(0, Math.ceil((until - Date.now()) / 1000)); };
		update(); pokeNoticeTimer = setInterval(update, 250);
		pokeNoticeHideTimer = setTimeout(clearPokeNotice, 5000);
	}
	function keydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (mentionQuery) {
			if (event.key === "Escape") { event.preventDefault(); mentionQuery = null; return; }
			if (mentionChoices.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
				event.preventDefault();
				const direction = event.key === "ArrowDown" ? 1 : -1;
				for (let step = 0; step < mentionChoices.length; step++) {
					const next = (mentionIndex + direction * (step + 1) + mentionChoices.length) % mentionChoices.length;
					if (canChooseMention(mentionChoices[next])) { mentionIndex = next; break; }
				}
				document.getElementById(`tea-mention-${mentionIndex}`)?.scrollIntoView({ block: "nearest" }); return;
			}
			if (mentionChoices.length && event.key === "Enter" && !event.shiftKey) { event.preventDefault(); if (canChooseMention(mentionChoices[mentionIndex])) chooseMention(mentionChoices[mentionIndex]); return; }
		}
		if (event.key === "Escape" && editing && !editBusy && !showEmojis) { event.preventDefault(); closeEdit(); return; }
		if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); submitComposer(); }
	}
	function quote(message: ChatMessage) { if (!user) { openIdentity(); return; } if (editing || !switchThread(null)) return; replyTo = message; editor?.focus(); }
	function confirmDeletion(id: number) {
		if (!canManage) return;
		closeMessageMenu();
		moderationError = "";
		moderation = id;
	}
	async function moderate() {
		if (moderation === null || moderating) return;
		moderating = true; moderationError = "";
		try { await ask("chat:delete", { id: moderation }); moderation = null; }
		catch (error) { moderationError = (error as Error).message; }
		finally { moderating = false; }
	}
	function acknowledgeAnnouncement() {
		readAnnouncement = roomSettings.announcement;
		try { localStorage.setItem("TINGYU_ANNOUNCEMENT_READ", readAnnouncement); } catch { /* Keep acknowledgement for this visit if storage is unavailable. */ }
	}
	onMount(() => {
		void registerChatWebMcp(config.apiBase);
		try { readAnnouncement = localStorage.getItem("TINGYU_ANNOUNCEMENT_READ") || ""; } catch { /* Reading announcements also works without local storage. */ }
		alive = true; cachedAccount = savedProfile(); void initialize();
		const clockTimer = setInterval(() => { clock = Date.now() + serverOffset; }, 1000);
		const flushLocalState = () => {
			if (draftReady) { clearTimeout(draftTimer); void persistDraft(); }
			const id = visibleReadId();
			if (user && syncedReader === user.id && !loading && !locating && !scrollingTimeline && !document.querySelector("dialog[open]") && id > readThreshold()) navigator.sendBeacon(`${config.apiBase}/reading/`, new Blob([JSON.stringify({ id })], { type: "application/json" }));
		};
		const visibilityChanged = () => { if (document.visibilityState === "visible") scheduleRead(); else flushLocalState(); };
		const resumeCachedRoom = async (event: PageTransitionEvent) => {
			if (!event.persisted) return;
			syncedReader = "";
			entryReading = null;
			readDividerId = null;
			stopTimelineScroll();
			const version = ++locationVersion;
			locating = false;
			pinsOpen = false;
			switchThread(null);
			if (user) await connect();
			if (!alive || version !== locationVersion) return;
			const linkedId = linkedMessageId(location.hash);
			if (linkedId) await locateMessage(linkedId);
			else if (connection !== "connected") await latestMessages({ refresh: true });
		};
		window.addEventListener("pageshow", resumeCachedRoom);
		window.addEventListener("pagehide", flushLocalState); document.addEventListener("visibilitychange", visibilityChanged);
		let layoutFrame: number | undefined;
		let dockHeight = 0;
		const syncComposer = () => {
			layoutFrame = undefined;
			const streamBounds = messageStream.getBoundingClientRect();
			const conversationBounds = conversation.getBoundingClientRect();
			if (streamBounds.width > 0) {
				conversation.style.setProperty("--tea-composer-left", `${streamBounds.left - conversationBounds.left - conversation.clientLeft}px`);
				conversation.style.setProperty("--tea-composer-width", `${streamBounds.width}px`);
			}
			const composer = composerDock.querySelector<HTMLElement>(".composer");
			const controls = composer?.querySelector<HTMLElement>(".composer-bottom");
			if (editor && composer && threadId && threadComposerSize) {
				editor.style.height = `${threadComposerSize.editor}px`;
				editor.style.overflowY = "auto";
				const queue = composer.querySelector<HTMLElement>(".queued-parts");
				queue?.style.removeProperty("max-height");
				queue?.style.removeProperty("--tea-queue-space");
			} else if (editor && composer && controls) {
				const limit = Math.floor(conversationBounds.height / 3);
				const frame = getComputedStyle(composer);
				const lineHeight = Number.parseFloat(getComputedStyle(editor).lineHeight);
				const reply = composer.querySelector<HTMLElement>(".reply-preview");
				const queue = composer.querySelector<HTMLElement>(".queued-parts");
				const fixedHeight = Number.parseFloat(frame.paddingTop) + Number.parseFloat(frame.paddingBottom)
					+ Number.parseFloat(frame.borderTopWidth) + Number.parseFloat(frame.borderBottomWidth)
					+ controls.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(controls).marginTop)
					+ (reply?.getBoundingClientRect().height ?? 0);
				// scrollHeight is an integer. A fractional two-line height can
				// alternate on every ResizeObserver callback and keep scrolling
				// the transcript back down even while the reader scrolls up.
				const minimum = Math.min(Math.ceil(lineHeight * 2), Math.max(0, limit - fixedHeight));
				if (queue) {
					const queueHeight = Math.max(0, limit - fixedHeight - minimum - 8);
					queue.style.maxHeight = `${queueHeight}px`;
					queue.style.setProperty("--tea-queue-space", queueHeight > 0 ? "8px" : "0px");
				}
				const queueHeight = queue ? queue.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(queue).marginBottom) : 0;
				const maximum = Math.max(0, limit - fixedHeight - queueHeight);
				const scrollTop = editor.scrollTop;
				const caretAtEnd = document.activeElement === editor && editor.selectionStart === editor.value.length && editor.selectionEnd === editor.value.length;
				// Keep the two-line composer intact for ordinary keystrokes.
				// Only collapse a previously expanded editor to measure shrinkage.
				if (!editor.style.height || Number.parseFloat(editor.style.height) > minimum) editor.style.height = "0px";
				const contentHeight = editor.scrollHeight;
				editor.style.height = `${Math.min(maximum, Math.max(minimum, contentHeight))}px`;
				editor.style.overflowY = contentHeight > maximum ? "auto" : "hidden";
				editor.scrollTop = caretAtEnd ? editor.scrollHeight : scrollTop;
			}
			const nextHeight = composerDock.getBoundingClientRect().height;
			if (nextHeight > 0 && nextHeight !== dockHeight) {
				dockHeight = nextHeight;
				conversation.style.setProperty("--tea-composer-height", `${dockHeight}px`);
				if (!threadId && nearBottom) void bottom();
			}
			const feedStyle = getComputedStyle(feed);
			const stateSpace = feed.clientHeight - Number.parseFloat(feedStyle.paddingTop) - Number.parseFloat(feedStyle.paddingBottom);
			conversation.style.setProperty("--tea-state-image-size", `${Math.max(64, Math.min(140, stateSpace - 160))}px`);
		};
		const scheduleLayout = () => { if (layoutFrame === undefined) layoutFrame = requestAnimationFrame(syncComposer); };
		requestComposerLayout = scheduleLayout;
		flushComposerLayout = () => { if (layoutFrame !== undefined) cancelAnimationFrame(layoutFrame); syncComposer(); };
		const layoutObserver = new ResizeObserver((entries) => {
			scheduleLayout();
			updateMessageViewport();
			prefetchNewer();
			// A composer resize already schedules its own bottom correction.
			if (nearBottom && !threadId && !loadingOlder && entries.some(({ target }) => target === feed)
				&& feed.scrollHeight - feed.scrollTop - feed.clientHeight > 1) void bottom();
		});
		// The stream's height changes as rows are virtualized. Its width follows the feed.
		for (const element of [conversation, feed, composerDock]) layoutObserver.observe(element);
		scheduleLayout();
		void loadChatEmojiGroups(emojiSources).then((groups) => { if (alive) emojiGroups = groups; });
		const refreshAccount = (event: StorageEvent) => { if (event.key === "WALINE_USER") cachedAccount = savedProfile(); if (event.key === "TINGYU_ANNOUNCEMENT_READ") readAnnouncement = event.newValue || ""; };
		window.addEventListener("storage", refreshAccount);
		const updateBlocks = (event: Event) => receiveBlocks((event as CustomEvent).detail);
		window.addEventListener("tingyu:blocks", updateBlocks);
		const showProfile = (id: unknown) => {
			if (typeof id === "string" && /^[a-f0-9-]{36}$/u.test(id) && !deletedUserIds.has(id)) { closeAvatarMenu(); showEmojis = false; profilePersonId = id; }
		};
		const openProfile = (event: Event) => showProfile((event as CustomEvent<{ id: string }>).detail?.id);
		window.addEventListener("tingyu:profile-open", openProfile);
		const roomURL = new URL(window.location.href);
		if (roomURL.searchParams.has("profile")) {
			showProfile(roomURL.searchParams.get("profile"));
			roomURL.searchParams.delete("profile");
			history.replaceState(history.state, "", roomURL);
		}
		const updatePreferences = (event: Event) => preferences = { ...defaultChatPreferences, ...(event as CustomEvent<ChatPreferences>).detail };
		window.addEventListener("tingyu:preferences", updatePreferences);
		document.addEventListener("pointerdown", unlockChatSound, { once: true });
		const dismissMenus = (event: PointerEvent) => {
			const target = event.target instanceof Element ? event.target : null;
			if (!target?.closest("[data-chat-context-menu]")) { closeAvatarMenu(); closeMessageMenu(); }
			if (!target?.closest(".composer-tools")) showEmojis = false;
			if (!target?.closest(".composer-more-button, .composer-more-menu")) closeComposerTools();
			if (!target?.closest(".composer-more-button, .share-picker")) closeSharePicker();
			if (showPeople && !target?.closest("#tea-people, .people-toggle")) showPeople = false;
		};
		const dismissMentions = (event: PointerEvent) => { if (!(event.target instanceof Element) || !event.target.closest("[data-chat-mentions], #tea-message-input")) mentionQuery = null; };
		const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { if (showSharePicker) closeSharePicker(true); if (showComposerTools) closeComposerTools(true); closeAvatarMenu(); closeMessageMenu(); showEmojis = false; mentionQuery = null; showPeople = false; } };
		document.addEventListener("pointerdown", dismissMenus); document.addEventListener("keydown", escape);
		document.addEventListener("pointerdown", dismissMentions);
		// Flush immediately before navigation; the normal autosave is debounced.
		const disposeLocalState = () => { window.removeEventListener("tingyu:blocks", updateBlocks); flushLocalState(); clearTimeout(draftTimer); clearTimeout(readTimer); clearTimeout(receiptTimer); clearTimeout(highlightTimer); clearTimeout(copyNoticeTimer); clearInterval(clockTimer); cancelHold(); window.removeEventListener("pageshow", resumeCachedRoom); window.removeEventListener("pagehide", flushLocalState); document.removeEventListener("visibilitychange", visibilityChanged); };
		return () => { disposeLocalState(); alive = false; requestComposerLayout = undefined; flushComposerLayout = undefined; layoutObserver.disconnect(); rowObserver?.disconnect(); if (layoutFrame !== undefined) cancelAnimationFrame(layoutFrame); if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame); requests.abort(); socket?.disconnect(); stopPopup?.(); clearTimeout(shakeTimer); clearPokeNotice(); clearXiaoaiCooldown(); previewURLs.forEach((url) => URL.revokeObjectURL(url)); window.removeEventListener("storage", refreshAccount); window.removeEventListener("tingyu:profile-open", openProfile); window.removeEventListener("tingyu:preferences", updatePreferences); document.removeEventListener("pointerdown", unlockChatSound); document.removeEventListener("pointerdown", dismissMenus); document.removeEventListener("pointerdown", dismissMentions); document.removeEventListener("keydown", escape); };
	});
</script>

{#snippet icon(name: keyof typeof paths, size = 20)}
	<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
{/snippet}

{#snippet blossom()}
	<svg class="title-blossom" width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><g fill="#ffd5e1" stroke="#eea6ba" stroke-width="1"><ellipse cx="16" cy="10" rx="4.5" ry="6" /><ellipse cx="16" cy="10" rx="4.5" ry="6" transform="rotate(72 16 16)" /><ellipse cx="16" cy="10" rx="4.5" ry="6" transform="rotate(144 16 16)" /><ellipse cx="16" cy="10" rx="4.5" ry="6" transform="rotate(216 16 16)" /><ellipse cx="16" cy="10" rx="4.5" ry="6" transform="rotate(288 16 16)" /></g><circle cx="16" cy="16" r="3" fill="#fff0bb" /><circle cx="16" cy="16" r="1.2" fill="#e7b66b" /></svg>
{/snippet}

{#snippet pollCard(message: ChatMessage)}
	{#if message.poll}<ChatPollCard poll={message.poll} answers={user ? pollSelections.get(message.id) ?? message.poll.myAnswers ?? messagesById.get(message.id)?.poll?.myAnswers ?? [] : []} canVote={Boolean(user && canSpeak && connection === "connected")} canClose={user?.id === message.author.id && connection === "connected"}
		onvote={(answers) => submitPoll(message.id, answers)} onclose={() => submitPoll(message.id)} />{/if}
{/snippet}
{#snippet shareCard(message: ChatMessage)}
	<ChatShareCard {message} catalog={shareCatalog} autoLoad={preferences.autoLoadImages} />
{/snippet}
{#snippet messageActions(message: ChatMessage)}
	<div class="message-actions">
		<button type="button" title="回复" aria-label={`回复 ${message.author.nick} 的消息`} onclick={() => quote(message)}>{@render icon("reply", 14)}回复</button>
		<button type="button" title="回应" aria-label={`回应 ${message.author.nick} 的消息`} aria-haspopup="menu" onclick={(event) => openQuickReactions(message, event)}>{@render icon("reaction", 16)}回应</button>
		{#if canEdit(message)}<button type="button" title="编辑" onclick={() => openEdit(message)}>{@render icon("edit", 14)}编辑</button>{/if}
		{#if canRetract(message)}<button type="button" title="撤回" disabled={actionBusy} onclick={() => void retract(message)}>{@render icon("undo", 14)}撤回</button>{/if}
		{#if canManage}<button type="button" title="删除" class="message-delete" onclick={() => confirmDeletion(message.id)}>{@render icon("trash", 14)}删除</button>{/if}
	</div>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions (Custom context menus supplement the chat controls.) -->
<!-- svelte-ignore a11y_no_static_element_interactions (Delegated pointer gestures provide the mobile message menu.) -->
<section class="tea-room" class:compact={preferences.density === "compact"} style={`--tea-message-font:${preferences.fontSize}px;--tea-message-spacing:${preferences.density === "compact" ? 10 : 16}px`} aria-label={config.title} oncontextmenu={contextMenu} onpointerdown={startHold} onpointermove={moveHold} onpointerup={cancelHold} onpointercancel={cancelHold} onclickcapture={(event) => { if (Date.now() < ignoreClickUntil) { event.preventDefault(); event.stopPropagation(); } }}>
	<div class="tea-window">
		{#if moderation !== null}<ChatConfirmDialog title="删除这条消息？" description="删除后，大家会看到“这条消息已被管理员删除”。" confirmLabel="确认删除" busy={moderating} error={moderationError} onconfirm={moderate} oncancel={() => moderation = null} />{/if}
		<div class="tea-body">
			<div class="conversation" bind:this={conversation} style:--tea-wallpaper={`url("${wallpaperImage}")`}>
				<div class="room-toolbar">
					<div class="room-title">{@render blossom()}<h2>{config.title}</h2>{@render blossom()}</div>
					<div class="room-toolbar-actions" role="group" aria-label="茶室操作">
						{#if user && !startupPending}<button type="button" class="record-manager-toggle logout-toggle" aria-label="退出登录" title="退出登录" disabled={loggingOut} onclick={() => void logout()}><ChatLogoutIcon size={18} /><span>{loggingOut ? "退出中" : "退出登录"}</span></button>{/if}
						{#if musicEnabled}<button type="button" class="record-manager-toggle toolbar-music-toggle" aria-label={musicExpanded ? "收起点歌台" : "打开点歌台"} title="点歌台" aria-expanded={musicExpanded} aria-controls="tea-jukebox" onclick={toggleMusic}><Icon icon="mingcute:music-2-line" /><span>音乐</span></button>{/if}
						<button type="button" class="record-manager-toggle search-toggle" aria-label="搜索聊天记录" title="搜索聊天记录" onclick={openSearch}>{@render icon("search", 17)}<span>搜索</span></button>
						{#if user && !startupPending}<button type="button" class="record-manager-toggle settings-toggle" aria-label={canManage ? "茶室设置" : "个人设置"} title={canManage ? "茶室设置" : "个人设置"} onclick={openSettings}>{@render icon("settings", 17)}<span>设置</span></button>{/if}
						<div class="room-presence"><span class="connection" class:ready={!startupPending && (connection === "connected" || connection === "browsing")}><i></i>{startupPending || connection === "loading" ? "连接中" : connection === "connected" ? "已连接" : connection === "browsing" ? "公开聊天室" : "暂未连接"}</span><button type="button" class="people-toggle" onclick={toggleRoster} aria-expanded={showPeople} aria-controls="tea-people" aria-label={startupPending ? "在线茶友" : `在线茶友 ${onlineCount} 人`}>{@render icon("people", 17)}{#if !startupPending}<span>{onlineCount}</span>{/if}</button></div>
					</div>
				</div>
				<div class="mobile-room-actions" role="group" aria-label="茶室快捷操作">
					<h2>{@render blossom()}{config.title}</h2>
					{#if user}<button type="button" class="mobile-room-action logout-toggle" aria-label="退出登录" title="退出登录" disabled={loggingOut} onclick={() => void logout()}><ChatLogoutIcon size={23} /></button>{/if}
					{#if musicEnabled}<button type="button" class="mobile-room-action music-toggle" class:active={musicExpanded} aria-label={musicExpanded ? "收起点歌台" : "打开点歌台"} title="点歌台" aria-expanded={musicExpanded} aria-controls="tea-jukebox" onclick={toggleMusic}><Icon icon="mingcute:music-2-line" style="font-size: 20px" /></button>{/if}
					<button type="button" class="mobile-room-action search-toggle" aria-label="搜索聊天记录" title="搜索聊天记录" aria-haspopup="dialog" onclick={openSearch}>{@render icon("search", 19)}</button>
					{#if user}<button type="button" class="mobile-room-action settings-toggle" aria-label={canManage ? "茶室设置" : "个人设置"} title={canManage ? "茶室设置" : "个人设置"} aria-haspopup="dialog" onclick={openSettings}>{@render icon("settings", 19)}</button>{/if}
					<button type="button" class="mobile-room-action people-toggle" class:active={showPeople} onclick={toggleRoster} aria-expanded={showPeople} aria-controls="tea-people" aria-label={`在线茶友 ${onlineCount} 人`} title={`在线茶友 ${onlineCount} 人`}>
						{@render icon("people", 19)}<span class="mobile-online-count">{onlineCount > 99 ? "99+" : onlineCount}</span>
					</button>
				</div>
				<div class="room-notices">
					{#if !startupPending && visiblePins.length}
						{@const first = visiblePins[0]}
						<div class="pinned-message-bar">
							<button class="pinned-message-jump" type="button" aria-expanded={pinsOpen} onclick={() => { pinsOpen = !pinsOpen; status = ""; }}>
								<span class="pinned-label"><img class="pin-glyph" src={pinIcon} alt="" width="18" height="18" />置顶消息</span>
								<span class="pinned-copy"><strong>{first.author.nick}</strong>：{first.poll ? `投票 · ${first.poll.question}` : messageExcerpt(first)}</span>
								<span class="pin-count">{visiblePins.length} 条</span><Icon icon={pinsOpen ? "mingcute:up-line" : "mingcute:down-line"} />
							</button>
						</div>
					{/if}
					<ChatFederationNotice apiBase={config.apiBase} />
				</div>
				<div class="thread-stage" class:thread-active={Boolean(threadId) || pinsOpen}>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex (The scrollable transcript needs keyboard access.) -->
				<div class="message-feed" style:opacity={threadId || pinsOpen ? 0 : undefined} inert={Boolean(threadId) || pinsOpen || startupPending} bind:this={feed} role="log" aria-label="茶室消息" aria-live="polite" aria-relevant="additions text" aria-busy={transcriptPending || loading || locating} tabindex="0" onscroll={queueFeedScroll} onpointerdown={stopTimelineScroll} onwheel={feedWheeled}>
					<div class="message-stream" bind:this={messageStream} class:empty={!messages.length && !mainDeliveries.length} class:positioning={loading && messages.length > 0} class:tea-startup-content={synchronizedStartup} class:tea-startup-hidden={startupPending}>
					{#if !messages.length && !mainDeliveries.length && !loading}
						<div class="empty-state"><img class="state-illustration" src={stateIllustration} alt="" width="140" height="140" aria-hidden="true" /><h4>{connection === "offline" ? "茶室暂时没有连上" : "第一杯茶，等你开场"}</h4><p>{connection === "offline" ? "稍后再试，雨总会停，话也总能接上。" : "分享今天的小事，或是简单说声「你好」。"}</p>{#if connection === "offline"}<button type="button" class="quiet-button" onclick={initialize}><ChatRefreshIcon />重新连接</button>{/if}</div>
					{:else if timelineMessages.length}
						{#if olderLoadFailed && hasMore}<button class="history-button" type="button" onclick={older}>历史消息加载失败，点击重试</button>{:else if !hasMore}<div class="beginning"><span class="beginning-flower" aria-hidden="true">{@render blossom()}</span><span class="beginning-pill">故事从这里开始</span><span class="beginning-flower" aria-hidden="true">{@render blossom()}</span></div>{/if}
						{#if hasMore && !olderLoadFailed}<div class="history-loading">{#if loadingOlder}<span class="delivery-spinner" role="status" aria-label="正在加载更早消息"></span>{/if}</div>{/if}
						<div class="message-spacer" bind:this={listStart} style:height={`${rowOffsets.layout.heightBefore(renderedRange.start)}px`} aria-hidden="true"></div>
						{#each renderedMessages as message, visibleIndex (chatMessageKey(message))}
							{@const index = renderedRange.start + visibleIndex}
							{@const pending = message.delivery}
							{@const continuation = continuesMessage(message, timelineMessages[index - 1])}
							{@const hasContinuation = continuesMessage(timelineMessages[index + 1], message)}
							<div class="message-row" use:measureMessageRow={chatMessageKey(message)}>
							{#if message.id === readDividerId}<div class="read-divider"><span>上次看到这里 · 以下是新消息</span></div>{/if}
							{#if index === 0 || day(timelineTime(message)) !== day(timelineTime(timelineMessages[index - 1]))}<div class="day-divider"><span>{day(timelineTime(message))}</span></div>{/if}
							{#if message.poke && !message.deleted}<div class="poke-message" data-message-id={message.id} id={`tea-message-${message.id}`}><span>{message.author.id === user?.id ? "我" : message.author.nick}拍了拍“{message.poke.nick}”</span>{#if canManage}<button type="button" onclick={() => confirmDeletion(message.id)}>删除</button>{/if}</div>{:else}
							<article class="message" class:own={message.author.id === user?.id} class:removed={message.deleted} class:highlighted={highlightedId === message.id} class:continuation class:has-continuation={hasContinuation} aria-label={pending ? (pending.retryAt === null ? "消息发送失败" : "消息发送中") : continuation ? `${message.author.nick}，${sentAt(message.createdAt)}` : undefined} aria-description={pending ? message.text : undefined} data-delivery-id={pending?.id} data-message-id={pending ? undefined : message.id} id={pending ? undefined : `tea-message-${message.id}`}>
								{#if !continuation}<ChatAvatar person={message.author} shaking={!pending && shakenId === message.author.id} linked eager inactive={Boolean(pending)} />{/if}
								<div class="message-content">{#if !continuation}<div class="message-byline" inert={Boolean(pending)}><strong><ChatName person={message.author} /></strong><ChatBadges person={message.author} /><time datetime={new Date(message.createdAt).toISOString()}>{time(message.createdAt)}</time></div>{/if}
									{#if message.deleted}<p class="deleted-message">{chatDeletionLabel(message, user?.id)}</p>{:else}
										<div class="message-body">
										<div class="message-main">
										<div class="message-bubble" title={pending || message.xiaoaiSummary ? undefined : sentAt(message.createdAt)} class:xiaoai-summary-bubble={message.xiaoaiSummary} class:share-bubble={Boolean(message.share && !message.replyTo)} class:image-bubble={Boolean(message.image || pending?.kind === "image" && pending.preview)} class:emoji-only={!message.image && !message.file && !message.replyTo && emojiMap.has(message.text.trim())}>
											{#if pending}{@render deliveryStatus(pending)}
											{:else if message.author.id === user?.id}{@render messageActions(message)}{/if}
											<div class="bubble-content" inert={Boolean(pending)}>
											{#if message.replyTo}
											{@const original = quoted(message)}
										{@const detail = original && typeof original === "object" && "excerpt" in original ? original : null}
										<button type="button" class="quoted-message" title={detail ? `${detail.nick} · ${detail.excerpt}` : "跳转到原消息"} onclick={() => void locateMessage(message.replyTo!)}>
											<span class="quote-icon" aria-hidden="true">{@render icon("reply", 14)}</span>
											<span class="quote-action">跳转到引用的原消息</span>
											{#if original === null}<span>原消息不可见</span>
											{:else if original === "failed"}<span>暂时无法加载引用</span>
											{:else if !original || "loading" in original}<span>正在加载引用…</span>
											{:else if "deleted" in original}<span>原消息已删除</span>
											{:else}<strong>{original.nick}</strong><span>{original.excerpt}</span>{/if}
											</button>
											{/if}
											{#if pending?.kind === "image" && pending.preview}<img class="delivery-image" src={pending.preview} alt="聊天图片" />
											{:else if message.share}
												{@render shareCard(message)}
											{:else if message.xiaoaiSummary}
												<ChatXiaoaiSummaryView
													initial={message.xiaoaiReport}
													load={() => api<ChatXiaoaiReport>(`/messages/xiaoai-summary?id=${message.id}`)}
													revision={JSON.stringify([summaryRevision, user?.id, blockedIds])}
													autoLoadImages={preferences.autoLoadImages}
													onjump={(id) => void locateMessage(id)}
												>
													{#snippet fallback()}<ChatText text={message.text} emojis={emojiMap} mentionLabels={message.mentionLabels} collapseRepeatedMention={Boolean(message.author.source && message.mentions?.length === 1)} onlink={followXiaoaiLink} mentionAll={message.mentionAll} />{/snippet}
												</ChatXiaoaiSummaryView>
											{:else if message.poll}{@render pollCard(message)}{:else if message.image}<ChatImage image={message.image} sender={message.author.nick} autoLoad={preferences.autoLoadImages} onopen={() => { previewMessage = message; imageDialog.showModal(); }} />{:else if message.voice}<ChatVoice url={message.voice.url} durationMs={message.voice.durationMs} waveform={message.voice.waveform} />{:else if message.file}<ChatFile file={message.file} />{#if message.text && message.text !== message.file.name}<ChatText text={message.text} emojis={emojiMap} mentionLabels={message.mentionLabels} collapseRepeatedMention={Boolean(message.author.source && message.mentions?.length === 1)} />{/if}{:else if message.matrixHTML && !message.mentionAll}<ChatMatrixRichText html={message.matrixHTML} mentionUserIds={message.matrixMentionUserIds} mentionNames={message.matrixMentionNames} images={message.matrixInline || []} fallback={message.text} />{:else}<ChatText text={message.text} emojis={emojiMap} mentionLabels={message.mentionLabels} collapseRepeatedMention={Boolean(message.author.source && message.mentions?.length === 1)} onlink={message.clientId?.startsWith("xiaoai:") ? followXiaoaiLink : undefined} mentionAll={message.mentionAll} />{/if}
											</div>
										</div>
										{#if !pending && message.author.id !== user?.id}{@render messageActions(message)}{/if}
										</div>
										{#if message.editedAt || (!hasContinuation && (user || message.readReceipts?.count))}
											<div class="message-meta" class:receipt-space={!hasContinuation && Boolean(user)}>
												{#if !pending && !hasContinuation && message.readReceipts?.count}<ChatReadReceiptsView apiBase={config.apiBase} messageId={message.id} receipt={message.readReceipts} />{/if}
												{#if message.editedAt}<small class="edited-message" title={sentAt(message.editedAt)}>已编辑</small>{/if}
											</div>
										{/if}
										{#if message.threadCount}
											{@const participants = message.threadParticipants?.filter(person => !blockedIds.includes(person.id)) ?? []}
											<button class="thread-indicator" type="button" onclick={() => openThread(message)} aria-expanded={threadId === message.id}>
												<Icon icon="mingcute:comment-line" /><strong>{message.threadCount} 条回复</strong>
												{#if participants.length}<span class="thread-avatars" title={participants.map(person => person.nick).join("、")}>
													{#each participants as person (person.id)}<ChatAvatar {person} small round plain />{/each}
												</span>{/if}
												<Icon icon="mingcute:right-line" />
											</button>
										{/if}
										{#if message.reactions?.length}<div class="message-reactions" aria-label="消息回应">{#each message.reactions as reaction (reaction.emoji)}<button type="button" class:mine={Boolean(user && reaction.actorIds.includes(user.id))} aria-pressed={Boolean(user && reaction.actorIds.includes(user.id))} aria-label={`${chatReaction(reaction.emoji)?.label || "回应"} ${reaction.count} 人回应，点击${user && reaction.actorIds.includes(user.id) ? "取消" : "加入"}`} disabled={actionBusy || connection !== "connected" || !chatReaction(reaction.emoji)} onclick={() => void reactTo(message, reaction.emoji)}>{#if chatReaction(reaction.emoji)}<img src={chatReaction(reaction.emoji)?.image} alt="" width="28" height="28" />{:else}<span>{reaction.emoji}</span>{/if}<span>{reaction.count}</span></button>{/each}</div>{/if}
										</div>
									{/if}
								</div>
							</article>
							{/if}
							</div>
						{/each}
						<div class="message-spacer" style:height={`${rowOffsets.layout.heightBefore(timelineMessages.length) - rowOffsets.layout.heightBefore(renderedRange.end)}px`} aria-hidden="true"></div>
						{#if hasNewer && forwardLoadFailed}
							<button class="history-button" type="button" onclick={loadForward}>后续消息加载失败，点击重试</button>
						{:else if hasNewer && loadingForward}
							<div class="history-loading"><span class="delivery-spinner" role="status" aria-label="正在加载后续消息"></span></div>
						{/if}
					{/if}
					</div>
				</div>
				{#if transcriptPending && !threadId}<div class="transcript-placeholder" out:fade={{ duration: chatStartupFadeDuration() }}><ChatLoadingSkeleton variant="message" /></div>{/if}
				{#if pinsOpen}
					<ChatMatrixDialogs pinnedMessages={visiblePins} {pinActions} pinNotice={status} {pollCard} {shareCard} {emojiMap} onclose={() => { pinsOpen = false; }} />
				{:else}
					{@render threadWindow()}
				{/if}
				{#if user && readingSummary?.unreadCount && !loading && !startupPending && !threadId && !pinsOpen}
					{@const summary = readingSummary}
					<div class="reading-summary" role="group" aria-label="未读消息提示" aria-live="polite">
						<button type="button" onclick={() => summary.firstUnreadId && void locateMessage(summary.firstUnreadId)}>{summary.unreadCount} 条未读消息</button>
						{#if summary.mentionCount}<button type="button" class="reading-mentions" onclick={() => summary.firstMentionId && void locateMessage(summary.firstMentionId)}>{entryReading?.mentionAuthorCount ? `${entryReading.mentionAuthorCount} 人 @ 你` : `${summary.mentionCount} 条 @ 提及`}</button>{/if}
						{#if entryReading}<button type="button" class="reading-close" aria-label="关闭未读消息提示" onclick={() => entryReading = null}>{@render icon("close", 15)}</button>{/if}
					</div>
				{/if}
				</div>
				<div class="composer-dock" class:in-thread={Boolean(threadId) && !pinsOpen} class:emoji-open={showEmojis} class:share-open={showSharePicker} inert={pinsOpen} bind:this={composerDock}>
				<div class="composer-notices">
				{#if !threadId && !pinsOpen && !startupPending && !showComposerTools && (unread > 0 || hasNewer || !nearBottom)}<button class="new-messages" type="button" aria-label="回到最新消息" disabled={loadingNewer} onclick={() => void latestMessages({ animate: true })}>{@render icon("arrow", 14)}{unread > 0 ? `${unread} 条新消息 · ` : ""}回到最新消息</button>{/if}
				{#if visibleTypists.length}<div class="typing-status" aria-live="polite"><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>{visibleTypists.slice(0, 3).map(person => person.nick).join("、")}{visibleTypists.length > 3 ? " 等人" : ""}正在输入…</div>{/if}
				{#if draftStorageError}<div class="chat-status" role="status">{draftStorageError}</div>{/if}
				{#if xiaoaiCooldownSeconds !== null}<div class="chat-status" role="timer">小爱需要一点时间，还剩 {xiaoaiCooldownSeconds} 秒</div>{/if}
				{#if status || pokeCooldownSeconds !== null}<div class="chat-status" role="status"><span>{pokeCooldownSeconds === null ? status : pokeCooldownSeconds > 0 ? `这一分钟已拍满 3 次，请等待 ${pokeCooldownSeconds} 秒后再试` : "现在可以拍一拍了"}</span>{#if connection === "offline"}<button type="button" onclick={() => user ? connect() : initialize()}>重试</button>{/if}</div>{/if}
				</div>
				<div class="composer" class:composer-held={Boolean(threadId && threadComposerSize)} style:block-size={threadId && threadComposerSize ? `${threadComposerSize.surface}px` : undefined}>
					<div class="composer-content" class:tea-startup-content={synchronizedStartup} class:tea-startup-hidden={startupPending} inert={startupPending} aria-hidden={startupPending}>
					{#if user}
						{#if editing}
							<div class="reply-preview editing-preview">
								{@render icon("edit", 15)}<span>正在编辑消息</span>
								<button type="button" class="icon-button" aria-label="取消编辑" title="取消编辑" disabled={editBusy} onclick={closeEdit}>{@render icon("close", 15)}</button>
							</div>
							{#if editError}<p class="edit-error" role="alert">{editError}</p>{/if}
						{:else if replyTo}<div class="reply-preview">{@render icon("reply", 15)}<span>回复 {replyTo.author.nick}：{messageExcerpt(replyTo)}</span><button type="button" class="icon-button" aria-label="取消回复" onclick={() => replyTo = null}>{@render icon("close", 15)}</button></div>{/if}
						{#if !editing && queued.length}<div class="queued-parts" aria-label="待发送内容，按从上到下顺序分条发送">{#each queued as part, index (part.id)}<div class="queued-part"><span class="queue-order">{index + 1}</span>{#if part.kind === "text"}<textarea aria-label={`第 ${index + 1} 条待发送文字`} rows="2" maxlength="1000" value={part.text} oninput={(event) => editQueuedText(part.id, event.currentTarget.value)}></textarea>{:else if part.kind === "sticker"}<ChatText text={part.token} emojis={emojiMap} />{:else if part.kind === "voice"}<div class="queued-voice"><ChatVoice url={part.preview || ""} durationMs={part.durationMs} /><small>发送后保存在茶室，语音暂不参与文字审核</small></div>{:else if part.kind === "file"}<div class="queued-file"><Icon icon="mingcute:file-line" /><span><strong>{part.file.name}</strong><small>{chatFileSize(part.file.size)}</small></span></div>{:else}<div class="queued-image">{#if part.preview}<img src={part.preview} alt="待发送图片预览" />{/if}<span>{part.state === "compressing" ? "正在准备原图…" : part.state === "failed" ? part.error : `原图 · ${Math.ceil((part.blob?.size || 0) / 1024)} KB`}</span></div>{/if}<button type="button" class="icon-button" aria-label={`移除第 ${index + 1} 条待发送内容`} onclick={() => removeQueued(part.id)}>{@render icon("close", 16)}</button></div>{/each}<p class="queue-note">按排列顺序发送，图片和文件各自单独成一条消息。</p></div>{/if}
						{#if mentionQuery}
							<div class="mention-picker" data-chat-mentions>
								<div class="mention-heading">提及{#if mentionEmailEnabled}<span>对方开启提醒时会收到邮件</span>{/if}</div>
								{#if offerRoomMention}<button type="button" class="mention-browse" onpointerdown={(event) => event.preventDefault()} onclick={chooseRoomMention}>@全员 · 通知茶室成员</button>{/if}
								{#if mentionChoices.length}
									<ul id="tea-mention-list" aria-label="选择提及的人" aria-busy={mentionDirectoryLoading} onscroll={mentionListScrolled}>
										{#each mentionChoices as person, index (person.id)}
											{@const owner = mentionOwner(person)}
											<li>
												<button id={`tea-mention-${index}`} type="button" class="mention-option" class:active={index === mentionIndex} class:mention-self={person.id === user?.id} disabled={!canChooseMention(person)} title={owner ? person.matrixUserId : undefined} aria-label={person.id === user?.id ? `${person.nick}，茶室主理人，你自己` : `提及 ${owner?.label ?? person.nick}`} onpointerdown={(event) => event.preventDefault()} onclick={() => chooseMention(person)}>
													<ChatAvatar {person} small />
													<strong>{#if owner}{owner.label}{:else}<ChatName {person} interactive={false} />{/if}</strong>
													<span class="mention-meta" class:bot-online={isXiaoai(person) && xiaoai?.access === "all"}>{mentionPersonMeta(person)}</span>
												</button>
											</li>
										{/each}
									</ul>
								{:else if mentionDirectoryLoading}<p class="mention-status" role="status">正在加载茶友名单…</p>{:else if mentionDirectoryError}<button type="button" class="mention-load-more" onpointerdown={(event) => event.preventDefault()} onclick={() => void loadMoreMentionTargets()}>加载失败，点击重试</button>{:else if mentionDirectoryHasMore}<button type="button" class="mention-load-more" onpointerdown={(event) => event.preventDefault()} onclick={() => void loadMoreMentionTargets()}>继续查找其他茶友</button>{:else}<p class="mention-status">没有找到这位茶友</p>{/if}
								<button type="button" class="mention-browse" onpointerdown={(event) => event.preventDefault()} onclick={browseAllMentionTargets}>查看全部成员并 @ 提及</button>
							</div>
						{/if}
						<label class="sr-only" for="tea-message-input">{editing ? "编辑消息正文" : "聊天消息"}</label><textarea id="tea-message-input" bind:this={editor} bind:value={composerText, setComposerText} maxlength="1000" placeholder={!canSpeak ? speakNotice : editing ? "修改这条消息…" : queued.length ? "在待发送内容后面继续写点什么…" : "分享此刻的心情，支持 Markdown 和 @ 提及…"} rows="2" onblur={() => announceTyping(false)} oninput={(event) => { announceTyping(Boolean(event.currentTarget.value.trim())); if (event instanceof InputEvent && event.isComposing) mentionQuery = null; else void tick().then(updateMention); }} oncompositionend={() => void tick().then(updateMention)} onselect={updateMention} onclick={updateMention} onkeydown={keydown} onkeyup={(event) => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) updateMention(); }} onpaste={paste} ondrop={drop} ondragover={(event) => { if (event.dataTransfer?.types.includes("Files")) event.preventDefault(); }} disabled={editBusy || !canSpeak}></textarea>
						<input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" multiple bind:this={imageInput} tabindex="-1" aria-label="选择聊天图片" onchange={(event) => { insertParts(Array.from(event.currentTarget.files || []).map((file) => ({ kind: "image", file }))); event.currentTarget.value = ""; }} />
						<input class="sr-only" type="file" multiple bind:this={fileInput} tabindex="-1" aria-label="选择聊天文件" onchange={(event) => { insertParts(Array.from(event.currentTarget.files || []).map(file => ({ kind: "file", file }))); event.currentTarget.value = ""; }} />
						<div class="composer-bottom"><div class="composer-tools"><button type="button" class="icon-button composer-tool emoji-tool" aria-label="选择表情" title="选择表情" data-chat-emoji-toggle aria-expanded={showEmojis} onclick={() => { closeComposerTools(); showEmojis = !showEmojis; }} disabled={editBusy}><ChatComposerIcon kind="emoji" /></button><button type="button" class="icon-button composer-tool image-tool" aria-label="添加图片" title="添加图片" disabled={Boolean(editing) || !canSpeak || !roomSettings.imageUploads} onclick={() => imageInput?.click()}><ChatComposerIcon kind="image" /></button>
							<button type="button" class="icon-button composer-tool composer-more-button" bind:this={composerToolsButton} aria-label="更多发送选项" title="更多发送选项" aria-expanded={showComposerTools || showSharePicker} aria-controls={showComposerTools ? "tea-composer-more" : showSharePicker ? "tea-share-picker" : undefined} disabled={!canOpenComposerTools} onclick={toggleComposerTools}>
								<img src={composerToolAsset + "more.webp"} width="22" height="22" alt="" />
							</button>
							{#if showComposerTools}
								<div id="tea-composer-more" class="composer-more-menu" bind:this={composerToolsMenu} role="group" aria-label="更多发送选项">
									{#if roomSettings.voiceMessages}<button type="button" onkeydown={composerToolsKey} onclick={() => { closeComposerTools(); showVoiceRecorder = true; }}><img src={composerToolAsset + "voice.webp"} alt="" width="26" height="26" />录制语音</button>{/if}
									<button type="button" onkeydown={composerToolsKey} onclick={() => { closeComposerTools(); pollDialog = true; }}><img src={composerToolAsset + "poll.webp"} alt="" width="26" height="26" />发起投票</button>
									<button type="button" onkeydown={composerToolsKey} onclick={() => { closeComposerTools(true); fileInput?.click(); }}><img src={composerToolAsset + "attachment.webp"} alt="" width="26" height="26" />添加附件</button>
									{#if shareCatalog.length}
										<button type="button" onkeydown={composerToolsKey} aria-haspopup="dialog" onclick={() => { closeComposerTools(); showSharePicker = true; }}>
											<img src={composerToolAsset + "share.webp"} alt="" width="26" height="26" />
											分享文章或友链
										</button>
									{/if}
								</div>
							{/if}
							{#if showSharePicker}<ChatSharePicker catalog={shareCatalog} onsend={sendShare} onclose={() => closeSharePicker(true)} />{/if}
							<span class="keyboard-hint">Enter {editing ? "保存" : "发送"} · Shift + Enter 换行</span>{#if showEmojis}<ChatEmojiPicker groups={emojiGroups} onselect={insertEmoji} onclose={() => showEmojis = false} />{/if}</div><div class="send-actions"><span class="word-count">{composerText().length}/1000</span><button type="button" class="send-button" onclick={submitComposer} disabled={!canSpeak || !draftReady || loggingOut || (editing ? connection !== "connected" || editBusy || !editText.trim() || editText.trim() === editing.text : preparing || !draft.trim() && !queued.length)}>{editing ? (editBusy ? "保存中" : "保存修改") : preparing ? "处理图片中" : "发送"}{@render icon("send", 18)}</button></div></div>
					{:else if loading && !synchronizedStartup}<ChatLoadingSkeleton variant="composer" />
					{:else}<div class="join-prompt"><span class="join-icon">{@render icon("cup", 25)}</span><div><strong>坐下来，一起聊聊吧</strong><p>填写昵称和邮箱即可发言。</p></div><button class="primary-button" type="button" onclick={openIdentity}>进入茶室{@render icon("login", 16)}</button></div>{/if}
					</div>
					{#if startupPending}<div class="composer-startup-placeholder" out:fade={{ duration: chatStartupFadeDuration() }}><ChatLoadingSkeleton variant="composer" /></div>{/if}
				</div>
				</div>
			</div>
			<aside class="tea-sidebar" class:expanded={showPeople} id="tea-people" aria-label="茶室信息">
				{#if showPeople}
					<button type="button" class="roster-close" aria-label="关闭茶室信息" onclick={() => showPeople = false}>{@render icon("close", 18)}</button>
				{/if}
				<ChatSelfCard onjoin={() => { showPeople = false; openIdentity(); }} person={startupPending ? null : user} bio={startupPending ? undefined : selfBio} progress={startupPending ? null : selfProgress} pending={startupPending || loading} offline={!startupPending && connection === "offline"} onsearch={openSearch} onlatest={() => { showPeople = false; void latestMessages({ animate: true }); }} />
				<div class="sidebar-section people-card" aria-busy={startupPending || rosterPlaceholderCount > 0}>
					<header class="sidebar-heading">
						<span class="roster-icon" aria-hidden="true">{@render icon("people", 17)}</span>
						<h4>在线列表</h4>
						{#if !loading && !startupPending}<span class="roster-count" class:active={onlineCount > 0}>{onlineCount} 人在线</span>{/if}
					</header>
					<div class="roster-layers">
					<div class:tea-startup-content={synchronizedStartup} class:tea-startup-hidden={startupPending} inert={startupPending}>
					{#if rosterPreview.length || (!startupPending && rosterPlaceholderCount)}
						<ul class="people-list">
							{#each rosterPreview as person (person.id)}
								<li><ChatRosterMember {person} /></li>
							{/each}
							{#each Array(startupPending ? 0 : rosterPlaceholderCount) as _, index (index)}
								<li class="roster-placeholder" aria-hidden="true"><ChatLoadingSkeleton variant="member" /></li>
							{/each}
						</ul>
					{:else}
						<p class="sidebar-muted">暂时没有茶友在座。</p>
					{/if}
					</div>
					{#if startupPending}
						<ul class="people-list" aria-hidden="true" out:fade={{ duration: chatStartupFadeDuration() }}>
							{#each Array(rosterLimit) as _, index (index)}
								<li class="roster-placeholder"><ChatLoadingSkeleton variant="member" /></li>
							{/each}
						</ul>
					{/if}
					</div>
					<button class="view-all-members" type="button" aria-haspopup="dialog" onclick={() => openMemberDirectory("browse")} disabled={loading || startupPending}>显示全部{!startupPending && roster.length ? `（${roster.length}）` : ""}</button>
				</div>
				{#if startupPending || (roomSettings.announcementEnabled && announcementParagraphs.length)}
					<ChatAnnouncementCard paragraphs={announcementParagraphs} pending={startupPending} onopen={() => showAnnouncement = true} />
				{/if}
			</aside>
		</div>
	</div>
</section>

<ChatMatrixPresence apiBase={config.apiBase} onrefresh={receiveMatrixPresence} />
{#if unreadAnnouncement || showAnnouncement}
	{#key roomSettings.announcement}
		<ChatAnnouncementDialog content={roomSettings.announcement} reviewOnly={!unreadAnnouncement} onacknowledge={() => { if (unreadAnnouncement) acknowledgeAnnouncement(); showAnnouncement = false; }} />
	{/key}
{/if}
{#if user && canManage && showRoomSettings}<ChatRoomSettings apiBase={config.apiBase} selfId={user.id} onclose={() => showRoomSettings = false} onsettings={(value) => { roomSettings = value; roomSettingsLoaded = true; }} onprofile={receiveProfile} onuserdeleted={receiveUserDeletion} onrecordsdeleted={receiveDeletions} onrecordsremoved={receiveRemovals} />{/if}
{#if showMemberDirectory}<ChatMemberDirectory apiBase={config.apiBase} selfId={user?.id} livePeople={connection === "connected" ? people : null} liveMatrixMembers={matrixMembers} roster={roster} initialSection={memberDirectoryMode === "browse" ? "presence" : "all"} initialQuery={directoryMentionQuery?.query ?? ""} onmention={user ? mentionFromDirectory : undefined} onclose={() => showMemberDirectory = false} />{/if}
{#snippet deliveryStatus(part: Delivery)}
	{#if part.retryAt === null}
		<button type="button" class="delivery-status delivery-retry" aria-label="发送失败，点击重试" title={part.sendError || "发送失败，点击重试"} onclick={() => retryDelivery(part.id)}>!</button>
	{:else}
		<span class="delivery-status delivery-spinner" aria-hidden="true"></span>
	{/if}
{/snippet}

{#snippet threadWindow()}
	{#if threadId}
		{#key threadId}
			<ChatMatrixDialogs {threadId} targetId={threadTargetId} initialRoot={messages.find(message => message.id === threadId) ?? null} {pollCard} {shareCard} {emojiMap} {blockedIds} {latestThreadMessage} {pendingThreadMessages} {deliveryStatus}
				loadThread={(id, before, around) => api(`/messages?thread=${id}${before ? `&before=${before}` : ""}${around ? `&around=${around}` : ""}`)}
				onclose={() => switchThread(null)} />
		{/key}
	{/if}
{/snippet}
{#snippet pinActions(message: ChatMessage)}
	<button class="pin-action" type="button" onclick={() => { pinsOpen = false; void locateMessage(message.id, { animate: true }); }}>跳到消息</button>
	{#if canManage}<button class="pin-action" type="button" disabled={actionBusy} onclick={() => void removePin(message.id)}>取消置顶</button>{/if}
{/snippet}
{#if pollDialog}
	<ChatMatrixDialogs {pollDialog} {pollCard} {emojiMap}
		canSend={Boolean(user && canSpeak && connection === "connected")}
		onsend={sendSpecial} onclose={() => { pollDialog = false; }} />
{/if}
{#if showSearch}<ChatSearch apiBase={config.apiBase} onclose={() => showSearch = false} onjump={(id) => void locateMessage(id)} />{/if}
{#if profilePersonId}<ChatProfileDialog apiBase={config.apiBase} personId={profilePersonId} onclose={() => profilePersonId = null} onupdated={receiveProfile} />{/if}

<div popover="manual" bind:this={avatarMenu} class="avatar-context-menu" data-chat-context-menu role="menu" aria-label="头像互动" style={`left:${menuX}px;top:${menuY}px`}>
	{#if menuPerson}<span class="context-person">{menuPerson.nick}</span><button type="button" role="menuitem" onclick={mention}><span aria-hidden="true">@</span>@他</button><button type="button" role="menuitem" onclick={poke} disabled={poking}><span aria-hidden="true">☞</span>拍一拍他</button>{#if user && menuPerson.id !== user.id}<button type="button" role="menuitem" onclick={() => menuPerson && void togglePersonalBlock(menuPerson)}><span aria-hidden="true">⊘</span>{blockedIds.includes(menuPerson.id) ? "解除屏蔽" : "屏蔽这位茶友"}</button>{/if}{/if}
</div>

<div popover="manual" bind:this={messageMenu} class="message-context-menu" data-chat-context-menu role="menu" tabindex="-1" aria-label={menuView === "reactions" ? "选择回应" : "消息操作"} style={`left:${menuX}px;top:${menuY}px`}>
	{#if menuDeliveryId}
		<button type="button" class="matrix-menu-item" role="menuitem" onclick={() => menuDeliveryId && void deleteDelivery(menuDeliveryId)}>{@render icon("trash", 15)}删除</button>
	{:else if menuMessage && menuView === "reactions"}
		<button type="button" class="matrix-menu-item" role="menuitem" onclick={() => void showMessageMenuView("actions")}><Icon icon="mingcute:left-line" /><span>返回消息操作</span></button>
		<div class="reaction-choices" role="group" aria-label="选择回应">{#each chatReactions as reaction (reaction.key)}<button type="button" role="menuitem" class:chosen={Boolean(user && menuMessage.reactions?.find((item) => item.emoji === reaction.key)?.actorIds.includes(user.id))} aria-label={`${reaction.label}${user && menuMessage.reactions?.find((item) => item.emoji === reaction.key)?.actorIds.includes(user.id) ? " 取消回应" : " 回应"}`} disabled={actionBusy} onclick={() => menuMessage && void reactTo(menuMessage, reaction.key)}><img src={reaction.image} alt="" width="52" height="52" /><span>{reaction.label}</span></button>{/each}</div>
	{:else if menuMessage}
		<span class="context-person" title={menuMessage.author.nick}>{menuMessage.author.nick} 的消息</span>
		<div class="message-menu-group" role="group" aria-label="互动">
			<button class="matrix-menu-item" type="button" role="menuitem" onclick={() => { if (menuMessage) quote(menuMessage); closeMessageMenu(); }}>{@render icon("reply", 16)}<span>回复这条消息</span></button>
			<button class="matrix-menu-item" type="button" role="menuitem" onclick={() => menuMessage && openThread(menuMessage)}><Icon icon="mingcute:comment-line" /><span>{menuMessage.threadRootId ? "查看讨论串" : "在讨论串中回复"}</span></button>
			<button class="matrix-menu-item" type="button" role="menuitem" aria-haspopup="menu" onclick={() => void showMessageMenuView("reactions")}>{@render icon("reaction", 16)}<span>回应</span><span class="reaction-arrow" aria-hidden="true">›</span></button>
		</div>
		<div class="message-menu-group" role="group" aria-label="复制与查看">
			{#if menuMessage.text.trim()}<button class="matrix-menu-item" type="button" role="menuitem" onclick={() => menuMessage && void copyMessageText(menuMessage)}><Icon icon="mingcute:copy-line" /><span>复制纯文本</span></button>{/if}
			<button class="matrix-menu-item" type="button" role="menuitem" onclick={() => menuMessage && void copyMessageLink(menuMessage)}><Icon icon="mingcute:link-line" /><span>复制茶室消息链接</span></button>
			{#if menuMessage.matrixURL}<button class="matrix-menu-item" type="button" role="menuitem" onclick={() => menuMessage && void openMatrixSource(menuMessage)}>{@render icon("code", 16)}<span>查看 Matrix 原文</span></button>{/if}
		</div>
		{#if canManage || canEdit(menuMessage) || canRetract(menuMessage)}
			<div class="message-menu-group" role="group" aria-label="消息管理">
				{#if canEdit(menuMessage)}<button type="button" class="matrix-menu-item" role="menuitem" onclick={() => menuMessage && openEdit(menuMessage)}>{@render icon("edit", 16)}<span>编辑消息</span></button>{/if}
				{#if canManage}
					{@const alreadyPinned = visiblePins.some(pin => pin.id === menuMessage?.id)}
					<button type="button" class="matrix-menu-item" role="menuitem" disabled={actionBusy} onclick={() => menuMessage && void (alreadyPinned ? removePin(menuMessage.id) : pin(menuMessage))}><img class="pin-glyph" src={pinIcon} alt="" width="18" height="18" /><span>{alreadyPinned ? "取消置顶" : "置顶消息"}</span></button>
				{/if}
				{#if canRetract(menuMessage)}<button class="matrix-menu-item" type="button" role="menuitem" disabled={actionBusy} onclick={() => menuMessage && void retract(menuMessage)}>{@render icon("undo", 16)}<span>撤回消息</span></button>{/if}
				{#if canManage}<button type="button" class="matrix-menu-item menu-delete" role="menuitem" disabled={actionBusy} onclick={() => menuMessage && confirmDeletion(menuMessage.id)}>{@render icon("trash", 16)}<span>删除消息</span></button>{/if}
			</div>
		{/if}
	{/if}
</div>

<dialog bind:this={matrixSourceDialog} class="identity-dialog matrix-source-dialog" aria-labelledby="tea-matrix-source-title" onclose={() => { matrixSourceRequest += 1; matrixSource = ""; }}>
	<div class="dialog-header">
		<h3 id="tea-matrix-source-title">Matrix 原文</h3>
		<button type="button" class="icon-button" aria-label="关闭 Matrix 原文" onclick={() => matrixSourceDialog.close()}>{@render icon("close")}</button>
	</div>
	{#if matrixSourceBusy}<p role="status">正在获取 Matrix 原文…</p>
	{:else if matrixSourceError}<p role="alert">{matrixSourceError}</p>
	{:else}<pre><code>{matrixSource}</code></pre>{/if}
</dialog>

<dialog bind:this={identityDialog} class="identity-dialog" onclose={() => { stopPopup?.(); identityError = ""; }}>
	<div class="dialog-header"><span class="empty-icon">{@render icon("cup", 28)}</span><button type="button" class="icon-button" aria-label="关闭进入茶室窗口" onclick={() => identityDialog.close()}>{@render icon("close")}</button></div><h3>欢迎来喝杯茶</h3><p class="dialog-description">填个姓名和邮箱，就可以开始聊天。</p>
	<form onsubmit={(event) => { event.preventDefault(); void joinGuest(); }}><label for="tea-nick">昵称 <span>最多 6 个字</span></label><input id="tea-nick" name="name" autocomplete="nickname" bind:value={nick} placeholder="你的名字或昵称" required maxlength="6" disabled={entering} /><label for="tea-email">邮箱 <span>不会公开显示</span></label><input id="tea-email" name="email" type="email" autocomplete="email" bind:value={email} placeholder="you@example.com" required maxlength="254" disabled={entering} /><label for="tea-website">网站 <span>选填，显示在个人主页</span></label><input id="tea-website" name="website" type="text" inputmode="url" autocomplete="url" bind:value={website} placeholder="https://你的博客地址" maxlength="1000" disabled={entering} />{#if identityError}<p class="identity-error" role="alert">{identityError}</p>{/if}<button type="submit" class="primary-button full" disabled={entering}>{entering ? "正在进入…" : "进入茶室"}{@render icon("login", 17)}</button></form>
	{#if walineURL}<div class="account-divider"><span>也可以使用 Waline 账号</span></div>{#if cachedAccount}<button type="button" class="account-button" disabled={entering} onclick={useSavedAccount}>以 {cachedAccount.display_name} 的账号进入</button>{/if}<button type="button" class="account-button" disabled={entering} onclick={openWaline}>Waline 账号登录 / 注册</button><p class="account-hint">同一邮箱共用茶室资料、聊天记录和网站绑定，切换登录方式无需重复填写。</p>{/if}
</dialog>

{#if showVoiceRecorder && user}<ChatVoiceRecorder onclose={() => showVoiceRecorder = false} onrecorded={queueVoice} />{/if}

<dialog
	bind:this={imageDialog}
	class="image-dialog"
	aria-label="聊天图片预览"
	style:--image-width={`${previewMessage?.image?.width || 280}px`}
	style:--image-ratio={(previewMessage?.image?.width || 1) / (previewMessage?.image?.height || 1)}
	style:--image-zoom={imageZoom}
	onclose={() => { previewMessage = null; imageZoom = 1; }}
>
	<header class="image-dialog-header">
		{#if previewMessage}<strong>{previewMessage.author.nick}</strong><time datetime={new Date(previewMessage.createdAt).toISOString()}>{sentAt(previewMessage.createdAt)}</time>{/if}
		<button type="button" class="icon-button" aria-label="关闭图片预览" onclick={() => imageDialog.close()}>{@render icon("close", 20)}</button>
	</header>
	{#if previewMessage?.image}<div class="image-dialog-body" use:zoomPreview><img src={previewMessage.image.url} width={previewMessage.image.width} height={previewMessage.image.height} alt={`${previewMessage.author.nick}发的图片大图`} /></div>{/if}
</dialog>

<style>
	.pin-count { margin-left: auto; padding: 2px 7px; border-radius: 999px; background: var(--card-bg); color: var(--tea-muted); white-space: nowrap; }
	.thread-indicator { grid-column: 2; justify-self: start; display: flex; align-items: center; gap: 5px; padding: 3px 9px; border: 1px solid var(--tea-line); border-radius: 999px; background: var(--tea-soft); color: var(--tea-accent); font-size: 11px; font-weight: 650; }
	.thread-indicator { position: relative; z-index: 1; margin-top: 4px; min-height: 27px; max-width: 100%; width: fit-content; cursor: pointer; }
	.thread-indicator:is(:hover, :focus-visible) { background: color-mix(in srgb, var(--primary) 19%, var(--card-bg)); }
	.thread-indicator strong { flex: none; }
	.thread-avatars { display: inline-flex; flex: none; padding-inline-start: 3px; }
	.thread-avatars :global(.chat-avatar.small) { width: 21px; height: 21px; margin-inline-start: -3px; padding: 0; border: 1px solid var(--card-bg); box-shadow: none; }
	.room-notices { position: relative; z-index: 2; }
	.thread-stage { position: relative; isolation: isolate; display: flex; flex-direction: column; flex: 1; min-height: 0; }
	.transcript-placeholder { position: absolute; inset: calc(var(--tea-transcript-nav-inset, 0px) + 20px) var(--tea-content-gutter) calc(var(--tea-composer-height, 126px) + var(--tea-composer-gap, 16px)); max-width: var(--tea-content-max); margin-inline: auto; overflow: hidden; pointer-events: none; }
	.composer-startup-placeholder { position: absolute; inset: 12px 16px; overflow: hidden; pointer-events: none; }
	.conversation {
		--wallpaper-edge: color-mix(in srgb, var(--card-bg) 90%, transparent);
		--wallpaper-center: color-mix(in srgb, var(--card-bg) 78%, transparent);
		background-image: linear-gradient(90deg, var(--wallpaper-edge), var(--wallpaper-center) 57%, var(--wallpaper-edge)), var(--tea-wallpaper);
		background-position: 0 0, 62% 43%;
		background-size: auto, cover;
		background-repeat: no-repeat;
		background-clip: padding-box;
	}
	:global(.dark) .conversation {
		--wallpaper-edge: color-mix(in srgb, var(--card-bg) 92%, transparent);
		--wallpaper-center: color-mix(in srgb, var(--card-bg) 82%, transparent);
	}
	@container (max-width: 767px) {
		.conversation { --wallpaper-center: color-mix(in srgb, var(--card-bg) 86%, transparent); }
		:global(.dark) .conversation { --wallpaper-center: color-mix(in srgb, var(--card-bg) 88%, transparent); }
	}
	@media (forced-colors: active) { .conversation { background-image: none; } }
	.thread-stage:not(.thread-active) > .message-feed { transition: opacity .24s ease-out .07s; }
	@media (prefers-reduced-motion: reduce) { .thread-stage > .message-feed { transition: none; } }
	.thread-stage:has(> :global(.thread-panel)) > .reading-summary { visibility: hidden; }
	.own .thread-indicator { margin-left: auto; }
	.composer-dock.in-thread { z-index: 14; }

	.composer-held .composer-content { display: flex; flex-direction: column; height: 100%; }
	.composer-held .composer-bottom { margin-top: auto; }
	.composer-held .queued-parts { position: absolute; z-index: 4; inset: auto 0 calc(100% + 6px); margin: 0; padding: 8px 12px; max-height: min(210px, 30dvh); border: 1px solid var(--tea-line); border-radius: 16px; background: var(--card-bg); box-shadow: 0 8px 28px #8198bc30; }
	.typing-status { display: flex; align-items: center; gap: 7px; max-width: 100%; padding: 3px 9px; border: 1px solid var(--tea-line); border-radius: 999px; background: var(--tea-soft); color: var(--tea-accent); font-size: 11px; }
	.typing-dots { display: inline-flex; gap: 3px; }
	.typing-dots i { width: 4px; height: 4px; border-radius: 50%; background: currentColor; animation: tea-typing 1.2s ease-in-out infinite; }
	.typing-dots i:nth-child(2) { animation-delay: .15s; } .typing-dots i:nth-child(3) { animation-delay: .3s; }
	@keyframes tea-typing { 0%, 65%, 100% { opacity: .48; } 30% { opacity: 1; transform: translateY(-2px); } }
	@media (prefers-reduced-motion: reduce) { .typing-dots i { animation: none; } }
	.queued-voice { min-width: 0; }.queued-voice small { display: block; margin-top: 4px; color: var(--tea-muted); font-size: 10px; }.voice-tool { color: var(--tea-accent); }
	.tea-room { --tea-text: var(--deep-text, #263044); --tea-muted: var(--content-meta, #687386); --tea-line: color-mix(in srgb, var(--tea-text) 9%, transparent); --tea-soft: color-mix(in srgb, var(--primary) 7%, var(--card-bg)); --tea-accent: color-mix(in srgb, var(--primary) 73%, var(--tea-text)); --tea-sidebar-width: 270px; --tea-content-max: 960px; --tea-content-gutter: 24px; --tea-header-height: 56px; container-type: inline-size; color: var(--tea-text); }
	:global(.dark) .tea-room { --tea-text: #e7ebf1; }
	.tea-room button, .identity-dialog button { cursor: pointer; transition: background .18s, color .18s; }
	.tea-room button:disabled, .identity-dialog button:disabled { cursor: not-allowed; opacity: .5; }
	.tea-room button:focus-visible, .identity-dialog button:focus-visible, input:focus-visible, textarea:focus-visible, .message-feed:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	.tea-window { position: relative; border: 0; border-radius: 0; background: transparent; box-shadow: none; overflow: visible; }
	.room-toolbar {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 12px;
		min-height: var(--tea-header-height);
		padding: 6px var(--tea-content-gutter);
		background: linear-gradient(110deg, #fffafcf7, #f5faffed 65%, #fffcf9f5);
		box-shadow: inset 0 -1px var(--tea-line);
	}
	:global(.dark) .room-toolbar { background: linear-gradient(110deg, #28293bf5, #1e2d43f5); }
	.room-title { grid-column: 2; display: flex; align-items: center; justify-content: center; gap: 14px; }
	.room-title h2 { font-family: var(--font-active-sans); font-size: 23px; line-height: 1.35; font-weight: 700; color: #354f74; margin: 0; letter-spacing: .065em; white-space: nowrap; }
	.room-title .title-blossom { flex-shrink: 0; filter: drop-shadow(0 2px 0 #fff9); }
	.room-title .title-blossom:last-child { transform: rotate(14deg); }
	:global(.dark) .room-title h2 { color: #e6ecff; }
	.room-toolbar-actions { grid-column: 3; justify-self: end; display: flex; align-items: center; gap: 8px; }
	@container (max-width: 1240px) {
		.room-toolbar { grid-template-columns: minmax(0, 1fr) auto; }
		.room-title { grid-column: 1; justify-self: start; gap: 8px; }
		.room-title h2 { font-size: 21px; }
		.room-toolbar-actions { grid-column: 2; }
	}
	.pinned-message-bar { display: flex; align-items: center; gap: 8px; padding: 8px 14px; }
	.pinned-message-bar { border-bottom: 1px solid var(--tea-line); background: rgb(255 255 255 / 70%); }
	:global(.dark) .pinned-message-bar { background: rgb(0 0 0 / 36%); }
	.pinned-message-jump { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; padding: 5px 7px; color: var(--tea-text); text-align: left; font-size: 11px; }
	.pin-glyph { display: inline-block; flex-shrink: 0; width: 18px; height: 18px; object-fit: contain; vertical-align: middle; }
	.message-context-menu .pin-glyph { margin-inline-end: 5px; }
	.pinned-label { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; color: var(--tea-accent); font-weight: 650; }
	.pinned-copy { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tea-muted); }
	.pinned-copy strong { color: var(--tea-text); }
	.pin-action { flex-shrink: 0; padding: 5px 8px; color: var(--tea-accent); font-size: 11px; }
	.pinned-message-jump:hover, .pin-action:hover { background: var(--tea-soft); border-radius: 8px; }
	.connection { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--tea-muted); white-space: nowrap; }
	.connection i { width: 6px; height: 6px; border-radius: 50%; background: #9a9aa0; }
	.connection.ready i { background: #46a385; }
	.people-toggle { display: flex; align-items: center; gap: 6px; color: var(--tea-muted); padding: 6px; font-size: 12px; }
	.record-manager-toggle { flex-shrink: 0; border-radius: 7px; padding: 7px 9px; background: var(--tea-soft); color: var(--tea-accent); font-size: 12px; white-space: nowrap; }
	.tea-body { display: grid; grid-template-columns: var(--tea-sidebar-width) minmax(0, 1fr); gap: 8px; margin-left: -14px; }
	.conversation { position: relative; min-width: 0; display: flex; flex-direction: column; border: 3px solid #ffffffed; border-radius: 24px; background-color: var(--card-bg); box-shadow: 0 0 0 1px #cbd8ee66, 0 8px 28px #8198bc1a, 0 18px 50px #b8c5de14; overflow: hidden; }
	:global(.dark) .conversation { border-color: #dbe6ff45; box-shadow: 0 0 0 1px #b6c8ed24, 0 12px 36px #101a3340; }
	.message-feed { height: 430px; min-height: 280px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--tea-line) transparent; padding: 20px; scroll-padding: 20px; }
	.empty-state { min-height: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 12px; }
	.empty-icon { width: 66px; height: 66px; display: grid; place-items: center; color: var(--tea-accent, var(--primary)); background: var(--tea-soft, var(--btn-regular-bg)); border-radius: 23px; margin-bottom: 19px; }
	.empty-state h4 { margin: 0 0 10px; font-size: 17px; font-weight: 600; }
	.empty-state p { font-size: 12px; color: var(--tea-muted); max-width: 260px; margin: 0; line-height: 1.9; }
	.state-illustration { display: block; width: var(--tea-state-image-size, 100px); height: var(--tea-state-image-size, 100px); flex-shrink: 0; margin: 0 auto 16px; object-fit: contain; }
	.quiet-button { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 9px 18px; margin-top: 22px; border: 1px solid color-mix(in srgb, var(--primary) 24%, transparent); border-radius: 999px; font-size: 12px; font-weight: 500; color: var(--tea-accent); background: color-mix(in srgb, var(--card-bg) 75%, transparent); box-shadow: inset 0 1px 0 #fff9, 0 3px 10px #8198bc14; backdrop-filter: blur(10px); transition: transform .2s, background .2s, box-shadow .2s; }
	.quiet-button :global(svg) { transition: transform .25s; }
	@media (hover: hover) and (pointer: fine) { .quiet-button:hover { transform: translateY(-2px); background: var(--tea-soft); box-shadow: inset 0 1px 0 #fff9, 0 5px 14px #8198bc26; } .quiet-button:hover :global(svg) { transform: rotate(-35deg); } }
	.quiet-button:active { transform: scale(.96); }
	.history-button { display: block; margin: 0 auto 20px; color: var(--tea-accent); font-size: 11px; padding: 6px 12px; border-radius: 20px; background: var(--tea-soft); }
	.history-loading { display: grid; place-items: center; height: 24px; }
	.beginning { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 10px; padding: 0 0 12px; }
	.beginning-pill, .day-divider > span { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border: 1px solid #e9d4c97a; border-radius: 999px; background: color-mix(in srgb, var(--card-bg) 62%, transparent); color: color-mix(in srgb, var(--tea-muted) 82%, var(--primary)); box-shadow: 0 2px 8px #bca3b51a, inset 0 1px 0 #fff9; backdrop-filter: blur(8px) saturate(115%); line-height: 1.5; font-weight: 500; letter-spacing: .04em; white-space: nowrap; }
	.beginning-pill { padding: 2px 12px; }
	.beginning-flower { display: inline-flex; align-items: center; opacity: .48; }
	.beginning-flower :global(svg) { width: 13px; height: 13px; filter: none; }
	:global(.dark) .beginning-pill, :global(.dark) .day-divider > span { border-color: #b8a6c23d; background: color-mix(in srgb, var(--card-bg) 70%, transparent); box-shadow: 0 2px 8px #0002, inset 0 1px 0 #ffffff0d; }
	.day-divider { display: flex; align-items: center; gap: 12px; color: var(--tea-muted); font-size: 10px; margin: 14px 0 23px; }
	.day-divider > span { padding: 3px 14px; font-size: 11px; }
	.day-divider::before, .day-divider::after { content: ""; height: 1px; background: var(--tea-line); flex: 1; }
	.message { --tea-avatar-size: 40px; display: grid; grid-template-columns: var(--tea-avatar-size) minmax(0, 1fr) var(--tea-avatar-size); column-gap: 12px; row-gap: 6px; margin-bottom: var(--tea-message-spacing, 16px); align-items: start; }
	.message-content, .own .message-content { display: contents; }
	.message > :global(.avatar-profile-link) { --chat-avatar-surface: transparent; grid-column: 1; grid-row: 1 / span 2; }
	.message-byline, .message-bubble, .deleted-message, .message-reactions, .message-actions { grid-column: 2; min-width: 0; max-width: min(100%, 560px); justify-self: start; }
	.message-byline { grid-row: 1; display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin: 0; min-height: 18px; }
	.message-byline strong { display: inline-flex; align-items: center; min-width: 0; font-size: 11px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
	.message-byline time { font-size: 9px; color: var(--tea-muted); }
	.message-bubble { --bubble-color: #fff; position: relative; grid-row: 2; box-sizing: border-box; background: var(--bubble-color); border-radius: 11px; padding: 10px 13px; width: fit-content; }
	.message-bubble::before { content: ""; position: absolute; top: 14px; left: -5px; width: 10px; height: 10px; border-radius: 2px; transform: rotate(45deg); background: var(--bubble-color); pointer-events: none; }
	.own > :global(.avatar-profile-link) { grid-column: 3; }
	.own .message-byline, .own .message-bubble, .own .deleted-message, .own .message-reactions, .own .message-actions { justify-self: end; }
	.own .message-byline, .own .message-actions { justify-content: flex-end; }
	:global(.dark) .message-bubble { --bubble-color: color-mix(in srgb, var(--tea-text) 4%, var(--card-bg)); }
	:global(.dark) .own .message-bubble { --bubble-color: var(--tea-soft); }
	.own .message-bubble::before { left: auto; right: -5px; }
	.quoted-message {
		display: flex;
		align-items: center;
		gap: 6px;
		width: fit-content;
		max-width: 100%;
		min-height: 24px;
		margin-bottom: 4px;
		padding: 2px 7px;
		border: 0;
		border-radius: 6px;
		background: color-mix(in srgb, var(--tea-text) 5%, transparent);
		color: var(--tea-muted);
		font: inherit;
		font-size: 12px;
		line-height: 1.4;
		text-align: start;
		transition: background-color .15s;
	}
	.quoted-message strong, .quoted-message span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.quoted-message strong { flex: 0 1 auto; max-width: 42%; color: var(--tea-text); font-weight: 600; }
	.quote-icon { display: flex; flex: none; color: var(--tea-accent); }
	.quote-action { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.image-bubble .quoted-message { background-color: var(--card-bg); }
	.quoted-message:hover, .quoted-message:focus-visible { background: color-mix(in srgb, var(--tea-accent) 12%, var(--card-bg)); }
	.quoted-message:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	.message-actions { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 2px; margin-inline: 0; padding: 3px; border: 1px solid color-mix(in srgb, var(--tea-accent) 14%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--card-bg) 88%, var(--tea-soft)); box-shadow: 0 2px 8px color-mix(in srgb, var(--tea-accent) 7%, transparent); }
	.message-actions button { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 26px; padding: 4px 8px; border-radius: 999px; background: transparent; font-size: 11px; font-weight: 500; line-height: 1; color: var(--tea-muted); transition: background .15s, color .15s; }
	.message-actions button:hover, .message-actions button:focus-visible { color: var(--tea-accent); background: var(--tea-soft); }
	.message-actions button:focus-visible { outline: 2px solid color-mix(in srgb, var(--tea-accent) 35%, transparent); outline-offset: -1px; }
	.message-actions .message-delete:hover, .message-actions .message-delete:focus-visible { color: #b7607b; background: color-mix(in srgb, #e7a4ba 16%, transparent); }
	.message-body { display: block; grid-column: 2; grid-row: 2; width: 100%; min-width: 0; justify-self: start; }
	.own .message-body { justify-self: end; }
	.message-main { display: flex; flex-wrap: nowrap; align-items: center; gap: 6px 10px; width: 100%; min-width: 0; }
	.own .message-main { justify-content: flex-end; padding-inline-start: 34px; }
	.message-main > .message-bubble { order: 1; flex: 0 1 auto; width: fit-content; max-width: calc(75% - 5px); min-width: 0; }
	.message-main > .xiaoai-summary-bubble { max-width: min(100%, 560px); width: min(100%, 560px); }
	.xiaoai-summary-bubble .quoted-message { margin-bottom: 10px; }
	.message-main > .message-actions { order: 2; flex: 0 0 auto; width: fit-content; margin: 0; }
	.own .message-bubble > .message-actions { position: absolute; inset-inline-end: 100%; inset-block-start: 50%; translate: 0 -50%; z-index: 1; margin-inline-end: 8px; width: max-content; max-width: none; white-space: nowrap; }
	.own .message-main > .message-bubble { order: 2; }
	.message-meta { display: flex; align-items: center; gap: 4px; width: fit-content; max-width: 100%; margin-top: 2px; }
	.message-meta.receipt-space { min-block-size: var(--tea-receipt-height, 24px); }
	@media (pointer: coarse) { .message-meta.receipt-space { --tea-receipt-height: 36px; } }
	.own .message-meta { margin-inline-start: auto; }
	.edited-message { color: var(--tea-muted); font-size: 10px; white-space: nowrap; }
	.message-body > .message-reactions { display: flex; width: fit-content; max-width: 100%; margin-top: 6px; }
	.own .message-reactions { justify-content: flex-end; margin-left: auto; }
	.message.has-continuation { margin-bottom: 6px; }
	.continuation .message-body { grid-row: 1; }
	.continuation .message-bubble { grid-row: 1; }
	.continuation .message-bubble::before { display: none; }
	.continuation .message-reactions { grid-row: 2; }
	.deleted-message { grid-row: 2; margin: 0; color: var(--tea-muted); font-size: 11px; font-style: italic; }
	.composer-dock { position: absolute; z-index: 3; left: var(--tea-composer-left, var(--tea-content-gutter)); bottom: var(--tea-composer-gap, 16px); width: var(--tea-composer-width, calc(100% - 2 * var(--tea-content-gutter))); pointer-events: none; }
	.composer-dock:where(.emoji-open, .share-open, :has(.mention-picker)) { z-index: 6; }
	.composer-dock > * { pointer-events: auto; }
	.composer-dock > .composer-notices { position: absolute; inset-inline: 0; bottom: calc(100% + 8px); display: grid; justify-items: start; gap: 6px; pointer-events: none; }
	.mobile-room-actions { display: none; }
	.composer { position: relative; box-sizing: border-box; width: 100%; margin: 0; padding: 12px 16px; border: 1px solid #e5cddc80; border-radius: 20px; background: linear-gradient(125deg, #fffffff2, #fff3f8ed 52%, #fffffff0); box-shadow: inset 0 1px 0 #fffffff0, 0 3px 12px #b78ba31a, 0 1px 3px #b895a61a; transition: border-color .18s, box-shadow .18s; }
	.composer:focus-within { border-color: color-mix(in srgb, var(--primary) 35%, #e5cddc80); box-shadow: inset 0 1px 0 #fffffff0, 0 4px 15px color-mix(in srgb, var(--primary) 10%, transparent); }



	:global(.dark) .composer { border-color: #d1b9db30; background: linear-gradient(125deg, #34374bf2, #302c42ed 52%, #292f43f0); box-shadow: inset 0 1px 0 #ffffff1f, 0 3px 14px #080d242b; }
	:global(.dark) .composer:focus-within { border-color: color-mix(in srgb, var(--primary) 40%, #d1b9db30); box-shadow: inset 0 1px 0 #ffffff26, 0 4px 15px #080d2440; }
	.mention-picker { position: absolute; bottom: calc(100% + 6px); left: 8px; display: flex; flex-direction: column; box-sizing: border-box; width: min(340px, calc(100% - 16px)); max-width: calc(100vw - 16px); max-height: min(430px, calc(100dvh - 110px)); z-index: 8; border: 1px solid var(--tea-line); border-radius: 12px; background: var(--card-bg); box-shadow: 0 8px 28px #0002; overflow: hidden; }
	.mention-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; font-size: 12px; color: var(--tea-text); }
	.mention-heading span { max-width: 70%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--tea-muted); }
	.mention-meta.bot-online { color: var(--tea-accent); }
	.bot-online::before { display: inline-block; width: 6px; height: 6px; margin-inline-end: 5px; border-radius: 50%; background: #65a886; content: ""; vertical-align: 1px; }
	.mention-picker ul { flex: 0 1 auto; min-height: 0; list-style: none; margin: 0; padding: 4px; max-height: min(322px, calc(100dvh - 210px)); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
	.mention-option { display: flex; align-items: center; box-sizing: border-box; min-width: 0; gap: 9px; width: 100%; padding: 5px 8px; border-radius: 8px; text-align: start; background: transparent; }
	.mention-option.active:not(:disabled), .mention-option:not(:disabled):hover { background: var(--tea-soft); }
	.mention-option:disabled { cursor: default; opacity: .72; }
	.mention-option strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
	.mention-meta { flex: 0 1 42%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: end; font-size: 11px; color: var(--tea-muted); }
	.mention-picker p { padding: 8px 12px 14px; margin: 0; font-size: 12px; color: var(--tea-muted); }
	.mention-status { flex: 0 0 auto; }
	.mention-load-more, .mention-browse { flex: 0 0 auto; align-self: stretch; box-sizing: border-box; min-width: 0; min-height: 34px; margin: 4px 8px; padding: 7px 10px; border: 1px solid var(--tea-line); border-radius: 8px; background: var(--tea-soft); color: var(--tea-accent); font-size: 11px; line-height: 1.45; text-align: center; white-space: normal; overflow-wrap: anywhere; }
	.mention-load-more:focus-visible, .mention-browse:focus-visible { outline: 2px solid var(--tea-accent); outline-offset: 1px; }
	.composer textarea { width: 100%; resize: vertical; min-height: 55px; max-height: 150px; background: transparent; color: var(--tea-text); font: inherit; font-size: 13px; line-height: 1.7; border: 0; padding: 0; }
	.composer textarea::placeholder { color: var(--tea-muted); opacity: .7; }
	.composer textarea:focus-visible { outline: none; }
	#tea-message-input { display: block; min-height: 0; max-height: none; overflow-x: hidden; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--tea-line) transparent; }
	.composer-bottom, .composer-tools, .send-actions { display: flex; align-items: center; gap: 9px; }
	.composer-bottom { justify-content: space-between; margin-top: 4px; }
	.composer-tools { position: relative; }
	.composer-tools > .icon-button { width: 36px; height: 36px; border-radius: 50%; color: var(--tea-accent); }
	.icon-button { display: inline-grid; place-items: center; padding: 6px; color: var(--tea-muted, var(--content-meta)); border-radius: 7px; flex-shrink: 0; }
	.icon-button:hover { background: var(--tea-soft, var(--btn-regular-bg)); }
	.composer-tools > .composer-tool { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; padding: 0; line-height: 0; border: 1px solid transparent; background: transparent; transition: background .2s, border-color .2s, box-shadow .2s, transform .2s, opacity .15s; }
	.composer-more-button { --tool-tint: #a8c9e1; }
	.composer-more-button img { display: block; object-fit: contain; }
	.composer-more-menu { position: absolute; z-index: 9; inset: auto auto calc(100% + 10px) 0; min-width: 154px; max-width: calc(100vw - 40px); padding: 5px; border: 1px solid var(--tea-line); border-radius: 15px; background: var(--card-bg); box-shadow: 0 8px 24px #537bae26; }
	.composer-more-menu button { display: flex; width: 100%; align-items: center; gap: 9px; min-height: 38px; padding: 5px 10px; border-radius: 10px; color: var(--tea-text); white-space: nowrap; font-size: 12px; text-align: left; }
	.composer-more-menu button:is(:hover, :focus-visible) { background: var(--tea-soft); }
	.composer-more-menu img { flex: none; object-fit: contain; }
	.composer-tools > .emoji-tool { --tool-tint: #eab8cc; }
	.composer-tools > .image-tool { --tool-tint: #a8c9e1; }
	.composer-tool[aria-expanded="true"] { border-color: color-mix(in srgb, var(--tool-tint) 65%, transparent); background: color-mix(in srgb, var(--tool-tint) 18%, transparent); }
	@media (hover: hover) and (pointer: fine) { .composer-tools > .composer-tool:enabled:hover { border-color: color-mix(in srgb, var(--tool-tint) 60%, transparent); background: color-mix(in srgb, var(--tool-tint) 16%, #ffffff70); box-shadow: 0 3px 8px color-mix(in srgb, var(--tool-tint) 25%, transparent); } :global(.dark) .composer-tools > .composer-tool:enabled:hover { background: color-mix(in srgb, var(--tool-tint) 15%, transparent); } }
	.composer-tools > .composer-tool:enabled:active { transform: scale(.92); background: color-mix(in srgb, var(--tool-tint) 24%, transparent); box-shadow: none; }
	@media (prefers-reduced-motion: reduce) { .composer-tools > .composer-tool { transition: none; } .composer-tools > .composer-tool:enabled:hover, .composer-tools > .composer-tool:enabled:active { transform: none; } }
	.keyboard-hint, .word-count { color: var(--tea-muted); font-size: 9px; }
	.primary-button, .send-button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border-radius: 9px; background: var(--tea-accent, var(--primary)); color: var(--card-bg); font-size: 12px; font-weight: 600; padding: 10px 15px; white-space: nowrap; }
	.primary-button:hover { filter: brightness(.96); }
	.composer .send-button { position: relative; padding: 10px 18px; border: 1px solid #c4d8ee99; border-radius: 999px; background: #ffffffc4; backdrop-filter: blur(10px); color: #5a7eaf; box-shadow: 0 2px 9px #8e9bb51c, inset 0 1px 0 #fff; transition: transform .2s cubic-bezier(.2,.7,.3,1), background .2s, border-color .2s, box-shadow .2s, color .2s; }
	.composer .send-button:disabled { opacity: .65; background: #ffffff70; color: #8698b5; }
	:global(.dark) .composer .send-button { background: #263550c9; border-color: #c6d5ef35; color: #d9e3f8; box-shadow: inset 0 1px 0 #ffffff12; }
	:global(.dark) .composer .send-button:disabled { background: #26355080; color: #9ba8c0; }
	.reply-preview { display: flex; gap: 7px; align-items: center; font-size: 11px; color: var(--tea-muted); padding: 5px 0 10px; }
	.reply-preview > span { flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.join-prompt { display: flex; align-items: center; gap: 12px; min-height: 56px; }
	.join-prompt .primary-button { min-height: 42px; border-radius: 13px; }
	.join-prompt .join-icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 15px; background: var(--tea-soft); }
	.tea-sidebar .roster-close { display: none; }
	@container (max-width: 960px) {
		.tea-sidebar.expanded .roster-close {
			display: grid;
			place-items: center;
			position: absolute;
			z-index: 2;
			top: 15px;
			right: 15px;
			width: 36px;
			height: 36px;
			background: var(--card-bg);
			border-radius: 50%;
			color: var(--tea-accent);
			box-shadow: 0 2px 10px #12243e26;
		}
	}
	.join-icon { color: var(--tea-accent); }
	.join-prompt > div { flex: 1; }
	.join-prompt strong { font-size: 13px; font-weight: 600; }
	.join-prompt p { font-size: 10px; color: var(--tea-muted); margin: 5px 0 0; line-height: 1.6; }
	.tea-sidebar { min-width: 0; display: flex; flex-direction: column; gap: 12px; background: transparent; padding: 0 8px; }
	.sidebar-section { flex-shrink: 0; margin-bottom: 0; padding-inline: 0; }
	.sidebar-muted { font-size: 11px; color: var(--tea-muted); line-height: 1.9; margin: 0; }
	.people-list { list-style: none; padding: 0; margin: 0; }
	.roster-layers { display: grid; }
	.roster-layers > * { grid-area: 1 / 1; min-width: 0; }
	.people-list li { min-block-size: 39px; padding: 3px 0; }
	.people-list li + li { position: relative; }
	.people-list li + li::before { content: ""; position: absolute; inset: 0 0 auto; height: 1px; background: repeating-linear-gradient(to right, var(--roster-divider) 0 4px, transparent 4px 8px); pointer-events: none; }
	.sidebar-section.people-card { --roster-muted: var(--people-muted); --roster-divider: #dce5ef; --people-ink: #465570; --people-muted: #69758b; padding: 10px 16px 8px; border: 1px solid #e2e9f1; border-radius: 16px; background: #fff; color: var(--people-ink); box-shadow: 0 2px 8px #5772980b; }
	.sidebar-heading { display: flex; align-items: center; gap: 8px; padding-bottom: 8px; margin-bottom: 4px; border-bottom: 1px solid #ebeff5; }
	.sidebar-heading h4 { flex: 1; margin: 0; font-size: 14px; font-weight: 650; }
	.roster-icon { display: grid; place-items: center; flex: 0 0 28px; height: 28px; border-radius: 9px; background: #edf4fd; color: #5278aa; }
	.roster-count { display: inline-flex; align-items: center; gap: 5px; font-size: 10px; font-weight: 600; color: var(--people-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
	.roster-count::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: #a2aec1; }
	.roster-count.active::before { background: #479b72; box-shadow: 0 0 0 2px #479b7224; }
	.people-card .sidebar-muted { padding: 8px 0 5px; color: var(--people-muted); }
	.view-all-members { display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 32px; margin: 6px 0 4px; padding: 6px 12px; border: 1px solid #e3ebf5; border-radius: 999px; background: #f5f8fc; color: var(--people-ink); font-size: 11px; line-height: 18px; white-space: nowrap; transition: background .18s, border-color .18s, color .18s; }
	.view-all-members:focus-visible { outline: 2px solid var(--tea-accent); outline-offset: 2px; }
	@media (hover: hover) { .view-all-members:hover { color: var(--tea-accent); border-color: #c4d7ed; background: #edf4fc; } }
	@media (pointer: coarse) { .view-all-members { min-height: 44px; } }
	:global(.dark) .people-card { --roster-divider: #34435c; --people-ink: #e1e9f7; --people-muted: #a9b6cc; border-color: #40516d; background: #26334a; box-shadow: 0 4px 13px #0002; }
	:global(.dark) .sidebar-heading { border-color: #3b4b65; }
	:global(.dark) .roster-icon { background: #344b6c; color: #bbd4f8; }
	:global(.dark) .view-all-members { border-color: #435574; background: #30425e; }
	@media (hover: hover) { :global(.dark) .view-all-members:hover { border-color: #6981a4; background: #3a5276; } }
	.chat-status { display: flex; gap: 8px; align-items: center; max-width: min(100%, 440px); padding: 7px 12px; border: 1px solid var(--tea-line); border-radius: 10px; background: var(--tea-soft); color: var(--tea-muted); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
	.chat-status button { flex-shrink: 0; pointer-events: auto; color: var(--tea-accent); }
	.new-messages { justify-self: center; pointer-events: auto; display: flex; gap: 8px; align-items: center; margin: 0; border: 1px solid color-mix(in srgb, var(--tea-line) 78%, #ffffff); border-radius: 999px; background: color-mix(in srgb, var(--card-bg) 88%, var(--tea-soft)); color: var(--tea-accent); padding: 8px 14px; box-shadow: 0 6px 20px #53698820, inset 0 1px 0 #ffffffb8; backdrop-filter: blur(14px) saturate(1.15); font-size: 12px; font-weight: 600; white-space: nowrap; }
	.new-messages:hover { border-color: color-mix(in srgb, var(--tea-accent) 35%, var(--tea-line)); background: color-mix(in srgb, var(--card-bg) 76%, var(--tea-soft)); }
	.new-messages:focus-visible { outline: 2px solid color-mix(in srgb, var(--tea-accent) 45%, transparent); outline-offset: 2px; }
	:global(.dark) .new-messages { border-color: #d9b9d04a; background: color-mix(in srgb, var(--card-bg) 84%, #3b3850); color: var(--tea-accent); box-shadow: 0 6px 20px #0003, inset 0 1px 0 #ffffff12; }
	@media (prefers-reduced-motion: reduce) { .new-messages { transition: none; } }
	.identity-dialog { --tea-accent: color-mix(in srgb, var(--primary) 73%, var(--deep-text, #263044)); --tea-soft: var(--btn-regular-bg); width: min(420px, calc(100vw - 32px)); max-height: calc(100dvh - 40px); padding: 28px; border: 1px solid var(--line-divider); border-radius: 20px; margin: auto; color: var(--deep-text, #263044); background: var(--card-bg); box-shadow: 0 25px 90px #0003; }
	:global(.dark) .identity-dialog { color: #e7ebf1; --tea-accent: var(--primary); }
	.identity-dialog::backdrop { background: #131d3555; backdrop-filter: blur(5px); }
	.edit-error { margin: 2px 0; font-size: 12px; color: var(--tea-muted); }
	.dialog-header { display: flex; justify-content: space-between; align-items: flex-start; }
	.dialog-header .empty-icon { width: 50px; height: 50px; border-radius: 17px; margin-bottom: 20px; }
	.identity-dialog h3 { font-size: 24px; font-weight: 650; margin: 0 0 8px; }
	.dialog-description { font-size: 12px; color: var(--content-meta); margin: 0 0 25px; line-height: 1.7; }
	.identity-dialog label { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 8px; }
	.identity-dialog label span { color: var(--content-meta); font-size: 10px; }
	.identity-dialog input { width: 100%; background: var(--tea-soft); border: 1px solid transparent; color: inherit; border-radius: 9px; padding: 12px 13px; font-size: 13px; margin-bottom: 18px; }
	.full { width: 100%; margin-top: 2px; padding: 12px; }
	.account-divider { display: flex; align-items: center; gap: 12px; font-size: 10px; color: var(--content-meta); margin: 24px 0 16px; }
	.account-divider::before, .account-divider::after { content: ""; flex: 1; height: 1px; background: var(--line-divider); }
	.account-button { display: block; width: 100%; border: 1px solid var(--line-divider); border-radius: 9px; padding: 11px; font-size: 12px; margin-top: 8px; }
	.account-button:hover { background: var(--tea-soft); }
	.account-hint { font-size: 10px; color: var(--content-meta); line-height: 1.8; text-align: center; margin: 13px 0 0; }
	.identity-error { color: #c24e4e; font-size: 11px; line-height: 1.7; margin: -4px 0 12px; }
	.room-presence, .room-toolbar .record-manager-toggle { display: inline-flex; align-items: center; border: 1px solid #ffffffe6; background: #ffffffc4; border-radius: 999px; box-shadow: 0 2px 9px #8e9bb51c, inset 0 1px 0 #fff; transition: transform .2s cubic-bezier(.2,.7,.3,1), background .2s, border-color .2s, box-shadow .2s, color .2s; }
	.room-presence { gap: 10px; padding: 4px 8px 4px 12px; }
	.room-toolbar .record-manager-toggle { gap: 6px; padding: 8px 12px; color: #426799; font-size: 12px; }
	.room-toolbar .logout-toggle { gap: 4px; padding-inline: 10px 12px; color: #6986ab; }
	.room-toolbar .connection, .room-toolbar .people-toggle { color: #64738e; font-size: 11px; }
	.room-toolbar .people-toggle { padding: 3px; gap: 5px; border-radius: 999px; transition: background .18s, color .18s; }
	.room-presence:has(.people-toggle:focus-visible) { outline: 2px solid var(--primary); outline-offset: 3px; }
	.room-toolbar .people-toggle:focus-visible { outline: none; }
	@media (hover: hover) and (pointer: fine) {
		.room-presence:hover, .room-toolbar .record-manager-toggle:hover, .composer .send-button:enabled:hover { transform: translateY(-2px); border-color: #aac9ee99; background: #fffffff0; box-shadow: 0 6px 16px #6e91c02b, inset 0 1px 0 #fff; }
		.composer .send-button:disabled:hover { border-color: #aac9ee99; background: #ffffffa6; box-shadow: 0 3px 12px #6e91c01a, inset 0 1px 0 #fff; }
		.room-toolbar .people-toggle:hover { background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--tea-accent); }
		:global(.dark) .room-presence:hover, :global(.dark) .room-toolbar .record-manager-toggle:hover, :global(.dark) .composer .send-button:enabled:hover { border-color: #b9d4ff6b; background: #334b70e0; box-shadow: 0 6px 16px #0b142a45, inset 0 1px 0 #ffffff26; }
		:global(.dark) .composer .send-button:disabled:hover { border-color: #b9d4ff47; background: #334b7080; box-shadow: 0 3px 12px #0b142a2b, inset 0 1px 0 #ffffff1a; }
	}
	.room-presence:has(.people-toggle:active), .room-toolbar .record-manager-toggle:active, .composer .send-button:enabled:active { transform: translateY(0) scale(.96); box-shadow: 0 1px 4px #6e91c01f, inset 0 1px 3px #647da31a; transition-duration: .1s; }
	.room-toolbar .connection i { width: 5px; height: 5px; }
	.room-toolbar .connection.ready i { background: #5db791; box-shadow: 0 0 0 3px #6abf9b10; }
	:global(.dark) .room-presence, :global(.dark) .room-toolbar .record-manager-toggle { background: #263550c9; border-color: #c6d5ef35; box-shadow: inset 0 1px 0 #ffffff12; }
	:global(.dark) .room-toolbar .connection, :global(.dark) .room-toolbar .people-toggle, :global(.dark) .room-toolbar .record-manager-toggle { color: #d9e3f8; }
	.connection, .people-toggle { font-size: 12px; }
	.conversation { grid-column: 2; grid-row: 1; }
	.tea-sidebar { grid-column: 1; grid-row: 1; }
	.message-feed { padding: 20px var(--tea-content-gutter) calc(var(--tea-composer-height, 126px) + var(--tea-composer-gap, 16px) + 24px); scroll-padding-bottom: calc(var(--tea-composer-height, 126px) + var(--tea-composer-gap, 16px) + 24px); }
	.message-stream { width: 100%; max-width: var(--tea-content-max); min-height: 100%; margin-inline: auto; }
	.message-stream.positioning { visibility: hidden; }
	.message-row { display: flow-root; }
	.message-spacer { pointer-events: none; }
	.message-feed { overflow-anchor: none; }
	.message-stream.empty { display: flex; flex-direction: column; }
	.message-stream.empty > .empty-state { flex: 1; }
	.message :global(.chat-avatar) { width: var(--tea-avatar-size); height: var(--tea-avatar-size); border-radius: 12px; }
	.message.removed { margin-bottom: 16px; }
	.beginning { padding-bottom: 8px; }
	.day-divider { margin: 8px 0 20px; }
	.day-divider::before, .day-divider::after { flex: 1 1 48px; max-width: 96px; background: linear-gradient(to right, transparent, var(--tea-line)); }
	.day-divider::after { transform: scaleX(-1); }
	.day-divider { justify-content: center; }
	.message-byline time, .day-divider { font-size: 11px; }
	.message-bubble { padding: 9px 14px; font-size: var(--tea-message-font, 14px); line-height: 1.75; border-radius: 14px; }
	.message-bubble:not(.emoji-only, .share-bubble, .image-bubble) {
		box-shadow: 0 1px 2px #283e6310, 0 3px 9px #32476908;
	}
	.own .message-bubble { --bubble-color: color-mix(in srgb, var(--primary) 13%, var(--card-bg)); }
	.message-byline { gap: 7px; }
	.message-byline time { font-variant-numeric: tabular-nums; }
	.message-byline strong { font-size: 13px; }
	.message:focus-within .message-actions { opacity: 1; }
	.message-actions button { font-size: 12px; }
	.composer textarea { font-size: 14px; min-height: 40px; }
	.send-button, .primary-button { font-size: 13px; padding: 10px 18px; }
	.keyboard-hint, .word-count { font-size: 11px; }
	.sidebar-muted { font-size: 12px; }
	.join-prompt strong { font-size: 14px; }
	.join-prompt p { font-size: 12px; }
	.message-bubble.image-bubble { padding: 0; background: transparent; width: fit-content; }
	.message-bubble.share-bubble, .compact .message-bubble.share-bubble { padding: 0; background: transparent; }
	.message-bubble.emoji-only { padding: 0; background: transparent; }
	.message-bubble.image-bubble::before, .message-bubble.share-bubble::before, .message-bubble.emoji-only::before { display: none; }
	.queued-parts { max-height: min(270px, 25dvh); overflow-y: auto; overscroll-behavior: contain; padding-bottom: var(--tea-queue-space, 8px); margin-bottom: var(--tea-queue-space, 8px); }
	.queued-part { display: flex; align-items: center; gap: 10px; padding: 8px 0; }
	.queue-order { color: var(--tea-muted); background: var(--tea-soft); padding: 3px 7px; border-radius: 5px; font-size: 11px; }
	.queued-part textarea { flex: 1; min-height: 44px; background: var(--tea-soft); padding: 9px; border-radius: 8px; }
	.queued-image { display: flex; align-items: center; flex: 1; gap: 12px; min-width: 0; font-size: 12px; color: var(--tea-muted); }
	.queued-file { display: flex; flex: 1; min-width: 0; align-items: center; gap: 8px; font-size: 12px; color: var(--tea-accent); }
	.queued-file span { min-width: 0; }
	.queued-file strong, .queued-file small { display: block; overflow-wrap: anywhere; }
	.queued-file small { color: var(--tea-muted); }
	.queued-image img { width: 100px; height: 75px; object-fit: contain; border-radius: 8px; background: var(--tea-soft); }
	.queue-note { color: var(--tea-muted); font-size: 11px; margin-top: 8px; }
	.image-dialog {
		--preview-width: 90vw;
		--preview-height: 90dvh;
		--preview-body-height: calc(var(--preview-height) - 76px);
		--image-fit-width: min(var(--image-width), calc(var(--preview-width) - 24px), calc(var(--preview-body-height) * var(--image-ratio)));
		width: clamp(min(280px, var(--preview-width)), calc(var(--image-fit-width) * var(--image-zoom) + 24px), var(--preview-width));
		max-width: var(--preview-width);
		max-height: var(--preview-height);
		border: 0;
		border-radius: 14px;
		padding: 0;
		background: var(--card-bg);
		color: var(--deep-text);
		margin: auto;
		overflow: hidden;
	}
	.image-dialog[open] { display: flex; flex-direction: column; }
	.image-dialog::backdrop { background: #101726b8; backdrop-filter: blur(5px); }
	.image-dialog-header { position: relative; flex: none; display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 12px; min-height: 52px; padding: 12px 44px; border-bottom: 1px solid var(--line-divider); text-align: center; }
	.image-dialog-header strong { font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
	.image-dialog-header time { font-size: 11px; color: var(--content-meta); white-space: nowrap; }
	.image-dialog-header > button { position: absolute; right: 8px; top: 9px; cursor: pointer; }
	.image-dialog-body { min-height: 0; overflow: auto; overscroll-behavior: contain; overflow-anchor: none; padding: 12px; }
	.image-dialog-body > img { display: block; width: calc(var(--image-fit-width) * var(--image-zoom)); max-width: none; height: auto; margin-inline: auto; }
	@media (max-width: 600px) { .image-dialog { --preview-width: calc(100vw - 24px); } }
	.poke-message { display: flex; align-items: center; justify-content: center; gap: 12px; font-size: 12px; color: var(--tea-muted); margin: 12px 0 24px; }
	.poke-message > span { background: var(--tea-soft); border-radius: 8px; padding: 7px 12px; }
	.poke-message > button { font-size: 11px; }
	.avatar-context-menu { position: fixed; margin: 0; width: 190px; padding: 7px; border: 1px solid var(--line-divider); border-radius: 11px; background: var(--card-bg); color: var(--deep-text); box-shadow: 0 10px 35px #0002; }
	.context-person { display: block; padding: 5px 9px 8px; font-size: 11px; color: var(--content-meta); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.avatar-context-menu button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px; font-size: 13px; text-align: left; border-radius: 6px; cursor: pointer; }
	.avatar-context-menu button > span { width: 18px; text-align: center; color: var(--primary); }
	.avatar-context-menu button:hover, .avatar-context-menu button:focus-visible { background: var(--btn-regular-bg); outline: none; }
	@container (max-width: 960px) { .tea-body { grid-template-columns: minmax(0, 1fr); gap: 0; margin-left: 0; } .conversation { grid-column: 1; } .tea-sidebar { grid-column: 1; grid-row: 2; display: none; border-right: 0; border-top: 0; } .tea-sidebar.expanded { display: flex; } .sidebar-section { margin-bottom: 0; } .keyboard-hint { display: none; } }
	@container (max-width: 510px) {
		.keyboard-hint, .word-count, .join-prompt .join-icon { display: none; }
		.composer-bottom, .composer-tools { gap: 4px; }
		.join-prompt { min-height: 48px; gap: 8px; }
		.join-prompt > div { min-width: 0; }
		.join-prompt p { margin-top: 2px; font-size: 11px; }
		.join-prompt .primary-button { flex: none; padding: 10px 13px; gap: 6px; min-height: 44px; }
	}
	@container (max-width: 356px) {
		.join-prompt p { display: none; }
		.join-prompt .primary-button { padding-inline: 10px; }
	}
	@media (prefers-reduced-motion: reduce) { .tea-room button, .identity-dialog button, .room-presence, .room-toolbar .record-manager-toggle, .composer .send-button, .quiet-button :global(svg) { transition: none; } .room-presence:hover, .room-presence:has(.people-toggle:active), .room-toolbar .record-manager-toggle:hover, .room-toolbar .record-manager-toggle:active, .composer .send-button:enabled:hover, .composer .send-button:enabled:active, .quiet-button:hover, .quiet-button:active, .quiet-button:hover :global(svg) { transform: none; } }
	.tea-room, .tea-window { height: 100%; min-height: 0; }
	.tea-window { display: flex; flex-direction: column; }
	.room-toolbar, .room-notices, .composer { flex-shrink: 0; }
	.tea-body { flex: 1; min-height: 0; grid-template-rows: minmax(0, 1fr); overflow: visible; }
	.conversation { min-height: 0; }
	.message-feed { flex: 1; height: auto; min-height: 0; }
	.composer textarea { resize: none; }
	.tea-sidebar { min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; padding-bottom: 8px; }
	.tea-sidebar::-webkit-scrollbar { display: none; }
	@container (max-width: 960px) { .tea-sidebar.expanded { position: absolute; top: calc(var(--tea-header-height) + 12px); left: 16px; width: min(288px, calc(100% - 32px)); max-height: calc(100% - var(--tea-header-height) - 40px); border: 1px solid var(--tea-line); border-radius: 16px; box-shadow: 0 8px 24px #0002; background: var(--card-bg); padding: 8px; z-index: 9; } }
	@media (hover: hover) and (pointer: fine) { .message-actions { opacity: 0; transition: opacity .15s; } .message:hover .message-actions, .message:focus-within .message-actions { opacity: 1; } }
	@container (max-width: 1250px) {
		.own .message-actions button { gap: 0; padding-inline: 6px; font-size: 0; }
	}
	/* iOS Safari can zoom the viewport when a smaller text field receives focus. */
	@media (max-width: 767px), (hover: none) and (pointer: coarse) { .composer textarea { font-size: 16px; } }
	@media (hover: none) and (pointer: coarse) { .message-bubble { -webkit-touch-callout: none; } }
	@container (max-width: 460px) { .message { --tea-avatar-size: 36px; column-gap: 10px; } .message :global(.chat-avatar) { border-radius: 10px; } }
	@container (max-width: 767px) {
		.message-body { width: 100%; }
		.message-main > .message-bubble { max-width: 100%; }
		.message-byline { gap: 4px; }
		.message-byline strong { max-width: 58%; font-size: 11px; }
		.message-byline :global(.chat-badges .extra) { display: none; }
		.message-byline time { font-size: 10px; }
		.message-actions { display: none; }
		.tea-window { --tea-content-gutter: 16px; --tea-header-height: 0px; --tea-composer-gap: 12px; }
		.room-toolbar { display: none; }
		.mobile-room-actions {
			display: flex;
			align-items: center;
			flex: none;
			margin-top: var(--tea-mobile-nav-inset, 0px);
			padding: 2px 10px 3px 16px;
			background: color-mix(in srgb, var(--card-bg) 90%, transparent);
			box-shadow: inset 0 -1px var(--tea-line);
		}
		.mobile-room-actions h2 {
			display: flex;
			align-items: center;
			gap: 7px;
			margin: 0 auto 0 0;
			white-space: nowrap;
			font-size: 16px;
			font-weight: 700;
			letter-spacing: .04em;
		}
		.mobile-room-actions h2 .title-blossom { width: 18px; height: 18px; }
		.new-messages { z-index: 5; min-height: 44px; touch-action: manipulation; }
		.mobile-room-action {
			position: relative;
			display: inline-grid;
			place-items: center;
			flex: 0 1 44px;
			min-width: 37px;
			height: 44px;
			padding: 0;
			border: 0;
			border-radius: 14px;
			color: var(--tea-accent);
			background: transparent;
			touch-action: manipulation;
		}
		.mobile-room-action.logout-toggle { color: var(--tea-muted); }
		.mobile-room-action.active, .mobile-room-action:active { background: var(--tea-soft); }
		.mobile-online-count {
			position: absolute;
			top: 1px;
			right: 0;
			min-width: 16px;
			padding: 2px 3px;
			border-radius: 999px;
			background: var(--card-bg);
			color: var(--tea-accent);
			border: 1px solid var(--tea-line);
			font: 700 10px/1 var(--font-active-sans);
		}
		.tea-sidebar.expanded { top: 12px; max-height: calc(100% - 24px); }
		.composer { padding: 12px; }
		.composer-tools > .icon-button, .send-button { min-width: 44px; min-height: 44px; }
		.composer textarea { min-height: 36px; }
		.message-feed { padding-top: 14px; scroll-padding-top: 14px; }
	}
	.room-toolbar .toolbar-music-toggle { display: none; }
	@media (max-width: 1180px) { .room-toolbar .toolbar-music-toggle { display: inline-flex; } }
	@container (min-width: 961px) and (max-width: 1120px) { .room-toolbar .connection { font-size: 0; gap: 0; } }
	@container (min-width: 1440px) { .tea-window { --tea-content-max: 1120px; } }
	@container (max-width: 460px) { .conversation, .tea-sidebar { border-width: 2px; border-radius: 18px; } }
	@container (max-width: 348px) {
		.mobile-room-actions { padding-inline: 10px 5px; }
		.mobile-room-actions h2 .title-blossom { display: none; }
		.mobile-room-actions h2 { font-size: 15px; }
	}
	.compact .message-bubble { padding: 7px 12px; }
	.message.highlighted .message-bubble { --bubble-color: color-mix(in srgb, var(--primary) 16%, var(--card-bg)); }
	.message.highlighted .message-bubble, .message.highlighted .deleted-message { box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary) 35%, transparent), 0 4px 20px color-mix(in srgb, var(--primary) 12%, transparent); }
	.message-reactions { grid-row: 3; display: flex; flex-wrap: wrap; gap: 5px; margin-top: 0; }
	.message-reactions button { display: inline-flex; align-items: center; gap: 5px; min-height: 28px; padding: 3px 9px; border: 1px solid var(--tea-line); border-radius: 999px; background: color-mix(in srgb, var(--card-bg) 80%, transparent); color: var(--tea-muted); font-size: 11px; box-shadow: 0 2px 5px #8198bc0b; }
	.message-reactions button.mine { border-color: color-mix(in srgb, var(--primary) 40%, transparent); background: var(--tea-soft); color: var(--tea-accent); }
	.message-reactions button:active { transform: scale(.94); }
	.read-divider { display: flex; align-items: center; justify-content: center; gap: 10px; color: var(--tea-accent); font-size: 11px; margin: 16px 0 24px; }
	.read-divider::before, .read-divider::after { content: ""; height: 1px; flex: 1; background: color-mix(in srgb, var(--primary) 20%, transparent); }
	.reading-summary { position: absolute; z-index: 4; top: calc(var(--tea-transcript-nav-inset, 0px) + 12px); left: 50%; transform: translateX(-50%); display: flex; gap: 4px; max-width: calc(100% - 24px); padding: 4px; border: 1px solid var(--tea-line); border-radius: 999px; background: color-mix(in srgb, var(--card-bg) 88%, transparent); box-shadow: 0 4px 14px #8198bc1a; backdrop-filter: blur(12px); white-space: nowrap; }
	.reading-summary button { min-height: 34px; padding: 5px 10px; border-radius: 999px; font-size: 12px; color: var(--tea-accent); }
	.reading-summary button:is(:hover, :focus-visible), .reading-summary .reading-mentions { background: var(--tea-soft); }
	.reading-summary .reading-close { display: grid; place-items: center; min-width: 34px; padding: 0; color: var(--tea-muted); }
	.delivery-image { display: block; max-width: 100%; max-height: 160px; object-fit: contain; border-radius: 10px; }
	.delivery-status { position: absolute; inset-inline-end: 100%; inset-block-start: 50%; translate: 0 -50%; margin-inline-end: 10px; }
	.delivery-spinner { width: 16px; height: 16px; box-sizing: border-box; border: 2px solid var(--tea-line); border-top-color: var(--tea-muted); border-radius: 50%; animation: tea-send-spin .75s linear infinite; }
	@keyframes tea-send-spin { to { transform: rotate(360deg); } }
	@media (prefers-reduced-motion: reduce) { .delivery-spinner { animation: none; } }
	.delivery-retry { display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 50%; background: #c93645; color: white; font-size: 16px; font-weight: 700; line-height: 1; cursor: pointer; }
	.delivery-retry:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	.message-context-menu { position: fixed; margin: 0; width: min(268px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow-y: auto; box-sizing: border-box; padding: 9px; border: 1px solid color-mix(in srgb, var(--primary) 17%, transparent); border-radius: 20px; background: color-mix(in srgb, var(--card-bg) 94%, transparent); color: var(--deep-text); box-shadow: 0 12px 40px #37456420, inset 0 1px 0 #ffffff70; backdrop-filter: blur(18px); }
	.message-context-menu:focus { outline: none; }
	.message-context-menu .context-person { padding: 5px 10px 8px; }
	.message-menu-group { display: grid; gap: 2px; }
	.message-menu-group + .message-menu-group { margin-top: 5px; padding-top: 5px; border-top: 1px solid var(--line-divider); }
	.message-context-menu .matrix-menu-item { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; align-items: center; gap: 9px; width: 100%; min-height: 36px; padding: 6px 10px; text-align: left; border-radius: 10px; font: inherit; font-size: 12px; cursor: pointer; }
	.message-context-menu .matrix-menu-item > :first-child { width: 16px; height: 16px; margin: 0; justify-self: center; }
	.reaction-arrow { color: var(--content-meta); font-size: 17px; line-height: 1; }
	@media (pointer: coarse) { .message-context-menu .matrix-menu-item { min-height: 42px; } }
	.message-context-menu .menu-delete { color: #d64961; }
	.identity-dialog.matrix-source-dialog { width: min(680px, calc(100vw - 24px)); padding: clamp(14px, 4vw, 24px); }
	.matrix-source-dialog pre { max-height: 60dvh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; padding: 12px; border-radius: 12px; background: var(--btn-regular-bg); font-size: 12px; user-select: text; }
	.message-context-menu button:hover, .message-context-menu button:focus-visible { outline: none; background: var(--btn-regular-bg); }
	.reaction-choices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; padding: 4px; }
	.reaction-choices button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 0; min-height: 78px; padding: 6px 2px; border-radius: 17px; color: var(--content-meta); cursor: pointer; transition: transform .18s, background .18s, box-shadow .18s; }
	.reaction-choices img { display: block; width: 52px; height: 52px; object-fit: contain; filter: drop-shadow(0 2px 2px #d5b0c420); }
	.reaction-choices button > span { font-size: 10px; line-height: 1.4; }
	.message-reactions img { display: block; width: 28px; height: 28px; object-fit: contain; }
	@media (hover: hover) { .reaction-choices button:hover { transform: translateY(-2px); box-shadow: 0 4px 12px #bc9fbc18; } }
	.reaction-choices button.chosen { background: color-mix(in srgb, var(--primary) 14%, transparent); }
	.reaction-choices button:active { transform: scale(.9); }
	@keyframes tea-panel-enter {
		from { opacity: 0; transform: translateY(7px); }
		to { opacity: 1; transform: translateY(0); }
	}
	@media (prefers-reduced-motion: no-preference) {
		@container (max-width: 960px) {
			.tea-sidebar.expanded { animation: tea-panel-enter 210ms cubic-bezier(.2,.8,.25,1); }
		}
		.identity-dialog[open], .composer-more-menu, .message-context-menu:popover-open {
			animation: tea-panel-enter 175ms cubic-bezier(.2,.8,.25,1);
		}
		.mobile-room-actions .mobile-room-action, .join-prompt .primary-button {
			transition: transform .16s ease-out, background-color .16s ease-out;
		}
		.mobile-room-action:active, .join-prompt .primary-button:active { transform: scale(.95); }
	}
	@media (prefers-reduced-motion: reduce) {
		.reaction-choices button, .tea-room button, .identity-dialog button { transition: none !important; }
	}
</style>
