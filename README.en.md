<div align="center">
  <h1>Aemeath</h1>
  <p><strong>朝朝听雨 · 物物而不物于物，念念而不念于念</strong></p>
  <p>A personal blog with two layouts, an illustrated journal and a shared Markdown library.</p>
  <p>
    <a href="https://rainzt.cn/">Live blog</a> ·
    <a href="https://github.com/Jarvis0227/Aemeath">Source</a> ·
    <a href="https://github.com/Jarvis0227/Aemeath/issues">Report an issue</a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Aemeath-V4.17.3-4A67D6" alt="Aemeath V4.17.3">
    <a href="https://astro.build/"><img src="https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white" alt="Astro 7"></a>
    <a href="https://svelte.dev/"><img src="https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte&logoColor=white" alt="Svelte 5"></a>
    <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.23.4-339933?logo=node.js&logoColor=white" alt="Node.js 22.23.4 or later">
    <img src="https://img.shields.io/badge/pnpm-9.14.4-F69220?logo=pnpm&logoColor=white" alt="pnpm 9.14.4">
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-97CA00" alt="MIT License"></a>
  </p>
  <p><a href="README.md">简体中文</a> · <strong>English</strong></p>
</div>

<p align="center">
  <a href="#theme-previews">Previews</a> ·
  <a href="#features">Features</a> ·
  <a href="#local-development">Quick start</a> ·
  <a href="#sample-content">Examples</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#writing-a-post">Writing</a> ·
  <a href="#static-deployment">Deployment</a> ·
  <a href="#commands">Commands</a>
</p>

