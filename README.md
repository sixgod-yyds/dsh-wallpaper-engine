<h1 align="center">dsh-wallpaper-engine</h1>

<p align="center">
  <strong>把 Wallpaper Engine 壁纸库变成 DeepSeek Harness 的皮肤</strong> —— 浏览本地 WE 仓库的每一张壁纸,选中一张,它的色彩与画面立即成为 DSH 界面的主题。
</p>

<!-- README-I18N:START -->

<p align="center">
  <strong>简体中文</strong> · <a href="./README.en.md">English</a>
</p>

<!-- README-I18N:END -->

<p align="center">
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="#快速开始"><img src="https://img.shields.io/badge/platform-Windows-0078D6.svg" alt="Windows" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/language-JavaScript-f7df1e.svg" alt="JavaScript" />
  <img src="https://img.shields.io/badge/plugin-Cordis-8b5cf6.svg" alt="Cordis plugin" />
</p>

<p align="center">
  <a href="#概览">概览</a> ·
  <a href="#核心功能">核心功能</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#使用">使用</a> ·
  <a href="#配置">配置</a> ·
  <a href="#工作原理">工作原理</a> ·
  <a href="#开发">开发</a> ·
  <a href="#发布">发布</a> ·
  <a href="#路线图">路线图</a>
</p>

---

## 概览

一个针对 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Desktop 的 [Cordis](https://github.com/cordiverse/cordis) 插件,把本地 [Wallpaper Engine](https://store.steampowered.com/app/431960/Wallpaper_Engine/) 壁纸库变成 DSH 皮肤:

1. **浏览** — 枚举 Steam Workshop、`myprojects`、`defaultprojects` 和任意自定义目录里的每一张壁纸。
2. **换肤** — 点击一张壁纸,它的主色与画面立即应用为 DSH 界面主题(背景、按钮、边框、侧栏全部联动)。

> [!NOTE]
> 对 Wallpaper Engine **完全只读**——不修改 WE 的任何文件、不调用它的接口,只是读取仓库与配置文件。

---

## 核心功能

| 能力 | 说明 |
| --- | --- |
| **壁纸库浏览** | 扫描 Workshop(app 431960)、本地工程与自定义目录,支持搜索 / 类型 / 年龄分级筛选 |
| **一键换肤** | 通过内置 `ThemeRuntime`(`ctx.theme.overrideTokens`)即时应用主题,无需重启 |
| **智能取色** | 优先使用作者在 `project.json` 里定义的 `schemecolor`;不可用时从预览图提取主色 |
| **真实画面还原** | 从 `scene.pkg` 提取壁纸的真实纹理,静态场景也显示完整画面而非缩略截图 |
| **视频壁纸** | 动态 / 视频壁纸播放真实媒体文件,动起来、保持清晰 |
| **浓度调节** | Tint 滑块控制背景亮度与主色渗入强度 |
| **文字颜色定制** | 左侧工作栏、工作区、会话、图标的文字颜色可自选,并可调节深度 |
| **年龄分级筛选** | 按 Everyone / Questionable / Mature 过滤壁纸库 |
| **零构建、零原生依赖** | 纯 ESM + 原生 JS 面板,DSH Desktop 能跑的地方它就能跑 |

---

## 快速开始

> [!NOTE]
> 插件作为 `desktop` profile 级别的 Cordis 插件运行。以下路径假设 Harness home 是默认的 `~/.dsh`;若设置了 `DSH_HOME`,请改用 `$DSH_HOME/profiles/desktop/`。

### 1. 把包加入 desktop profile

使用 `dsh` CLI:

```bash
dsh plugin --profile desktop add dsh-wallpaper-engine
```

没有 CLI(仅桌面版)时,在 `~/.dsh/profiles/desktop/` 目录里执行:

```bash
pnpm add dsh-wallpaper-engine
```

### 2. 在 profile 补丁中启用插件行

编辑 `~/.dsh/profiles/desktop/cordis.patch.yml`,追加:

```yaml
- insert:
    - id: dsh-wallpaper-engine
      name: dsh-wallpaper-engine
```

### 3. 重启 DSH Desktop

DSH 窗口右下角会出现一个浮动画笔按钮,点击即可打开壁纸选择器。

---

## 使用

1. 点击右下角的浮动画笔按钮。
2. 搜索或滚动浏览壁纸网格,可用类型 / 年龄分级筛选。
3. 点击一张壁纸 — DSH 界面立即换肤。
4. 用 **Tint** 滑块控制主色染入背景的强度。
5. 关闭 **Apply skin**(或点击 **Reset**)恢复原生主题。

选中的壁纸与各项参数也可以在 DSH **设置** 里的 `dsh-wallpaper-engine` 一节中修改。

### 界面预览

> 图片经 jsDelivr CDN 加载,国内网络也能正常显示。若图挂了,可访问仓库 [`assets/`](assets/) 目录查看原图。

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/sixgod-yyds/dsh-wallpaper-engine@main/assets/panel.png" alt="壁纸选择面板" width="720" />
</p>
<p align="center"><sub>壁纸选择面板</sub></p>

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/sixgod-yyds/dsh-wallpaper-engine@main/assets/skin.png" alt="应用壁纸皮肤后的 DSH 界面" width="720" />
</p>
<p align="center"><sub>应用壁纸皮肤后的 DSH 界面</sub></p>

---

## 配置

插件行支持 `config` 映射,全部字段均可省略;留空表示自动发现:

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

---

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
└──────────────────┘              │     ├ /api/media               │
                                  │     └ /ui  (静态面板)           │
                                  └────────────────────────────────┘
```

- **Host 侧**([`lib/index.js`](lib/index.js)):从 WE 的 `config.json` 的 `?installdirectory` 发现安装根(回退到常见 Steam 库路径),扫描仓库,从 `scene.pkg` 提取纹理、提供 JSON API 与静态面板,并把选择持久化到 `dsh-wallpaper-engine` 设置命名空间。
- **Client 侧**([`lib/client.js`](lib/client.js)):监听设置命名空间,调用 `ctx.theme.overrideTokens(...)` 应用由壁纸主色推导出的 `{light, dark}` token 表(见 [`lib/color-map.js`](lib/color-map.js)),同时把壁纸真实画面 / 视频铺到界面底层。

---

## 开发

```bash
npm install
npm test          # node:test,无框架依赖
npm pack --dry-run
```

`test/` 使用临时目录,因此没有 Steam 安装也能在 CI 里运行。

---

## 发布

- 打标签:`git tag v0.1.0 && git push --tags`
- `.github/workflows/publish.yml` 先跑测试,再 `npm publish --provenance --access public`。
- 仓库需要配置 `NPM_TOKEN` secret。

---

## 路线图

| 阶段 | 主题 | 说明 |
| --- | --- | --- |
| **v0.1**(现在) | 手动换肤 | 壁纸选择、scene.pkg 真实画面、视频壁纸、文字颜色定制、年龄分级 |
| **v0.2** | 跟随当前壁纸 | 轮询 `wallpaperconfig`,DSH 皮肤自动跟随桌面正在使用的壁纸 |
| **v0.3** | 中文界面 | 壁纸面板文案中文化 |
| **v0.4** | 更丰富的调色板 | 读取 `scene.json` / 视频帧,生成多主色调色板 |

---

<p align="center">
  <sub>Wallpaper Engine x DeepSeek Harness · MIT 开源</sub>
</p>
