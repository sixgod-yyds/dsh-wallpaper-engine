# dsh-wallpaper-engine

Turn your local [Wallpaper Engine](https://store.steampowered.com/app/431960/Wallpaper_Engine/) library into a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) skin.

A [Cordis](https://github.com/cordiverse/cordis) plugin for DSH Desktop: browse every wallpaper in your WE repositories (Steam Workshop, `myprojects`, `defaultprojects`, custom folders), pick one, and its accent color becomes the DSH interface theme — backgrounds, buttons, borders, scrollbars.

> Read this in [简体中文](README.zh.md).

## Features

- **Browse your WE library** — 100% read-only. Enumerates Workshop (app 431960), local projects and any custom folders you add.
- **One-click skinning** — select a wallpaper and the DSH theme updates immediately via the built-in `ThemeRuntime` (`ctx.theme.overrideTokens`).
- **Smart color source** — uses the author's `schemecolor` when it is viable, otherwise extracts the dominant color from `preview.jpg` in your browser.
- **Tint control** — blend the accent into the background from subtle to bold.
- **Settings panel** — a floating launcher opens the wallpaper picker inside the DSH web shell; the selection also lives in a normal DSH settings namespace.
- **No build step, no native deps** — plain ESM + a vanilla-JS panel. Works wherever DSH Desktop does.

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
└──────────────────┘              │     └ /ui  (static panel)      │
                                  └────────────────────────────────┘
```

- **Host** ([`lib/index.js`](lib/index.js)): discovers the WE install from `config.json`'s `?installdirectory` (falling back to common Steam library paths), scans repositories, serves the JSON API + the static picker panel, and persists your selection to the `dsh-wallpaper-engine` settings namespace.
- **Client** ([`lib/client.js`](lib/client.js)): watches that namespace and calls `ctx.theme.overrideTokens(...)` with a `{light, dark}` token table derived from the wallpaper accent ([`lib/color-map.js`](lib/color-map.js)).

## Prerequisites

- DSH Desktop (DeepSeek Harness), with the standard `desktop` profile.
- Wallpaper Engine installed via Steam (or a WE-style folder layout with `config.json`).

## Install

The plugin runs as a profile-level Cordis plugin on the `desktop` profile.

**1. Add the package to the desktop profile**

With the `dsh` CLI:

```bash
dsh plugin --profile desktop add dsh-wallpaper-engine
```

Without the CLI (desktop app only), inside `~/.dsh/profiles/desktop/`:

```bash
pnpm add dsh-wallpaper-engine
```

**2. Enable the plugin row in the profile patch**

Edit `~/.dsh/profiles/desktop/cordis.patch.yml` and append:

```yaml
- insert:
    - id: dsh-wallpaper-engine
      name: dsh-wallpaper-engine
```

**3. Restart DSH Desktop**

A floating brush button appears bottom-right of the DSH window. Click it to open the wallpaper picker.

> Paths above assume the Harness home is the default `~/.dsh`. If `DSH_HOME` is set, use `$DSH_HOME/profiles/desktop/`.

## Usage

1. Click the floating button (bottom-right).
2. Search or scroll the wallpaper grid.
3. Click a wallpaper — the DSH interface re-skins immediately.
4. Use the **Tint** slider to control how strongly the accent colors the background.
5. Toggle **Apply skin** off (or click **Reset**) to restore the native theme.

The selected wallpaper and tint are also editable from DSH **Settings**, under the `dsh-wallpaper-engine` section.

## Configuration

The plugin row accepts a `config` map:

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

All fields are optional; empty values mean "auto-discover".

## Development

```bash
npm install
npm test          # node:test, zero framework deps
npm pack --dry-run
```

`test/` uses throwaway temp directories, so it runs in CI without a Steam install.

## Publish

- Tag a release: `git tag v0.1.0 && git push --tags`
- `.github/workflows/publish.yml` runs the tests, then `npm publish --provenance --access public`.
- Requires a `NPM_TOKEN` secret on the repository.

## Roadmap

- Follow-the-active-wallpaper mode (poll `wallpaperconfig`).
- Read a wallpaper's `scene.json` / video frame for richer palettes.
- Chinese UI strings.
- Optional WE control (play/pause/switch) behind an explicit toggle.

## License

[MIT](LICENSE)
