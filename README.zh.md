# dsh-wallpaper-engine

把你的本地 [Wallpaper Engine](https://store.steampowered.com/app/431960/Wallpaper_Engine/) 壁纸库变成 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的皮肤。

一个针对 DSH Desktop 的 [Cordis](https://github.com/cordiverse/cordis) 插件:浏览 WE 仓库里的每一张壁纸(Steam Workshop、`myprojects`、`defaultprojects`、自定义目录),选中一张,它的主色就成为 DSH 界面主题——背景、按钮、边框、滚动条全部联动。

> English version: [README.md](README.md)。

## 特性

- **浏览你的 WE 壁纸库** — 完全只读。枚举 Workshop(app 431960)、本地工程和任意自定义目录。
- **一键换肤** — 选中壁纸后,DSH 主题立即更新(通过内置 `ThemeRuntime` 的 `ctx.theme.overrideTokens`)。
- **智能取色** — 作者在 `project.json` 里定义了 `schemecolor` 且可用时优先使用;否则在浏览器里从 `preview.jpg` 提取主色。
- **浓度调节** — Tint 滑块控制主色渗入背景的程度,从低调到鲜明。
- **设置面板** — 浮动按钮在 DSH web 壳内打开壁纸选择器;选择同时保存在 DSH 设置命名空间里。
- **零构建、零原生依赖** — 纯 ESM + 原生 JS 面板。DSH Desktop 能跑的地方它就能跑。

## 工作原理

```
DSH web 壳                        DSH host 进程
┌──────────────────┐              ┌────────────────────────────────┐
│ client 插件       │  设置       │ index.js                       │
│  └ 浮动按钮       │◄──watch──────│  ├ settings(持久化选择)         │
│  └ 面板 iframe    │              │  └ webServer                  │
│       │ fetch    │  HTTP        │     ├ /api/wallpapers          │
│  └ 应用皮肤       │              │     ├ /api/preview             │
│    (overrideTokens)             │     ├ /api/settings            │
└──────────────────┘              │     └ /ui  (静态面板)           │
                                  └────────────────────────────────┘
```

- **Host 侧**([`lib/index.js`](lib/index.js)):从 WE 的 `config.json` 的 `?installdirectory` 发现安装根(回退到常见 Steam 库路径),扫描仓库,提供 JSON API + 静态选择面板,并把选择持久化到 `dsh-wallpaper-engine` 设置命名空间。
- **Client 侧**([`lib/client.js`](lib/client.js)):监听该命名空间,调用 `ctx.theme.overrideTokens(...)` 应用由壁纸主色推导出的 `{light, dark}` token 表(见 [`lib/color-map.js`](lib/color-map.js))。

## 前置条件

- DSH Desktop(DeepSeek Harness),使用标准 `desktop` profile。
- 通过 Steam 安装的 Wallpaper Engine(或包含 `config.json` 的 WE 目录结构)。

## 安装

插件作为 `desktop` profile 级别的 Cordis 插件运行。

**1. 把包加入 desktop profile**

使用 `dsh` CLI:

```bash
dsh plugin --profile desktop add dsh-wallpaper-engine
```

没有 CLI(仅桌面版)时,在 `~/.dsh/profiles/desktop/` 目录里执行:

```bash
pnpm add dsh-wallpaper-engine
```

**2. 在 profile 补丁中启用插件行**

编辑 `~/.dsh/profiles/desktop/cordis.patch.yml`,追加:

```yaml
- insert:
    - id: dsh-wallpaper-engine
      name: dsh-wallpaper-engine
```

**3. 重启 DSH Desktop**

DSH 窗口右下角会出现一个浮动画笔按钮,点击即可打开壁纸选择器。

> 以上路径假设 Harness home 是默认的 `~/.dsh`。如果设置了 `DSH_HOME`,请改用 `$DSH_HOME/profiles/desktop/`。

## 使用

1. 点击浮动按钮(右下角)。
2. 搜索或滚动浏览壁纸网格。
3. 点击一张壁纸 — DSH 界面立即换肤。
4. 用 **Tint** 滑块控制主色染入背景的强度。
5. 关闭 **Apply skin**(或点击 **Reset**)恢复原生主题。

选中的壁纸和浓度也可以在 DSH **设置**里的 `dsh-wallpaper-engine` 一节中修改。

## 配置

插件行支持 `config` 映射:

```yaml
- insert:
    - id: dsh-wallpaper-engine
      name: dsh-wallpaper-engine
      config:
        configPath: "D:/Steam/steamapps/common/wallpaper_engine/config.json"  # 显式指定 WE config(可选)
        workshopRoot: "D:/Steam/steamapps/workshop/content/431960"           # 显式指定 workshop 目录(可选)
        workshopAppId: "431960"                                              # Steam app id(可选)
        customDirs: ["D:/Wallpapers"]                                        # 额外壁纸目录(可选)
```

所有字段均可省略;留空表示自动发现。

## 开发

```bash
npm install
npm test          # node:test,无框架依赖
npm pack --dry-run
```

`test/` 使用临时目录,因此没有 Steam 安装也能在 CI 里运行。

## 发布

- 打标签:`git tag v0.1.0 && git push --tags`
- `.github/workflows/publish.yml` 先跑测试,再 `npm publish --provenance --access public`。
- 仓库需要配置 `NPM_TOKEN` secret。

## Roadmap

- 跟随当前激活壁纸模式(轮询 `wallpaperconfig`)。
- 读取壁纸 `scene.json` / 视频帧,生成更丰富的调色板。
- 中文 UI 文案。
- 可选的 WE 控制(播放/暂停/切换),置于显式开关之后。

## License

[MIT](LICENSE)
