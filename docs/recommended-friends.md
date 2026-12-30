# 推荐友链

在 [`src/config/friendsConfig.ts`](../src/config/friendsConfig.ts) 的 `friendsConfig` 数组里，给一条已启用的友链加上 `recommended: true`，就能在 `/friends/` 显示推荐标记。月份和理由都可以省略。基本展示只需要静态构建，无需评论、统计或审核服务。

示例站用 Firefly、Astro Theme Pure 和 Fuwari 演示三张资源卡片。前两张分别标注 5 月和 9 月，最后一张保留普通样式。月份仅供演示，不代表与项目作者建立了互链。

![示例站的友链列表、月份标记和标签筛选](images/demo-friends.png)

## 把普通友链改为推荐

下面的对象可以直接替换 `friendsConfig` 数组中原有的 Fuwari 条目。保留同一条记录，避免列表出现两张相同的卡片。

```ts
{
    title: "Fuwari",
    siteurl: "https://github.com/saicaca/fuwari",
    imgurl: "/images/demo/friends/fuwari.svg",
    desc: "用 Astro 和 Markdown 搭建个人博客。",
    tags: ["Astro", "主题", "写作"],
    recommended: true,
    recommendationMonth: 10,
    recommendationReason: "第一次写 Astro 博客，可以对照它的示例文章查看封面、日期和标签怎么填写。",
    rss: [],
    weight: 10,
    enabled: true,
},
```

自行添加站点时，将头像放在 `public/` 下，例如 `public/images/friends/leaf.webp` 对应 `imgurl: "/images/friends/leaf.webp"`。可选的 `screenshot` 指向主页截图。使用自己的名单后，一并修改 `friendsPageConfig.description` 和[友链申请说明](../src/content/spec/friends.mdx)。

| 字段 | 在友链页上的效果 |
| --- | --- |
| `enabled` | 设为 `true` 才进入列表。设为 `false` 会从启用名单移除该条目。 |
| `recommended` | 设为 `true` 显示推荐徽标，并列入「推荐友链评选规范」。改回 `false` 可保留普通友链。仅填写月份或理由不会开启推荐。 |
| `recommendationMonth` | 建议填 1 到 12 的整数。填 `10` 显示「10月份推荐友链」。省略时显示「推荐友链」，弹窗归入「其他推荐友链」。 |
| `recommendationReason` | 在评选规范弹窗中说明推荐理由。未填时显示「暂未填写推荐理由。」 |
| `recommendedTier` | 省略或填 `"full"` 时使用完整效果。填 `"degraded"` 保留推荐样式，省去列表卡片的扫光和流星动画。 |
| `weight` | 默认按数值从大到小排序。推荐标记不会置顶。若 `friendsPageConfig.randomizeSort` 为 `true`，生成列表时会打乱顺序。 |

[友链页](../src/pages/friends.astro)把 `siteurl` 与 [`siteConfig.site_url`](../src/config/siteConfig.ts) 比较，忽略协议、开头的 `www.`、末尾斜杠和大小写。匹配本站的条目显示「本站主理人」，不计入推荐名单。`friendsProjects` 供「加入的项目」使用，推荐名单取自 `friendsConfig`。

## 访客如何查看

- **查看理由**。点击「推荐友链评选规范」打开名单。弹窗按月份升序分组，同月沿用列表顺序，未填月份的推荐放在最后。月份没有年份和有效期，跨月后不会自动撤销或轮换。
- **搜索与筛选**。搜索框匹配名称、简介和标签，忽略大小写。点击一个标签后，搜索会在该标签范围内继续筛选。点击「全部」解除标签限制，清空搜索框恢复完整列表。普通外站卡片最多展示前三个标签，但筛选会用到全部标签。月份和推荐理由不参与搜索。
- **访问站点**。点击正常卡片会在新标签页打开站点，卡片上的星标和月份也属于这个链接。要单独筛出推荐站点，可自行给这些条目统一添加 `"推荐"` 标签。名单弹窗仍展示全部推荐。

![推荐友链评选规范中的分月名单与推荐理由](images/demo-recommendations.png)

### 谁决定推荐

[评选规范组件](../src/components/friends/FriendRecommendationGuide.astro)列出了示例站的收录要求和站长挑选时关注的内容，包括原创性、更新情况、阅读体验和资料完整度。使用自己的规则时，在该组件中修改「推荐评选标准」「友链收录与维护」两节。

