<div align="center">
  <h1>GleanBlog</h1>
  <p><strong>Keep learning, keep shipping</strong></p>
  <p>A personal blog built with Astro 7 and Svelte, shipping two site themes: GleanBlog and Pure.</p>
  <p>
    <a href="https://example.com/">Visit the blog</a> ·
    <a href="https://github.com/LdyTima/GleanBlog">GitHub</a> ·
    <a href="https://github.com/LdyTima/GleanBlog/issues">Report an issue</a>
  </p>
  <p>
    <a href="https://astro.build/"><img src="https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white" alt="Astro 7"></a>
    <img src="https://img.shields.io/badge/GleanBlog-V1.0.0-4A67D6" alt="GleanBlog V1.0.0">
    <a href="https://svelte.dev/"><img src="https://img.shields.io/badge/Svelte-UI-FF3E00?logo=svelte&logoColor=white" alt="Svelte UI"></a>
    <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&logoColor=white" alt="Node.js 22.12+">
    <img src="https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white" alt="pnpm 9">
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-97CA00" alt="MIT License"></a>
  </p>
  <p><a href="README.md">简体中文</a> · <strong>English</strong></p>
</div>

<p align="center">
  <a href="#theme-previews">Theme previews</a> ·
  <a href="#features">Features</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#content-and-configuration">Configuration</a> ·
  <a href="#images-and-assets">Images</a> ·
  <a href="#project-structure">Project structure</a> ·
  <a href="#license-and-credits">Credits</a>
</p>

## Theme previews

### GleanBlog · Wallpapers, cards and a personal homepage

A full-screen wallpaper, an introduction card, character decorations and sidebar widgets give the homepage its own atmosphere.

<p align="center">
  <img src="docs/images/home-aemeath.png" alt="GleanBlog homepage with a full-screen wallpaper, introduction card, top navigation and character decorations" width="100%">
</p>

### Pure · Minimal navigation and focused reading

Whitespace, article lists and lightly bordered cards, with minimal navigation, a profile block and a recent-comments sidebar.

<p align="center">
  <img src="docs/images/home-pure.png" alt="Pure homepage with minimal navigation, article list, fading covers and a profile sidebar" width="100%">
</p>

| | GleanBlog | Pure |
| --- | --- | --- |
| Homepage | Wallpaper plus introduction, card-based content | Article list with summaries and covers |
| Layout | Multiple sidebars and decorative widgets | Minimal navigation and a reading sidebar |
| Appearance | Wallpaper, hue, card style and display preferences | Whitespace, light borders and typographic hierarchy |
| Shared content | Posts, pages, navigation, comments and config are shared | Switching themes keeps the same content and routes |

Both layouts can be switched from **Appearance settings → Site theme**. The theme choice and the light/dark choice are stored separately. The default theme lives in [`src/config/siteThemeConfig.ts`](src/config/siteThemeConfig.ts); see [the dual-theme notes](docs/site-themes.md) for details.

