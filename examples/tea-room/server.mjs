// 本机双窗口示例。所有状态都在进程内，重启即清空。
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Server } from "socket.io";

const settings = {
	guestCanSpeak: true,
	allMuted: false,
	sendIntervalSeconds: 1,
	announcementEnabled: false,
	announcement: "",
	imageUploads: false,
	voiceMessages: false,
	xiaoai: null,
};
const cookieFlags = "; Path=/chat-api; HttpOnly; SameSite=Strict";
const unsupported = "本机示例只支持访客文本聊天";
const failure = (status, error) => ({ ok: false, status, error });

// Vite 保留浏览器的 Host 和 Origin。普通同源 GET 可能没有 Origin。
function localRequest(req) {
	const { host, origin, upgrade, "sec-fetch-site": site } = req.headers;
	if (!/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host)) return false;
	if (site && site !== "same-origin" && site !== "none") return false;
	return origin === "http://" + host || (!origin && req.method === "GET" && !upgrade);
}

async function readBody(req) {
	if (req.headers["content-type"]?.split(";")[0] !== "application/json") return null;
	let body = "";
	req.setEncoding("utf8");
	for await (const chunk of req) {
		body += chunk;
		if (body.length > 4096) return null;
	}
	const value = JSON.parse(body);
	return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

export function createTeaRoom() {
	const guests = new Map();
	const messages = [];
	let lastId = 0;

	function session(req) {
		const token = req.headers.cookie?.match(/(?:^|;\s*)tea_demo=([\da-f-]{36})(?:;|$)/)?.[1];
		return guests.get(token);
	}

	function online() {
		return [...guests.values()].filter(g => g.connections > 0).map(g => g.user);
	}

	function presence() {
		const users = online();
		const seats = users.map(person => ({ ...person, online: true }));
		return { users, seats, online: users.length };
	}

	function history() {
		return { messages, hasMore: false, hasNewer: false, ...presence() };
	}

	function publishPresence() {
		const { users, seats } = presence();
		io.emit("chat:presence", users);
		io.emit("chat:seats", seats);
	}

	function directory(path, query) {
		const all = [...guests.values()].map(({ user, connections }) => {
			const sent = messages.filter(m => m.author.id === user.id);
			return {
				...user, online: connections > 0, bio: "", hasCustomAvatar: false,
				messageCount: sent.length, lastMessageAt: sent.at(-1)?.createdAt ?? null,
			};
		});
		if (path === "/profile") {
			const profile = all.find(person => person.id === query.get("id"));
			return profile ? { profile } : failure(404, "访客会话已结束");
		}
		const connected = all.filter(person => person.online);
		const list = query.get("scope") === "online" ? connected : all;
		const members = list.filter(person => person.nick.includes(query.get("q") ?? ""));
		return {
			members, total: members.length, allCount: all.length, onlineCount: connected.length,
			hasMore: false, nextOffset: null,
		};
	}

	function removeGuest(guest) {
		clearTimeout(guest.timer);
		guests.delete(guest.token);
		io.in(guest.user.id).disconnectSockets(true);
	}

	function enter(res, previous, body) {
		// 不保留客户端表单里的邮箱、网址，也不用它们构造用户身份。
		const nick = typeof body.nick === "string" ? body.nick.trim() : "";
		if (!nick || nick.length > 6 || /[\p{Cc}<>@]/u.test(nick)) {
			return failure(400, "请填写 1 到 6 个字符的昵称");
		}
		if (!previous && guests.size >= 32) return failure(429, "访客已满，请稍后再试");
		if (previous) removeGuest(previous);
		const token = randomUUID();
		const user = { id: randomUUID(), nick, kind: "guest" };
		const guest = { token, user, connections: 0, lastReadId: lastId, nextSend: 0 };
		guest.timer = setTimeout(() => removeGuest(guest), 3600000).unref();
		guests.set(token, guest);
		res.setHeader("Set-Cookie", "tea_demo=" + token + cookieFlags);
		return { user };
	}

	function reading(guest) {
		const lastReadId = guest.lastReadId;
		const unread = messages.filter(m => m.id > lastReadId && m.author.id !== guest.user.id);
		return {
			lastReadId, unreadCount: unread.length, firstUnreadId: unread[0]?.id ?? null,
			mentionCount: 0, firstMentionId: null,
		};
	}

	function markRead(guest, id) {
		if (!Number.isSafeInteger(id) || id < 1 || id > lastId) return failure(400, "无效的消息编号");
		if (id > guest.lastReadId) {
			guest.lastReadId = id;
			io.to(guest.user.id).emit("chat:reading", reading(guest));
			io.emit("chat:receipts");
		}
		return { reading: reading(guest) };
	}

	function receipts(query) {
		const ids = new Set((query.get("ids") ?? "").split(",").map(Number));
		const result = {};
		for (const message of messages) {
			if (!ids.has(message.id)) continue;
			const readers = [...guests.values()]
				.filter(g => g.user.id !== message.author.id && g.lastReadId >= message.id)
				.map(({ user }) => ({ id: user.id, nick: user.nick, avatar: "" }));
			result[message.id] = { count: readers.length, readers };
		}
		return { receipts: result };
	}

	async function route(req, res) {
		if (!localRequest(req)) return failure(403, "仅接受本机同源请求");
		const url = new URL(req.url, "http://localhost");
		if (!url.pathname.startsWith("/chat-api/")) return failure(404, "接口不存在");
		const path = url.pathname.slice("/chat-api".length).replace(/\/$/, "");
		if (req.method === "GET") {
			const guest = session(req);
			if (path === "/settings") return { settings };
			if (path === "/session") return { user: guest?.user ?? null, mentionEmailEnabled: false };
			if (path === "/messages") return history();
			if (path === "/profile" || path === "/members") return directory(path, url.searchParams);
			if (path === "/federation" || path === "/federation/presence") {
				return { enabled: false, state: "disabled", members: [], matrixOnline: 0, bridgeOnline: 0, ...presence() };
			}
			if (path === "/reading") return guest ? { reading: reading(guest) } : failure(401, "请先进入茶室");
			if (path === "/messages/receipts") return receipts(url.searchParams);
		}
		if (req.method !== "POST" || !["/guest", "/logout", "/reading"].includes(path)) {
			return failure(501, unsupported);
		}
		const body = await readBody(req);
		if (!body) return failure(400, "请发送有效的 JSON 对象");
		const guest = session(req);
		if (path === "/guest") return enter(res, guest, body);
		if (path === "/logout") {
			if (guest) removeGuest(guest);
			res.setHeader("Set-Cookie", "tea_demo=" + cookieFlags + "; Max-Age=0");
			return { ok: true };
		}
		return guest ? markRead(guest, body.id) : failure(401, "请先进入茶室");
	}

	function send(guest, payload) {
		const { clientId, text, mentions, replyTo = null } = payload;
		if (Object.keys(payload).some(key => !["clientId", "text", "mentions", "replyTo", "threadRootId"].includes(key))
			|| payload.threadRootId != null || (mentions != null && (!Array.isArray(mentions) || mentions.length))) {
			return failure(501, unsupported);
		}
		if (typeof clientId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(clientId)
			|| typeof text !== "string" || !text.trim() || text.length > 1000 || text.includes("\0")) {
			return failure(400, "请提供消息标识和 1 到 1000 个字符的文本");
		}
		const author = guest.user;
		const duplicate = messages.find(m => m.author.id === author.id && m.clientId === clientId);
		if (duplicate) return { message: duplicate };
		if (replyTo !== null && !messages.some(m => m.id === replyTo)) return failure(400, "被回复的消息不存在");
		const createdAt = Date.now();
		if (createdAt < guest.nextSend) {
			return { ...failure(429, "发送太快，请稍后重试"), retryAfterMs: guest.nextSend - createdAt };
		}
		guest.nextSend = createdAt + settings.sendIntervalSeconds * 1000;
		const message = { id: ++lastId, clientId, author, text: text.trim(), replyTo, createdAt, deleted: false };
		messages.push(message);
		if (messages.length > 100) messages.shift();
		io.emit("chat:message", message);
		return { message };
	}

	const server = createServer(async (req, res) => {
		const result = await route(req, res).catch(() => failure(400, "无效请求"));
		res.writeHead(result.status ?? 200, {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": "no-store",
		});
		res.end(JSON.stringify(result));
	});
	server.maxConnections = 64;
	const io = new Server(server, {
		path: "/chat-api/socket.io",
		serveClient: false,
		maxHttpBufferSize: 8192,
	});
	io.engine.use((req, _res, next) => {
		if (!localRequest(req) || !session(req)) return next(new Error("仅允许本机同源访客连接"));
		next();
	});
	io.on("connection", socket => {
		const guest = session(socket.request);
		if (!guest) return socket.disconnect(true);
		guest.connections++;
		socket.join(guest.user.id);
		publishPresence();
		socket.on("disconnect", () => {
			guest.connections--;
			publishPresence();
		});
		socket.onAny((event, ...args) => {
			const ack = args.pop();
			if (typeof ack !== "function") return;
			const payload = args[0] ?? {};
			if (event === "chat:sync") {
				return ack({
					ok: true, ...history(), user: guest.user,
					settings, reading: reading(guest), serverNow: Date.now(),
				});
			}
			if (event === "chat:send") return ack({ ok: true, ...send(guest, payload) });
			if (event === "chat:read") return ack({ ok: true, ...markRead(guest, payload.id) });
			ack(failure(501, unsupported));
		});
	});

	return {
		listen: (port = 8788) => server.listen(port, "127.0.0.1"),
		close() {
			for (const guest of guests.values()) clearTimeout(guest.timer);
			return io.close();
		},
	};
}

if (import.meta.main) {
	createTeaRoom().listen().once("listening", () => {
		console.log("茶室示例已启动，开发代理地址为 http://127.0.0.1:8788/chat-api/");
	});
}