[朝朝听雨的评选说明](https://rainzt.cn/friends/)还列出了 AI 辅助的页面与文章评价。公开模板没有自动评分步骤。站长阅读对方的文章后自行决定是否推荐、推荐月份及理由。提交友链申请、访问量增加、成功抓取 RSS 或探测到更低的延迟，都不会改写配置。修改名单后需要重新构建并发布。

## 卡片上的时间和数字

| 信息 | 来源与更新方式 |
| --- | --- |
| 推荐月份 | 站长填写的 `recommendationMonth`。与文章的发布日期分开维护。 |
| 最近更新 | 取订阅源中最近一篇有日期的文章，按北京时间显示。无有效日期时显示「RSS 暂无」。友链页在开发模式下只读快照，生产构建时读取订阅源，失败时可沿用已有缓存。 |
| HTTP 响应时间 | `pnpm friend-latency` 会向已启用的站点发出 HTTP 请求，并将结果写入 [延迟快照](../src/data/friends-latency-snapshot.json)。重新构建后显示探测节点的结果。无记录时显示「未检测」。 |
| 点击次数 | 外站卡片统计从本站点出的次数，本站卡片显示本站总访问次数。公开模板默认不显示友链页计数。启用时须在 [统计配置](../src/config/analyticsConfig.ts) 配好 Umami 采集脚本、`websiteId`、`shareId` 和 `shareApiBase`，并让服务能读取 `friend-link-click` 事件。 |

`rss` 可以填一个订阅地址或地址数组。省略时会尝试发现订阅源，显式填 `[]` 可跳过探测。示例中的三个 GitHub 项目都使用空数组，因此不会给朋友圈添加文章。HTTP 响应时间探测是单独的命令，不受 `rss` 控制。

## 在月刊里引用推荐卡片

[十一月刊](https://rainzt.cn/posts/monthly-2026-11/#11月份推荐友链)为三个站点分别配了卡片和评语。在一篇 `.mdx` 文章的 frontmatter 下方导入 [`MonthlyFriendRecommendation`](../src/components/article/MonthlyFriendRecommendation.astro)。下面的例子使用仓库自带的 Firefly 条目。

```mdx
import MonthlyFriendRecommendation from "@components/article/MonthlyFriendRecommendation.astro";

<MonthlyFriendRecommendation site="https://github.com/CuteLeaf/Firefly">
  <p>这期拆开 Firefly 的首页，看看全屏壁纸和文章列表如何共用一套布局。</p>
</MonthlyFriendRecommendation>
```

- `site` 必须与已启用条目的 `siteurl` 完全一致，末尾斜杠也要一致。找不到时，组件仍显示「推荐理由」和正文，但不会生成站点卡片。
- 卡片在构建时读取站名、头像、月份、标签和可选截图。推荐理由取自组件内的正文，便于每期单独撰写。修改配置会影响再次构建的往期卡片。
- 月刊不会按月份自动插入卡片。组件只查找启用的条目，未检查 `recommended`、`recommendedTier` 或站点可见状态。撤销推荐或暂停外链时，请一并检查引用这张卡片的文章。

## 与其他页面的联动

- **朋友圈**。成功读到订阅文章后，[朋友圈](../src/pages/moments.astro)会按来源网址匹配推荐站点，在时间线与随机文章卡片中标记。推荐本身不会产生订阅内容。
- **评论和欢迎提示**。启用 Waline 后，[评论区](../src/components/comment/Waline.astro)按评论者填写的网站地址识别推荐友链。Aemeath 首页的[欢迎提示](../src/components/features/WelcomeToast.astro)可从浏览器保存的评论资料识别同一站点。这些标记仅供展示，不能用于身份验证或授予权限。
- **听雨茶室**。接入茶室后，[分享列表](../src/utils/chat-share-catalog.ts)会为可用的推荐友链附上标记。聊天用户的身份标签由茶室服务提供。静态模板默认关闭茶室。参见[建房和接入步骤](tea-room.md)。

## 站点失联与撤销推荐

`visibilityStatus` 控制友链页的跳转状态。出现异常时，卡片仍可见，链接暂停。起始时间填 Unix 时间戳，单位为秒。

| 状态 | 起始字段 | 页面行为 |
| --- | --- | --- |
| `"normal"` | 无 | 正常跳转。 |
| `"temporarily_unavailable"` | `unavailableStartedAt` | 标为短暂失联，显示 30 天倒计时。 |
| `"policy_violation"` | `violationStartedAt` | 标为违规友链，隐藏简介，显示 7 天倒计时。 |

[倒计时](../src/utils/friend-remediation.ts)缺少起始时间时显示「整改期限待同步」，到期后显示「将于3日内清除」。静态站没有定时删除任务。恢复、移除或取消推荐由站长修改配置并重新发布。仅暂停跳转仍会保留推荐名单中的位置。

如已接入 [`serviceConfig.friendVisibilityUrl`](../src/config/serviceConfig.ts)，[浏览器端脚本](../src/scripts/friend-visibility.ts)可为本地状态正常的链接补充动态状态。本地明确配置的异常状态优先。公开模板中该地址留空。

## 发布前验证

1. 运行 `pnpm dev`，打开 `/friends/`。原始示例应有三张卡片，规范弹窗内只有 5 月的 Firefly 和 9 月的 Astro Theme Pure。
2. 点击「主题」标签，再搜索 `Fuwari`，应只剩一张卡片。清空搜索并选择「全部」后，列表恢复三张。
3. 用本文示例替换 Fuwari，确认 10 月分组出现。删除月份字段后，它应移到「其他推荐友链」。将 `recommended` 设为 `false` 后，普通卡片仍可访问。
4. 如有月刊引用，打开对应文章核对链接、卡片与本期理由。检查 [`/friends/directory.json`](../src/pages/friends/directory.json.ts) 输出的公开字段，避免把审核记录或私人联系方式写入配置。
5. 恢复准备发布的名单，依次运行 `pnpm check`、`pnpm type-check`、`pnpm build` 和 `pnpm preview`。在预览站复查一次，与开发环境对照 RSS 日期和探测结果。

[返回 README](../README.md) · [友链字段类型](../src/types/friendsConfig.ts) · [筛选逻辑](../src/scripts/friends-runtime.js)