> **A re-development based on [Aemeath](https://github.com/Jarvis0227/Aemeath).** This project keeps Aemeath's dual-theme architecture and most of its page capabilities, then adapts them into this site: the theme switch moved into appearance settings, appearance options were trimmed, project and bookmark pages were added, and all branding was replaced. Aemeath itself is built on [CuteLeaf / Firefly](https://github.com/CuteLeaf/Firefly) and [saicaca / Fuwari](https://github.com/saicaca/fuwari).

## Features

- **Two themes and appearance controls** — layout switching, light/dark, fonts, hue, card style, wallpapers and responsive layout.
- **Writing and reading** — Markdown / MDX, categories, tags, archive, Pagefind full-text search, RSS and table of contents.
- **Personal pages** — about, projects, bookmarks, friends, moments, guestbook, tools and changelog.
- **Hobbies and records** — gallery, anime list, music, sponsorship and bills.
- **Comments and site data** — comment providers, emoji and labels, analytics, friend-link probing.
- **Local content workflow** — post scaffolding, a local editing studio, content type checks, image and font processing, static builds.

Comments, analytics and some status widgets need your own services. Without them the pages fall back to explanations or empty states.

## Getting started

Requires **Node.js 22.12+** and **pnpm 9**.

```sh
git clone https://github.com/LdyTima/GleanBlog.git
cd GleanBlog
pnpm install
pnpm dev
```

The dev server runs at `http://localhost:4321`. Fill in your site profile first, then write your first post.

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the local dev server |
| `pnpm new-post <name>` | Scaffold a post under `src/content/posts/` |
| `pnpm post-studio` | Start the local post editor |
| `pnpm check` | Run Astro diagnostics and sync content types |
| `pnpm type-check` | Run the TypeScript checker |
| `pnpm build` | Build the site plus the Pagefind search index |
| `pnpm preview` | Preview the production build |

## Content and configuration

| Config | Purpose |
| --- | --- |
| [`siteConfig.ts`](src/config/siteConfig.ts) | Title, URL, language, start date and page switches |
| [`profileConfig.ts`](src/config/profileConfig.ts) | Name, avatar, bio and social links |
| [`projectConfig.ts`](src/config/projectConfig.ts) | Repository and project name used by the footer, about page and RSS |
| [`siteThemeConfig.ts`](src/config/siteThemeConfig.ts) | Default theme and theme switch |
| [`navBarConfig.ts`](src/config/navBarConfig.ts) | Navigation labels, order and menus |
| [`booknavConfig.ts`](src/config/booknavConfig.ts) | Bookmark navigation groups and sites |
| [`backgroundWallpaper.ts`](src/config/backgroundWallpaper.ts), [`fontConfig.ts`](src/config/fontConfig.ts) | Wallpapers, background video and fonts |
| [`friendsConfig.ts`](src/config/friendsConfig.ts), [`galleryConfig.ts`](src/config/galleryConfig.ts) | Friends, RSS and gallery |
| [`commentConfig.ts`](src/config/commentConfig.ts), [`analyticsConfig.ts`](src/config/analyticsConfig.ts) | Comment and analytics providers |
| [`footerConfig.ts`](src/config/footerConfig.ts) | Footer content and filing links |

Set `site_url` to your own domain, point `projectConfig.ts` at your repository, and set the site start date. Standalone page content lives in [`src/content/spec/`](src/content/spec/).

Posts are Markdown or MDX files under [`src/content/posts/`](src/content/posts/). Projects live in [`src/content/projects/`](src/content/projects/), where the body is the project README and the frontmatter drives the card and detail page.

## Images and assets

Every replaceable image — avatar, wallpapers, covers, intro characters, favicon, sponsor QR codes and more — is listed in [`docs/图片替换清单.md`](docs/图片替换清单.md) (Chinese). Replace the files listed there; no component changes are needed.

## Project structure

```text
src/
├── config/       Site and theme configuration
├── content/      Posts, projects and standalone pages
├── components/   Astro and Svelte components
├── layouts/      Page layouts
├── pages/        Routes and static API endpoints
├── styles/       Global and component styles
└── data/         Site data templates
public/           Static assets
scripts/          Build and content helpers
docs/
├── images/       README theme screenshots
└── licenses/     Third-party licenses and notices
```

## License and credits

GleanBlog is a re-development based on [Aemeath](https://github.com/Jarvis0227/Aemeath): the dual-theme architecture, page components and content organization come from upstream, with site-specific changes layered on top. Aemeath in turn builds on [CuteLeaf / Firefly](https://github.com/CuteLeaf/Firefly) and [saicaca / Fuwari](https://github.com/saicaca/fuwari); thanks to the original authors and contributors. The Pure layout is adapted from [Astro Theme Pure](https://github.com/cworld1/astro-theme-pure), keeping its [Apache-2.0 notice](docs/licenses/astro-theme-pure-LICENSE.txt).

Code is released under the [MIT License](LICENSE); third-party notices live in [`docs/licenses/`](docs/licenses/). Characters, wallpapers, music and other third-party assets remain under their own licenses.
