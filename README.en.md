<h1 align="center">dsh-wallpaper-engine</h1>

<p align="center">
  <strong>Turn your Wallpaper Engine library into a DeepSeek Harness skin</strong> — browse every wallpaper in your local WE repositories, pick one, and its colors and picture instantly become the DSH interface theme.
</p>

<!-- README-I18N:START -->

<p align="center">
  <a href="./README.md">简体中文</a> · <strong>English</strong>
</p>

<!-- README-I18N:END -->

<p align="center">
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/platform-Windows-0078D6.svg" alt="Windows" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/language-JavaScript-f7df1e.svg" alt="JavaScript" />
  <img src="https://img.shields.io/badge/plugin-Cordis-8b5cf6.svg" alt="Cordis plugin" />
</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#usage">Usage</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#development">Development</a> ·
  <a href="#publish">Publish</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

---

## Overview

A [Cordis](https://github.com/cordiverse/cordis) plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Desktop that turns your local [Wallpaper Engine](https://store.steampowered.com/app/431960/Wallpaper_Engine/) library into a DSH skin:

1. **Browse** — enumerate every wallpaper in Steam Workshop, `myprojects`, `defaultprojects`, and any custom folders you add.
2. **Skin** — click a wallpaper and its accent color and picture are applied to the DSH interface immediately (backgrounds, buttons, borders, sidebar).

> [!NOTE]
> **Fully read-only** against Wallpaper Engine — it never modifies WE files or invokes its interfaces; it only reads repositories and config.

---

## Features

| Capability | Description |
| --- | --- |
| **Wallpaper library browsing** | Scans Workshop (app 431960), local projects and custom folders; supports search, type and age-rating filters |
| **One-click skinning** | Applies the theme instantly via the built-in `ThemeRuntime` (`ctx.theme.overrideTokens`) — no restart |
| **Smart color source** | Uses the author's `schemecolor` when viable, otherwise extracts the dominant color from the preview image |
| **Real picture recovery** | Extracts the wallpaper's actual texture from `scene.pkg`, so static scenes show the full image rather than a thumbnail |
| **Video wallpapers** | Plays the real media file for animated/video wallpapers — moving and crisp |
| **Tint control** | Slider controls backdrop brightness and how strongly the accent colors the surfaces |
| **Text color customization** | Pick a color and depth for the left rail, workspace, sessions and icons |
| **Age-rating filter** | Filter the library by Everyone / Questionable / Mature |
| **Zero build, zero native deps** | Plain ESM + a vanilla-JS panel. Works wherever DSH Desktop does |

---

## Quick start

> [!NOTE]
> The plugin runs as a profile-level Cordis plugin on the `desktop` profile. Paths below assume the Harness home is the default `~/.dsh`; if `DSH_HOME` is set, use `$DSH_HOME/profiles/desktop/`.

### 1. Add the package to the desktop profile

With the `dsh` CLI:

```bash
dsh plugin --profile desktop add dsh-wallpaper-engine
```

Without the CLI (desktop app only), inside `~/.dsh/profiles/desktop/`:

```bash
pnpm add dsh-wallpaper-engine
```

### 2. Enable the plugin row in the profile patch

Edit `~/.dsh/profiles/desktop/cordis.patch.yml` and append:

```yaml
- insert:
    - id: dsh-wallpaper-engine
      name: dsh-wallpaper-engine
```

### 3. Restart DSH Desktop

A floating brush button appears bottom-right of the DSH window. Click it to open the wallpaper picker.

---

## Usage

1. Click the floating brush button (bottom-right).
2. Search or scroll the wallpaper grid; filter by type or age rating.
3. Click a wallpaper — the DSH interface re-skins immediately.
4. Use the **Tint** slider to control how strongly the accent colors the background.
5. Toggle **Apply skin** off (or click **Reset**) to restore the native theme.

The selected wallpaper and its options are also editable from DSH **Settings**, under the `dsh-wallpaper-engine` section.

### Screenshots

> Served via the jsDelivr CDN so they render reliably. If an image fails to load, browse the repo's [`assets/`](assets/) directory.

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/sixgod-yyds/dsh-wallpaper-engine@main/assets/panel.png" alt="Wallpaper picker panel" width="720" />
</p>
<p align="center"><sub>Wallpaper picker panel</sub></p>

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/sixgod-yyds/dsh-wallpaper-engine@main/assets/skin.png" alt="DSH interface after applying a wallpaper skin" width="720" />
</p>
<p align="center"><sub>DSH interface after applying a wallpaper skin</sub></p>

---

## Configuration

The plugin row accepts a `config` map — all fields are optional; empty values mean "auto-discover":

```yaml
- insert:
    - id: dsh-wallpaper-engine
      name: dsh-wallpaper-engine
      config:
        configPath: "D:/Steam/steamapps/common/wallpaper_engine/config.json"  # explicit WE config (optional)
        workshopRoot: "D:/Steam/steamapps/workshop/content/431960"           # explicit workshop dir (optional)
        workshopAppId: "431960"                                              # Steam app id (optional)
        customDirs: ["D:/Wallpapers"]                                        # extra wallpaper folders (optional)
```

---

## How it works

```
DSH web shell                     DSH host process
┌──────────────────┐              ┌────────────────────────────────┐
│ client plugin    │  settings    │ index.js                       │
│  └ launcher btn  │◄──watch──────│  ├ settings (persist selection)│
│  └ panel iframe  │              │  └ webServer                  │
│       │ fetch    │  HTTP        │     ├ /api/wallpapers          │
│  └ apply skin    │              │     ├ /api/preview             │
│    (overrideTokens)             │     ├ /api/settings            │
└──────────────────┘              │     ├ /api/media               │
                                  │     └ /ui  (static panel)      │
                                  └────────────────────────────────┘
```

- **Host** ([`lib/index.js`](lib/index.js)): discovers the WE install from `config.json`'s `?installdirectory` (falling back to common Steam library paths), scans repositories, extracts textures from `scene.pkg`, serves the JSON API + the static picker panel, and persists your selection to the `dsh-wallpaper-engine` settings namespace.
- **Client** ([`lib/client.js`](lib/client.js)): watches that namespace and calls `ctx.theme.overrideTokens(...)` with a `{light, dark}` token table derived from the wallpaper accent ([`lib/color-map.js`](lib/color-map.js)), while layering the wallpaper's real image/video behind the interface.

---

## Development

```bash
npm install
npm test          # node:test, zero framework deps
npm pack --dry-run
```

`test/` uses throwaway temp directories, so it runs in CI without a Steam install.

---

## Publish

- Tag a release: `git tag v0.1.0 && git push --tags`
- `.github/workflows/publish.yml` runs the tests, then `npm publish --provenance --access public`.
- Requires a `NPM_TOKEN` secret on the repository.

---

## Roadmap

| Phase | Theme | Details |
| --- | --- | --- |
| **v0.1** (now) | Manual skinning | Wallpaper picker, scene.pkg real image, video wallpapers, text color customization, age-rating filter |
| **v0.2** | Follow the active wallpaper | Poll `wallpaperconfig`, skin auto-follows the wallpaper currently on the desktop |
| **v0.3** | Chinese UI | Localize the picker panel strings |
| **v0.4** | Richer palettes | Read `scene.json` / video frames for multi-accent palettes |

---

<p align="center">
  <sub>Wallpaper Engine x DeepSeek Harness · MIT open source</sub>
</p>