Aemeath is the open-source edition of [Rain’s personal blog](https://rainzt.cn/). Astro builds the pages from Markdown and MDX. Svelte handles interactive features such as search, appearance settings and the table of contents. Readers can switch between an illustrated homepage and a quieter reading layout without changing the address of a post.

The public edition includes three sample posts in Simplified Chinese, a seven-image gallery and a directory of open-source projects. You can build and explore these pages without a database or service credentials. The live blog has its own articles, reader accounts and community services.

## Theme previews

### Aemeath

A full-screen illustration frames a journal card with ribbon bookmarks and character stickers. Try the glass card to show your configured site title, or select **纯享模式** to hide the controls and enjoy the wallpaper.

<p align="center">
  <a href="https://rainzt.cn/?siteTheme=aemeath">
    <img src="docs/images/home-aemeath.png" alt="Aemeath homepage with a full-screen illustration, a central introduction card and character stickers" width="100%">
  </a>
</p>

<p align="center"><a href="https://rainzt.cn/?siteTheme=aemeath">Explore Aemeath →</a></p>

### Pure

Pure opens directly on the post list. Faded covers give each entry its own color, while the reading view keeps the current heading in sight as you scroll.

<p align="center">
  <a href="https://rainzt.cn/?siteTheme=pure">
    <img src="docs/images/home-pure.png" alt="Pure homepage with a compact header, post excerpts, cover images and a profile sidebar" width="100%">
  </a>
</p>

<p align="center"><a href="https://rainzt.cn/?siteTheme=pure">Explore Pure →</a></p>

Both layouts share one collection of posts, URLs, navigation and comment threads. The browser remembers the layout separately from light or dark mode. See the [theme implementation notes in Chinese](docs/site-themes.md).

### Link directory and mobile previews

[![Desktop link directory with three example project cards](docs/images/demo-friends.png)](docs/images/demo-friends.png)


<table>
  <tr>
    <td width="33%"><a href="docs/images/demo-home.png"><img src="docs/images/demo-home.png" alt="Journal homepage on a phone" width="100%"></a></td>
    <td width="33%"><a href="docs/images/demo-article.png"><img src="docs/images/demo-article.png" alt="A Markdown post on a phone" width="100%"></a></td>
    <td width="33%"><a href="docs/images/demo-gallery.png"><img src="docs/images/demo-gallery.png" alt="Gallery on a phone" width="100%"></a></td>
  </tr>
  <tr><td align="center">Homepage</td><td align="center">Article</td><td align="center">Gallery</td></tr>
</table>

## Features

| Area | What you can try |
| --- | --- |
| Homepage | Choose a journal or glass card, set separate desktop and mobile wallpapers, adjust fonts and accent colors, and switch between grid and list views. |
| Reading | Follow the nested table of contents, jump to a section, browse related posts and navigate by tag, category or publication date. |
| Writing | Add local covers, callouts, KaTeX equations, diagrams, highlighted code and links between notes. Use MDX for articles that need components. |
| Discovery | Search full text with Pagefind, subscribe via RSS or follow other blogs through the feed on `/moments/`. |
| Collections | Organize albums, curate a link directory, offer a random visit through `/links/` and keep a dated site changelog. |
| Community | Connect a comment provider, add a guestbook or supply your own backend for the optional tea room. |

### What changed in V4.17.3

The December issue opens with seven illustrated postcards. After a reader reaches the last spread and enters the article, the same browser opens the text directly on the next visit. **回看** near the cover replays the introduction. Section links bypass it, and readers who prefer reduced motion can start it manually. The article remains readable if the animation fails to load.

## Local development

Use **Node.js 22.23.4 or later** and **pnpm 9.14.4**. The project pins the package manager in [`package.json`](package.json). If pnpm is missing, install it with `npm install --global pnpm@9.14.4`.

```sh
git clone https://github.com/Jarvis0227/Aemeath.git
cd Aemeath
pnpm install --frozen-lockfile
pnpm dev
```

Open the address printed by Astro, usually [localhost:4321](http://localhost:4321/). Try [the introductory post](http://localhost:4321/posts/first-post/), change its title in your editor and save. Use the [production preview](#static-deployment) to test the full search index.

## Sample content

The first two screenshots show the author’s live site. The link directory and mobile screenshots show the examples included here. The paths below are relative to your running site. The source links open files in this repository.

| Route | Example | Source |
| --- | --- | --- |
| `/posts/first-post/` | Pinned setup guide with an article-local cover | [Guide](src/content/posts/first-post/index.md) |
| `/posts/markdown-guide/` | A rain diary with a table, an equation, a collapsible answer and runnable JavaScript | [Markdown source](src/content/posts/markdown-guide/index.md) |
| `/posts/monthly-2026-12/` | A year in seven postcards, with a replayable introduction | [Article](src/content/posts/monthly-2026-12/index.md) · [Scene data](public/monthly-2026-12/issue.js) |
| `/friends/` | Firefly, Astro Theme Pure and Fuwari, each with a local icon | [Project cards](src/config/friendsConfig.ts) · [Page copy](src/content/spec/friends.mdx) |
| `/gallery/postcards/` | Seven illustrations shared with the December issue | [Album metadata](src/config/galleryConfig.ts) · [Image list](public/gallery/postcards/urls.txt) |
| `/about/` and `/guestbook/` | A short introduction and a writing prompt | [About](src/content/spec/about.md) · [Guestbook](src/content/spec/guestbook.md) |
| `/blog-changelog/` | A timeline of site updates | [Changelog entries](src/data/blog-changelog.ts) |

### Replace the examples

1. **Posts**. Edit an existing `index.md` to keep its URL. To retire a sample, mark it as a draft or remove its folder. Update links in the [profile](src/config/profileConfig.ts), [sidebar announcement](src/config/announcementConfig.ts), About page and other posts. Keep the files under `src/content/spec/` in place and edit their contents.
2. **December issue**. Keep the slug `monthly-2026-12` to reuse the [opening component](src/components/article/DecemberOpening.astro). Edit the seven notes, closing text and artwork paths in `issue.js`. Preserve the order of the image slots. The [article route](src/pages/posts/%5B...slug%5D.astro) selects the introduction by slug.
3. **Albums**. Match an album’s `id` to a directory under `public/gallery/`. Place images in that directory or list paths in `urls.txt`, one per line. An explicit `cover` takes priority over a file named `cover.*`, followed by the first photo.
4. **Links and feeds**. Each sample project uses `rss: []` to skip feed discovery. To include a blog in `/moments/`, set `rss` to a feed URL or omit the field for automatic discovery. Failed requests can fall back to a previous snapshot when available.

## Configuration

Start with [`siteConfig.ts`](src/config/siteConfig.ts). Replace `https://example.com` in `site_url` with your public origin so that generated links, RSS and the sitemap use your domain. Set `title`, `navbar.title`, `subtitle`, `description`, `siteStartDate` and `timezone` for your site. To use the English interface, set `SITE_LANG` to `"en"` and translate any custom labels, page copy and sample articles you keep.

| Task | Files and settings |
| --- | --- |
| Personalize the profile | [`profileConfig.ts`](src/config/profileConfig.ts) holds the avatar, name, biography and four sample links. Also review the navigation logo and favicon entries in `siteConfig.ts`. |
| Set the default layout | In [`siteThemeConfig.ts`](src/config/siteThemeConfig.ts), choose `"aemeath"` or `"pure"` for `defaultTheme`. Test the default in a fresh browser profile. |
| Change the artwork | [`backgroundWallpaper.ts`](src/config/backgroundWallpaper.ts) selects desktop and mobile images. The journal lettering is part of [`journal.webp`](public/images/summer/journal.webp). Changing `siteConfig.title` places a text label over the original lettering. The glass card always uses your configured title. |
| Arrange the page | Edit [navigation](src/config/navBarConfig.ts), [sidebars](src/config/sidebarConfig.ts), [fonts](src/config/fontConfig.ts) and [footer settings](src/config/footerConfig.ts). Use `siteConfig.pages` for page visibility. |
| Add collections | Review [music](src/config/musicConfig.ts), [sponsorship](src/config/sponsorConfig.ts) and the [bill summary template](src/data/billsSummary.json) before publishing any data. |

### Optional services

The default static build works with the settings below left blank or disabled.

| Feature | How to connect it |
| --- | --- |
| Comments and guestbook | [`commentConfig.ts`](src/config/commentConfig.ts) defaults to `type: "none"`. Choose Waline, Twikoo, Giscus, Artalk or Disqus and fill in that provider’s public settings. Waline uses the letter-style composer. |
| Analytics | Set up [`analyticsConfig.ts`](src/config/analyticsConfig.ts). The public Umami dashboard needs `websiteId`, `shareId` and `shareApiBase`. |
| Status and moderation | [`serviceConfig.ts`](src/config/serviceConfig.ts) holds optional endpoints for server metrics, friend visibility, comment labels and related services. |
| Tea room | [`chatConfig.ts`](src/config/chatConfig.ts) ships with `enabled` and `musicEnabled` set to `false`. The repository includes the client. Supply a compatible HTTP API at `/chat-api` and Socket.IO at `/chat-api/socket.io` before enabling it. The jukebox needs separate music endpoints and authorized media. |

When chat is enabled, the [development proxy](astro.config.mjs) forwards `/chat-api` to `http://127.0.0.1:8788`. Configure the equivalent HTTP and WebSocket routes on your host. Keep private credentials in your backend. Browser configuration, static assets and anything committed to a public repository are visible to readers.

## Writing a post

```sh
pnpm new-post coastal-notes/index
```

This creates `src/content/posts/coastal-notes/index.md` and leaves an existing file untouched. Use an explicit `.mdx` extension for MDX. The scaffold starts with `draft: false`. Switch it to `true` while you write.

### Frontmatter

Only `title` and `published` are required. Keep the date unquoted. This example works without a cover file.

```markdown
---
title: Notes from the coast
published: 2026-12-12
description: A walk along the shore after the last train.
tags: [Travel, Photography]
category: Journal
draft: true
aiPolished: false
---

## Last light

By the time I reached the pier, the tide had covered three steps.
```

| Optional fields | Behavior |
| --- | --- |
| `image`, `imageColor` | Use `image: "./cover.webp"` for an adjacent file. A quoted hex color such as `"#779ec2"` sets the Pure article gradient. |
| `updated`, `lang` | Record the revision date and the language of this post. |
| `pinned`, `pinnedOrder` | Pinned posts appear first. Lower order values come first among pinned posts. |
| `comment` | Set to `false` to close comments on this post. |
| `aiSummary`, `aiPolished` | Supply a summary and set the AI assistance disclosure to reflect how the article was written. The disclosure defaults to `true`. |

See the [content schema](src/content.config.ts) for all fields. Setting `draft: true` excludes a post from the production listing. Its source remains visible in a public repository.

### Markdown extensions

Try this in the new post while the examples are installed. The wiki link resolves the directory name `first-post` and displays your custom label.

````markdown
> [!TIP]
> Compare the same article in both themes.

See [[first-post|the setup guide]].

The average is $r = \frac{72}{12} = 6$.

```js title="rain.mjs"
const drops = [12, 36, 24]
console.log(drops.reduce((sum, n) => sum + n, 0) / 12)
```

<details>
<summary>What does the result mean?</summary>
<p>Six drops per minute over the twelve-minute interval.</p>
</details>
````

Compare the [source](src/content/posts/markdown-guide/index.md) with the [rendered guide on your local server](http://localhost:4321/posts/markdown-guide/). Mermaid and PlantUML diagrams use fenced code blocks. Review the [PlantUML server setting](src/config/plantumlConfig.ts) before adding diagrams with private information.

## Static deployment

Set `draft: false` on the posts you want to publish. Run the checks and build from the repository root.

```sh
pnpm check
pnpm type-check
pnpm build
pnpm preview
```

| Hosting setting | Value |
| --- | --- |
| Install command | `pnpm install --frozen-lockfile` |
| Build command | `pnpm build` |
| Publish directory | `dist/` |
| Site path | `/` with trailing slashes and directory indexes |

The build generates icons, image placeholders and avatar colors, renders the site, subsets fonts and indexes the result with Pagefind. Publish the complete contents of `dist/`, including `_astro/` and `pagefind/`. Set up the host to serve `404.html` for missing pages.

Before switching domains, load a post directly, refresh it, search for a phrase from its body and inspect `/rss.xml` and `/sitemap-index.xml`. Changes to posts, gallery lists and feed snapshots take effect on the published site after a new build.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` or `pnpm start` | Generate missing avatar colors and start Astro in development mode. |
| `pnpm new-post <path>` | Create a Markdown or MDX file under `src/content/posts/`. |
| `pnpm post-studio` | Run the local editor on port 4323. Use it only on a trusted development machine. |
| `pnpm check` and `pnpm type-check` | Check Astro files and TypeScript declarations. |
| `pnpm build` and `pnpm preview` | Produce and serve the production build locally. |
| `pnpm friend-colors --refresh` | Recompute avatar colors after an image changes at the same URL. |
| `pnpm friend-latency` | Probe enabled links from the machine running the command and update the latency snapshot. |
| `pnpm format` and `pnpm lint` | Apply Biome formatting and safe fixes to `src/`. Both commands write files. |

## Credits and licensing

Aemeath builds on [CuteLeaf’s Firefly](https://github.com/CuteLeaf/Firefly) and [saicaca’s Fuwari](https://github.com/saicaca/fuwari). Thanks to both projects and their contributors for the foundation of this blog.

- The project code carries the [MIT License](LICENSE). Retain the included copyright and license notices.
- The Pure layout adapts [Astro Theme Pure](https://github.com/cworld1/astro-theme-pure). Its [Apache 2.0 license](docs/licenses/astro-theme-pure-LICENSE.txt) is included.
- The bill dashboard adapts [dumplingandcakeblog](https://github.com/tianshihao2003/dumplingandcakeblog). See its [attribution](docs/licenses/dumplingandcakeblog-NOTICE.md) and [MIT license](docs/licenses/dumplingandcakeblog-MIT.txt).
- Illustrations, characters, fonts and other third-party media retain their own licenses and rights. Check the terms for each asset before reusing it.
