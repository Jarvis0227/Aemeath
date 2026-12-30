# 听雨茶室接入指南

[听雨茶室](https://rainzt.cn/chat/)是朝朝听雨的站内聊天室。读者可以在文章之外发起讨论，引用上一条消息、分享文章或推荐友链。开通互联的站点还会在茶室上方显示参与同步的博客和聊天室入口。

| 我想做什么 | 从这里开始 | 需要准备 |
| --- | --- | --- |
| 在自己电脑上试用茶室 | [本机运行](#本机运行) | 两个终端、两个独立浏览器会话 |
| 给静态博客加一个聊天室链接 | [新建 Matrix 房间](#新建-matrix-房间) | 一个 Matrix 账号和房间分享链接 |
| 在自己的域名使用和截图相同的页面 | [接入站内服务](#接入站内服务) | 兼容茶室协议的后端及同源反向代理 |
| 与听雨茶室等博客互通消息 | [申请加入互联聊天室](#申请加入互联聊天室) | 已上线的博客、公开聊天室、Matrix 接入和管理能力 |

主题提供[前端](../src/pages/chat.astro)和[本机示例](../examples/tea-room/)。线上站点的账号系统、数据库、媒体存储、管理服务和 Matrix 桥接服务需自行部署或实现。[federated-chat](https://github.com/Jarvis0227/federated-chat) 维护成员名单和申请流程，克隆该项目不会启动聊天服务。

## 本机运行

下图是两位测试访客通过本机示例交流时的页面。公开版默认关闭茶室，未接入任何线上房间。

![两位访客在听雨茶室里讨论推荐月份和查看推荐理由的方法](images/demo-tea-room.png)

### 1. 启动示例服务

按照[快速开始](../README.md#快速开始)准备 Node.js 和 pnpm。在 Aemeath 根目录执行以下命令。示例有独立的依赖和锁文件，普通博客构建无需安装它们。

```sh
pnpm install --frozen-lockfile
pnpm --dir examples/tea-room install --frozen-lockfile
pnpm --dir examples/tea-room test
pnpm --dir examples/tea-room start
```

最后一条命令启动 `127.0.0.1:8788`。保留这个终端。每个进程提供一个聊天室，重启会清空访客和消息。本机测试不需要申请 GitHub 成员资格、注册 Matrix 或配置 Waline。

### 2. 显示茶室入口

编辑 [`src/config/chatConfig.ts`](../src/config/chatConfig.ts)，保留文件中其他字段，只改 `enabled`。下面列出本机测试用到的几项。

```ts
enabled: true,
musicEnabled: false,
title: "听雨茶室",
apiBase: "/chat-api",
```

另开终端，在项目根目录运行 `pnpm dev --host 127.0.0.1`。如开发服务器已在运行，先重启它，以便重新读取[代理配置](../astro.config.mjs)。打开终端输出的站点地址，点击导航栏的「听雨茶室」。默认地址是 [http://127.0.0.1:4321/chat/](http://127.0.0.1:4321/chat/)。

### 3. 验证收发

1. 在普通窗口和隐私窗口分别打开同一个茶室地址。两个普通标签页会共用登录会话。
2. 点聊天框下方的「进入茶室」或侧栏里的「加入茶室」。在两个窗口分别填写「小夏」和 `summer@example.com`、「阿远」和 `yuan@example.com`。网站留空，点「进入茶室」提交。浏览器会记住访客表单，请使用示例邮箱。示例服务忽略邮箱和网站。
3. 在线列表应显示两人。在第一个窗口按 Enter 发送一行文字，用第二个窗口回复。刷新页面，检查刚才的消息和当前昵称是否还在。
4. 测试结束后停止两个终端的进程。仅部署静态博客时把 `enabled` 改回 `false`，再执行 `pnpm build`。

示例仅监听本机，支持访客文本、引用回复、在线名单和已读回执。内存中保留最近 100 条消息，最多 32 个会话，每个会话有效 1 小时。每人每秒可发 1 条，每条最多 1,000 个字符。客户端会显示部分扩展入口，示例未实现上传、投票、分享卡片、点歌、账号管理、审核和跨站转发。**请勿将本机示例暴露到公网。**

## 新建 Matrix 房间

如果只想给读者提供聊天入口，可以使用已有 Matrix 服务商的账号，在 [Element Web](https://app.element.io/) 创建房间。读者点击博客导航后会在 Matrix 客户端中聊天。

1. 登录 Element，在房间列表旁点 **+**，选择新建房间，填写房间名称和用途。先决定是仅限邀请还是公开加入。
2. 在房间设置的 **Security & Privacy** 中检查加入权限和历史消息可见范围。邀请制房间先邀请测试账号。给博客访客开放的房间，在 **General** 中设置可用的公开地址，例如 `#blog:matrix.example.org`。具体设置见 [Element 房间管理](https://docs.element.io/latest/element-support/matrix-rooms/managing-a-room-room-settings/)。
3. 从房间的分享菜单复制链接，使用第二个账号验证能否按预期加入和发送消息。如果打算跨站同步，请先向互联维护者确认目标房间和桥接支持的权限与加密方式。勿把已有私人房间的历史转发到公开页面。
4. 保持 `chatConfig.enabled: false`。在 [`navBarConfig.ts`](../src/config/navBarConfig.ts) 的 `getDynamicNavBarConfig()` 内、`return { links }` 之前添加以下代码，替换为实际分享链接。重新构建博客。

```ts
links.push({
    name: "聊天室",
    url: "https://matrix.to/#/#blog:matrix.example.org",
    external: true,
    icon: "mingcute:teacup-line",
});
```

`#blog:matrix.example.org` 是房间别名，`!…` 开头的是房间 ID，`@owner:matrix.example.org` 是用户 ID。服务端桥接要使用双方确认的真实房间 ID。创建自己的房间不会自动加入互联大厅。自建客户端可参考 Matrix 的 [建房接口](https://spec.matrix.org/latest/client-server-api/#post_matrixclientv3createroom)和[入房接口](https://spec.matrix.org/latest/client-server-api/#post_matrixclientv3joinroomidoralias)。

## 接入站内服务

要把聊天留在 `/chat/` 页面内，请准备兼容 Aemeath 的服务。每个站点自行管理账号、访客、消息和权限。浏览器通过同源 `/chat-api` 请求 JSON，通过 `/chat-api/socket.io` 与服务端交换实时事件。Matrix homeserver 地址、房间分享链接和 GitHub 成员名单都不能填进 `apiBase`。

### 前端启动时请求什么

以[客户端调用](../src/components/chat/ChatRoom.svelte)、[数据类型](../src/types/chat.ts)和[可运行的接口示例](../examples/tea-room/server.mjs)为准。下表列出基础文字聊天的主要请求，HTTP 路径均相对 `/chat-api`。

| 请求或事件 | 服务端应处理的内容 |
| --- | --- |
| `GET /messages/` | 返回 `messages`、`hasMore`，可附在线席位 `seats`。历史分页会传 `before`、`after` 或 `around`。 |
| `GET /session/` | 返回当前 `user`，未登录时返回 `{ "user": null }`。 |
| `GET /settings/` | 返回 `settings`，包括访客发言、全员禁言和发送间隔等设置。 |
| `POST /guest/`、`POST /logout/` | 处理访客表单、签发或注销会话。前端与 Socket.IO 连接共用会话。启用 Waline 账号时另需服务端验证 `POST /waline/`。 |
| `chat:sync` | 客户端连接或重连时发出。确认包应包含 `ok`、`user`、`users`、`messages`、`hasMore`、`reading` 和毫秒时间戳 `serverNow`。 |
| `chat:send` → `chat:message` | 按会话确定发送者，检查权限和频率，按发送者与 `clientId` 去重。成功时回调 `{ ok: true, message }`，向在线客户端广播同一条消息。失败时回调 `{ ok: false, error }`。 |
| `GET /reading/`、`chat:read`、`POST /reading/` | 读取本人的已读位置。在线时用事件更新，连接不可用时可通过 HTTP 提交 `{ id }`。 |
| `GET /messages/receipts/?ids=1,2` | 按消息编号查询已读人数与读者。 |
| `GET /federation/` | 返回是否启用互联和成员列表。独立房间可返回 `{ "enabled": false, "members": [] }`。 |

完整功能还需要持久化、权限检查、内容管理和对应的扩展接口。`musicEnabled` 只控制点歌台入口，请在接好点歌服务和授权音源后开启。站长的密码、Matrix 令牌和管理密钥只存放于服务端，勿写入 `src/config`、`public/` 或公开 Issue。

### 反向代理

开发时，Vite 把 `/chat-api` 原样转到 `http://127.0.0.1:8788`。发布 `dist/` 后需要单独配置代理。以下示例假设你自己的**生产服务**监听 `127.0.0.1:9000`，且路径保留 `/chat-api` 前缀。将配置加入站点已有的 Nginx HTTPS `server` 块。

```nginx
location ^~ /chat-api/ {
    proxy_pass http://127.0.0.1:9000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 75s;
    proxy_buffering off;
    proxy_cache off;
}
```

`proxy_pass` 的端口后面不加斜杠，以保留请求路径。确保网关同时转发 WebSocket 和轮询请求。超时应大于服务端心跳间隔与超时之和，参见 [Socket.IO 反向代理说明](https://socket.io/docs/v4/reverse-proxy/)。静态托管平台如果只支持文件分发，可使用前面的 Matrix 外链方式。

## 申请加入互联聊天室

[互联聊天室](https://github.com/Jarvis0227/federated-chat)面向已有公开聊天室的博客。申请前先核对[加入要求和不予接入的情形](https://github.com/Jarvis0227/federated-chat#加入互联的要求)。普通友链、推荐友链和茶室互联分别管理。

### 申请前的联调清单

- [ ] 博客主页、聊天室和站点图标可公开访问。站长能处理违规内容、用户反馈和跨站投诉，并提供联系途径。
- [ ] 发言入口明确提示消息和已读回执的同步范围。只转发双方约定的公开房间内容，排除私聊、后台记录和非公开资料。
- [ ] 服务端对每名发送者和本站整体转发分别限流，覆盖文字、表情、图片和附件。共享账号仍按原发言人计数，超限时提示等待。
- [ ] 向授权维护者提供暂停、恢复双向同步的接口。实测暂停后两个方向都不转发，恢复后不会补发暂停期间的内容。
- [ ] 与维护者确认目标房间、入房权限和桥接方式。用两站的测试账号各发一条消息，检查来源、回执和重复转发。仅填写名录不会授予房间权限。

### 服务端如何连接 Matrix

1. 与维护者确认互联大厅使用的房间 ID，以及哪个账号负责收发。采用 `user` 时逐一确认参与用户的入房资格。采用 `relay` 时由专门的转发账号加入目标房间，站长账号与转发账号分开登记。
2. 在服务端配置 homeserver 的 HTTPS 地址、目标房间 ID 和凭据。这里只用作站点后端配置，字段名由你选择的桥接程序决定。用接入账号验证能读取目标房间、发送测试消息，并且接收端能分辨原作者和来源站。
3. 出站仅处理约定的本地公开消息。入站按房间 ID 过滤，记录 Matrix 事件 ID 与本站消息编号，收到自己发出的事件时跳过，避免来回转发。通过事件 ID 将已读回执对应到本地消息。参见 Matrix 的[增量同步](https://spec.matrix.org/latest/client-server-api/#get_matrixclientv3sync)、[发送事件](https://spec.matrix.org/latest/client-server-api/#put_matrixclientv3roomsroomidsendeventtypetxnid)和[已读回执](https://spec.matrix.org/latest/client-server-api/#receipts)。
4. 在双方都能看到测试消息后，再让页面显示已连接。暂停互联时停止转发与回执同步，记录暂停区间并丢弃该区间的待转发消息，恢复后只同步新消息。

### 申请表怎么填

| 表单内容 | 填写示例或规则 |
| --- | --- |
| 博客资料 | `siteName`、`siteDescription`、`siteUrl`、`siteIconUrl` 和 `color`。图标用图片直链，颜色可写 `#497ab4`。 |
| 聊天室 | `chatName` 填本站房间名称，`chatUrl` 填访客能打开的完整地址，如 `https://blog.example.org/chat/`。 |
| 站长 | `githubUsername` 不带 `@`。`matrixUserId` 始终填写站长本人的完整 ID，例如 `@owner:matrix.example.org`。 |
| 服务器 | `homeserver` 只填服务器名，可带端口，如 `matrix.example.org`，省略协议和路径。 |
| 独立账号 | 每人用自己的 Matrix 账号发言时，`matrixAccountType` 选 `user`，`matrixRelayUserId` 留空。 |
| 共享转发 | 由同一账号代发时选 `relay`，在 `matrixRelayUserId` 填实际转发账号，如 `@relay:matrix.example.org`。 |

1. 由站长[提交加入申请](https://github.com/Jarvis0227/federated-chat/issues/new?template=join.yml)。表单内容会公开。
2. 维护者核对站点资料，与站长确认 Matrix 接入方式和联调结果。审核通过后，维护者添加「审核通过」标签，GitHub Actions 校验表单并创建更新名单的 PR。
3. PR 合并到 `main` 后，站点才正式进入 [`members.json`](https://github.com/Jarvis0227/federated-chat/blob/main/members.json)。以后用登记的 GitHub 账号[更新站点资料](https://github.com/Jarvis0227/federated-chat/issues/new?template=update.yml)。换绑 GitHub 账号需联系维护者核实。

### 在茶室展示互联站点

由你的服务端读取[公开名单](https://raw.githubusercontent.com/Jarvis0227/federated-chat/main/members.json)，按 [Schema](https://github.com/Jarvis0227/federated-chat/blob/main/members.schema.json) 校验，筛出已经互通的其他站点，再通过 `GET /chat-api/federation/` 返回。只向浏览器提供展示字段。下面的示例对应已连接状态。

```json
{
  "enabled": true,
  "state": "connected",
  "members": [
    {
      "siteName": "示例博客",
      "siteDescription": "记录前端开发与摄影。",
      "siteUrl": "https://blog.example.org/",
      "chatName": "博客讨论区",
      "chatUrl": "https://blog.example.org/chat/",
      "siteIconUrl": "https://blog.example.org/icon.png",
      "color": "#497ab4"
    }
  ]
}
```

[茶室互联提示](../src/components/chat/ChatFederationNotice.svelte)加载后立即请求一次，随后每 30 秒刷新。服务端应按桥接实际状态更新 `state`。普通互联断开时可保留 `enabled: true` 并返回 `state: "offline"`，前端会提示「同步暂未连接，本站聊天可继续」。站点卡片只负责展示和跳转。跨站消息、回执、去重和暂停逻辑由服务端与 Matrix 桥接处理。

## 常见问题

| 现象 | 检查方法 |
| --- | --- |
| 导航里没有茶室或访问 `/chat/` 跳到 404 | 核对 `enabled`，重启开发服务器或重新构建并发布。 |
| 显示离线，接口返回 HTML | 在网络面板检查 `/chat-api/session/` 是否返回 JSON。若出现博客首页或 404，优先检查代理和静态站点的回退规则。 |
| 可以阅读，无法发言 | 检查访客会话、发言权限、限流提示及 Socket.IO 的 `chat:sync` 确认。使用本机示例时从开发站点进入，勿直接打开 8788 端口。 |
| 能看到站点卡片，收不到跨站消息 | 分开核对成员名单、Matrix 账号是否已入房、桥接权限和临时断联状态。 |
| 需要更换茶室名称 | 修改 `chatConfig.title` 和 `description`，重新构建。Matrix 房间名称和互联名单中的 `chatName` 需另行更新。 |

[返回 README](../README.md) · [推荐友链](recommended-friends.md) · [互联聊天室项目](https://github.com/Jarvis0227/federated-chat)
