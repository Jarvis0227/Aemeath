<script lang="ts">
	import { onMount } from "svelte";
	import { fade } from "svelte/transition";
	import type { Socket } from "socket.io-client";
	import type { ChatHistory, ChatMessage, ChatReadingPosition, ChatUser } from "@/types/chat";
	import { DEFAULT_COMMENT_AVATAR } from "@/utils/comment-avatars";
	import TeaCupIcon from "./TeaCupIcon.svelte";

	let { apiBase }: { apiBase: string } = $props();
	let visible = $state(false);
	let latestMessage = $state<ChatMessage | null>(null);
	let avatarFailed = $state(false);
	let burstCount = $state(0);
	let displayedBurstCount = $state(0);
	let revision = $state(0);
	let reducedMotion = $state(false);
	let island = $state<HTMLElement>();
	let opening = false;
	const holdDuration = 6200;
	const displayUpdateInterval = 420;
	const maxHiddenAge = 5 * 60 * 1000;
	let socket: Socket | undefined;
	let alive = false;
	let connecting = false;
	let generation = 0;
	let hideTimer: number | undefined;
	let retryTimer: number | undefined;
	let sessionCheckTimer: number | undefined;
	let displayUpdateTimer: number | undefined;
	let lastMessageAt = 0;
	let lastDisplayedAt = 0;
	let queuedDisplayMessage: ChatMessage | null = null;
	let lastReadId = 0;
	let highestMessageId = 0;
	let activeUserId = "";
	let blockedIds = new Set<string>();
	let synced = false;
	let pendingMessages: ChatMessage[] = [];
	let routeIsChat: boolean | undefined;

	type SessionSnapshot = { user: ChatUser | null; blockedIds?: string[] };
	type SyncSnapshot = ChatHistory & { user: ChatUser; reading: ChatReadingPosition; blockedIds?: string[] };
	type SocketReply<T> = { ok: boolean; error?: string } & T;

	const preview = (message: ChatMessage) => {
		if (message.image) return "[图片]";
		if (message.file) return `文件：${message.file.name}`;
		if (message.voice) return "[语音]";
		if (message.poll) return `投票 · ${message.poll.question}`;
		if (message.poke) return "拍了拍你";
		return message.text.trim().slice(0, 120) || "[新消息]";
	};
	const messageHref = $derived(latestMessage ? `${import.meta.env.BASE_URL}chat/#tea-message-${latestMessage.id}` : `${import.meta.env.BASE_URL}chat/`);
	const notice = $derived(displayedBurstCount > 1 ? `${displayedBurstCount} 条新消息` : "新消息");
	async function openMessage(event: MouseEvent) {
		if (reducedMotion || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		if (opening) return;
		opening = true;
		const href = (event.currentTarget as HTMLAnchorElement).href;
		clearHideTimer();
		try {
			await island?.animate([
				{ transform: "scale(.96, .91)", offset: 0 },
				{ transform: "scale(1.035, 1.09)", offset: .48 },
				{ transform: "scale(.993, .986)", offset: .78 },
				{ transform: "scale(1)", offset: 1 },
			], { duration: 235, easing: "ease-out" }).finished;
		} catch { /* A canceled animation should not block navigation. */ }
		finally { opening = false; }
		if (alive && visible && !isChatRoute()) window.location.assign(href);
	}
	$effect(() => {
		latestMessage?.author.avatar;
		avatarFailed = false;
	});

	function isChatRoute() {
		const path = window.location.pathname.replace(/\/+$/u, "") || "/";
		return path === "/chat" || path.startsWith("/chat/") || path.startsWith("/chat-entry-scroll-");
	}

	function clearHideTimer() {
		if (hideTimer !== undefined) window.clearTimeout(hideTimer);
		hideTimer = undefined;
	}

	function clearDisplayUpdateTimer() {
		if (displayUpdateTimer !== undefined) window.clearTimeout(displayUpdateTimer);
		displayUpdateTimer = undefined;
		queuedDisplayMessage = null;
	}

	function displayMessage(message: ChatMessage) {
		latestMessage = message;
		// Keep the displayed count stable through the outgoing fade.
		displayedBurstCount = burstCount;
		lastDisplayedAt = Date.now();
		revision += 1;
	}

	// Cover the home notice only while a real message is on screen, including its exit.
	function announceIsland() {
		const notify = () => window.dispatchEvent(new Event("tingyu:chat-island-change"));
		notify();
		return { destroy: () => queueMicrotask(notify) };
	}

	function scheduleHide() {
		clearHideTimer();
		if (document.visibilityState !== "visible" || island?.matches(":focus-within") ||
			(window.matchMedia("(hover: hover)").matches && island?.matches(":hover"))) return;
		hideTimer = window.setTimeout(() => {
			visible = false;
			burstCount = 0;
			hideTimer = undefined;
			clearDisplayUpdateTimer();
		}, holdDuration);
	}

	function showMessage(message: ChatMessage) {
		const now = Date.now();
		burstCount = visible && now - lastMessageAt <= holdDuration ? burstCount + 1 : 1;
		lastMessageAt = now;
		if (!visible || !latestMessage || now - lastDisplayedAt >= displayUpdateInterval) {
			clearDisplayUpdateTimer();
			displayMessage(message);
		} else {
			queuedDisplayMessage = message;
			if (displayUpdateTimer === undefined) {
				const wait = Math.max(0, displayUpdateInterval - (now - lastDisplayedAt));
				displayUpdateTimer = window.setTimeout(() => {
					displayUpdateTimer = undefined;
					const latestQueued = queuedDisplayMessage;
					queuedDisplayMessage = null;
					if (latestQueued && alive) displayMessage(latestQueued);
				}, wait);
			}
		}
		visible = true;
		scheduleHide();
	}

	function dismiss() {
		clearHideTimer();
		clearDisplayUpdateTimer();
		visible = false;
		burstCount = 0;
	}

	function hideForTeaRoom() {
		clearHideTimer();
		clearDisplayUpdateTimer();
		visible = false;
		latestMessage = null;
		burstCount = 0;
		displayedBurstCount = 0;
	}

	function disconnect() {
		generation += 1;
		connecting = false;
		pendingMessages = [];
		if (sessionCheckTimer !== undefined) window.clearInterval(sessionCheckTimer);
		sessionCheckTimer = undefined;
		const current = socket;
		socket = undefined;
		current?.disconnect();
		synced = false;
	}

	function requestSync(current: Socket) {
		return new Promise<SyncSnapshot>((resolve, reject) => {
			current.timeout(12000).emit("chat:sync", {}, (error: Error | null, result: SocketReply<SyncSnapshot>) => {
				if (error) return reject(error);
				if (!result?.ok) return reject(new Error(result?.error || "茶室连接失败"));
				resolve(result);
			});
		});
	}

	function isDisplayable(message: ChatMessage) {
		return message.author.id !== activeUserId
			&& !blockedIds.has(message.author.id)
			&& !message.deleted
			&& !message.removed
			&& !message.inThread
			&& !message.threadRootId;
	}

	function receiveMessage(message: ChatMessage) {
		if (message.id <= highestMessageId) return;
		highestMessageId = message.id;
		if (message.id <= lastReadId || !isDisplayable(message)) return;
		showMessage(message);
	}

	function processPendingMessages() {
		const queued = pendingMessages.sort((left, right) => left.id - right.id);
		pendingMessages = [];
		for (const message of queued) receiveMessage(message);
	}

	async function verifySession(current: Socket) {
		if (socket !== current || !alive || isChatRoute() || document.visibilityState !== "visible") return;
		try {
			const response = await fetch(`${apiBase}/session`, { credentials: "same-origin", cache: "no-store" });
			if (!response.ok || socket !== current) return;
			const session = await response.json() as SessionSnapshot;
			if (socket !== current || session.user?.id === activeUserId) return;
			disconnect();
			activeUserId = "";
			hideForTeaRoom();
			if (session.user) void connectOutsideRoom();
		} catch { /* Keep the live connection during brief API interruptions. */ }
	}

	async function connectOutsideRoom() {
		if (!alive || connecting || socket || isChatRoute()) return;
		connecting = true;
		const attempt = ++generation;
		try {
			const response = await fetch(`${apiBase}/session`, { credentials: "same-origin", cache: "no-store" });
			if (!response.ok) return;
			const session = await response.json() as SessionSnapshot;
			if (!alive || attempt !== generation || isChatRoute()) return;
			if (!session.user) {
				activeUserId = "";
				blockedIds = new Set();
				highestMessageId = 0;
				synced = false;
				hideForTeaRoom();
				return;
			}

			if (activeUserId !== session.user.id) {
				activeUserId = session.user.id;
				highestMessageId = 0;
				synced = false;
				lastReadId = 0;
			}
			blockedIds = new Set(session.blockedIds ?? []);
			const { io } = await import("socket.io-client");
			if (!alive || attempt !== generation || isChatRoute()) return;
			const current = io({
				path: `${apiBase}/socket.io`,
				withCredentials: true,
				autoConnect: false,
				reconnectionDelayMax: 5000,
				transports: ["websocket", "polling"],
				tryAllTransports: true,
			});
			socket = current;
			sessionCheckTimer = window.setInterval(() => void verifySession(current), 5 * 60 * 1000);
			current.on("chat:message", (message: ChatMessage) => {
				if (socket !== current || !alive || isChatRoute()) return;
				if (!synced) pendingMessages.push(message);
				else receiveMessage(message);
			});
			current.on("chat:reading", (reading: ChatReadingPosition) => {
				lastReadId = Math.max(lastReadId, reading.lastReadId);
				if (latestMessage && latestMessage.id <= lastReadId) dismiss();
			});
			current.on("chat:blocks", (value: { blockedIds?: string[]; reading?: ChatReadingPosition }) => {
				blockedIds = new Set(value.blockedIds ?? []);
				if (value.reading) lastReadId = Math.max(lastReadId, value.reading.lastReadId);
				if (latestMessage && (blockedIds.has(latestMessage.author.id) || latestMessage.id <= lastReadId)) dismiss();
			});
			current.on("connect", async () => {
				try {
					const result = await requestSync(current);
					if (!alive || socket !== current || isChatRoute()) return;
					if (result.user.id !== activeUserId) {
						activeUserId = result.user.id;
						highestMessageId = 0;
						synced = false;
					}
					blockedIds = new Set(result.blockedIds ?? []);
					lastReadId = result.reading.lastReadId;
					// History is only a baseline, even on reconnect. A live event can
					// also be in the snapshot, so deliver queued events before advancing it.
					processPendingMessages();
					highestMessageId = result.messages.reduce((max, message) => Math.max(max, message.id), highestMessageId);
					synced = true;
				} catch {
					if (socket === current) pendingMessages = [];
				}
			});
			current.on("disconnect", (reason: string) => {
				if (socket !== current) return;
				synced = false;
				if (reason === "io server disconnect") {
					if (sessionCheckTimer !== undefined) window.clearInterval(sessionCheckTimer);
					sessionCheckTimer = undefined;
					socket = undefined;
					window.clearTimeout(retryTimer);
					retryTimer = window.setTimeout(() => void connectOutsideRoom(), 1500);
				}
			});
			current.io.on("reconnect_failed", () => {
				if (socket !== current) return;
				disconnect();
				retryTimer = window.setTimeout(() => void connectOutsideRoom(), 30000);
			});
			current.connect();
		} catch {
			if (alive && attempt === generation) {
				window.clearTimeout(retryTimer);
				retryTimer = window.setTimeout(() => void connectOutsideRoom(), 30000);
			}
		} finally {
			if (attempt === generation) connecting = false;
		}
	}

	function updateRoute() {
		const inside = isChatRoute();
		if (inside) {
			if (routeIsChat !== true) {
				routeIsChat = true;
				disconnect();
				hideForTeaRoom();
			}
			return;
		}
		routeIsChat = false;
		void connectOutsideRoom();
	}

	onMount(() => {
		alive = true;
		reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const previewIncoming = (event: Event) => {
			const message = (event as CustomEvent<ChatMessage>).detail;
			if (message && !isChatRoute()) receiveMessage(message);
		};
		if (import.meta.env.DEV) window.addEventListener("tingyu:chat-island-preview", previewIncoming);
		const routeChanged = () => requestAnimationFrame(updateRoute);
		const visibilityChanged = () => {
			if (document.visibilityState !== "visible") {
				clearHideTimer();
				return;
			}
			if (visible && Date.now() - lastMessageAt > maxHiddenAge) dismiss();
			else if (visible) scheduleHide();
			if (socket) void verifySession(socket);
			else if (!connecting && !isChatRoute()) void connectOutsideRoom();
		};
		const storageChanged = (event: StorageEvent) => {
			if (["WALINE_USER", "TINGYU_GUEST_META"].includes(event.key || "") && !isChatRoute()) {
				disconnect();
				void connectOutsideRoom();
			}
		};
		for (const event of ["astro:page-load", "astro:after-swap", "swup:contentReplaced", "swup:page:view"]) document.addEventListener(event, routeChanged);
		document.addEventListener("visibilitychange", visibilityChanged);
		window.addEventListener("storage", storageChanged);
		updateRoute();
		return () => {
			alive = false;
			generation += 1;
			clearHideTimer();
			clearDisplayUpdateTimer();
			window.clearTimeout(retryTimer);
			disconnect();
			for (const event of ["astro:page-load", "astro:after-swap", "swup:contentReplaced", "swup:page:view"]) document.removeEventListener(event, routeChanged);
			document.removeEventListener("visibilitychange", visibilityChanged);
			window.removeEventListener("storage", storageChanged);
			if (import.meta.env.DEV) window.removeEventListener("tingyu:chat-island-preview", previewIncoming);
		};
	});
</script>

{#if visible && latestMessage}
	<section
		class="outside-island-layer outside-island site-island"
		role="status"
		aria-live="polite"
		aria-atomic="true"
		bind:this={island}
		use:announceIsland
		transition:fade={{ duration: reducedMotion ? 0 : 200 }}
		onpointerenter={clearHideTimer}
		onpointerleave={scheduleHide}
		onfocusin={clearHideTimer}
		onfocusout={scheduleHide}
	>
		<a class="island-content message-link" href={messageHref} data-no-swup onclick={openMessage} aria-label={`听雨茶室有${notice}，${latestMessage.author.nick}：${preview(latestMessage)}，点击前往听雨茶室`}>
			<span class="avatar-frame">
				<img class="island-avatar" src={avatarFailed ? DEFAULT_COMMENT_AVATAR : latestMessage.author.avatar || DEFAULT_COMMENT_AVATAR} alt="" width="36" height="36" decoding="async" onerror={() => avatarFailed = true} />
				<TeaCupIcon unread />
			</span>
			<span class="island-copy">
				<strong class="island-title">
					听雨茶室<span class="island-badge">{notice}</span>
				</strong>
				<span class="island-detail message-body" aria-hidden="true">
					{#key revision}
						<span class="message-update" transition:fade={{ duration: reducedMotion ? 0 : 140 }}>
							<b>{latestMessage.author.nick}</b><span>{preview(latestMessage)}</span>
						</span>
					{/key}
				</span>
			</span>
		</a>
		<button class="island-close" type="button" aria-label="关闭茶室消息提示" onclick={dismiss}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
		</button>
	</section>
{/if}
