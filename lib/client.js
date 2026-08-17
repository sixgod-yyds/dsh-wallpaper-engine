window.__ModuleLoader__.load({
	id: "dsh-wallpaper-engine",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		// Boot diagnostics: report to the host when this factory materializes
		// and when apply runs. Removed once the integration is verified.
		const heartbeat = (stage) => {
			try {
				fetch(`/dsh-wallpaper-engine/api/heartbeat?stage=${encodeURIComponent(stage)}`).catch(() => {});
			} catch {
				/* no-op */
			}
		};
		heartbeat("factory-materialized");

		// ---- Shared color math ----
		// Mirrored from lib/color-map.js: the client bundle runs in the web shell
		// loader, which cannot resolve sibling files, so the pure functions are
		// inlined here and must be kept in sync when color-map.js changes.
		function mix(a, b, t) {
			return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
		}
		function lighten(color, t) {
			return mix(color, [1, 1, 1], t);
		}
		function darken(color, t) {
			return mix(color, [0, 0, 0], t);
		}
		function luminance(color) {
			return 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
		}
		function toHex(color) {
			const channel = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
			return `#${channel(color[0])}${channel(color[1])}${channel(color[2])}`;
		}
		function isViableAccent(color) {
			const max = Math.max(color[0], color[1], color[2]);
			const min = Math.min(color[0], color[1], color[2]);
			const lum = luminance(color);
			return lum > 0.08 && lum < 0.93 && max - min > 0.12;
		}
		function buildThemeTokens(primary, tint, backdrop) {
			const k = Math.min(100, Math.max(0, tint)) / 100;
			const brand = primary;
			const DARK_BG = [0.055, 0.063, 0.082];
			const DARK_L1 = [0.078, 0.086, 0.11];
			const DARK_L2 = [0.102, 0.11, 0.137];
			const DARK_L3 = [0.125, 0.133, 0.161];
			const DARK_LABEL = [0.949, 0.952, 0.96];
			const LIGHT_BG = [0.969, 0.969, 0.973];
			const LIGHT_L1 = [0.988, 0.988, 0.992];
			const LIGHT_L2 = [0.945, 0.945, 0.953];
			const LIGHT_LABEL = [0.06, 0.063, 0.071];

			// Dark: the accent visibly tints every surface, strongest on interactive
			// elements and edges so the wallpaper's colour is unmistakable.
			const darkBg = mix(DARK_BG, darken(brand, 0.05), k * 0.6);
			const darkL1 = mix(DARK_L1, brand, k * 0.55);
			const darkL2 = mix(DARK_L2, lighten(brand, 0.08), k * 0.55);
			const darkL3 = mix(DARK_L3, lighten(brand, 0.18), k * 0.5);
			const darkHover = mix(darkL2, brand, 0.35);
			const darkBorder1 = mix(darkBg, brand, 0.35);
			const darkBorder2 = mix(darkBg, brand, 0.55);
			const darkScroll = mix(darkBg, brand, 0.4);
			const darkScrollHover = mix(darkBg, brand, 0.6);

			const lightBg = mix(LIGHT_BG, lighten(brand, 0.4), k * 0.3);
			const lightL1 = mix(LIGHT_L1, lighten(brand, 0.5), k * 0.3);
			const lightL2 = mix(LIGHT_L2, lighten(brand, 0.45), k * 0.35);
			const lightHover = mix(lightL2, brand, 0.25);
			const lightBorder1 = mix(lightBg, brand, 0.35);
			const lightBorder2 = mix(lightBg, brand, 0.55);
			const lightScroll = mix(lightBg, brand, 0.32);
			const lightScrollHover = mix(lightBg, brand, 0.5);

			// Surface transparency for the wallpaper backdrop is forced by the
			// `body.dswe-backdrop` stylesheet (applyBackdrop), not these tokens —
			// overrideTokens drops the `--dsw-specific-*` names entirely.
			const pair = (light, dark) => ({ light, dark });
			return {
				"--dsw-alias-bg-base": pair(toHex(lightBg), toHex(darkBg)),
				"--dsw-alias-bg-layer-1": pair(toHex(lightL1), toHex(darkL1)),
				"--dsw-alias-bg-layer-2": pair(toHex(lightL2), toHex(darkL2)),
				"--dsw-alias-bg-layer-3": pair(toHex(lightL1), toHex(darkL3)),
				"--dsw-alias-bg-module-platform": pair(toHex(lightL2), toHex(mix(darkL2, brand, 0.25))),
				"--dsw-alias-brand-primary": pair(toHex(lighten(brand, 0.1)), toHex(brand)),
				"--dsw-alias-button-primary-fill": pair(toHex(brand), toHex(brand)),
				"--dsw-alias-button-primary-hover": pair(toHex(lighten(brand, 0.08)), toHex(lighten(brand, 0.15))),
				"--dsw-alias-button-primary-dimmed": pair(toHex(lighten(brand, 0.4)), toHex(darken(brand, 0.25))),
				"--dsw-alias-interactive-bg-hover": pair(toHex(lightHover), toHex(darkHover)),
				"--dsw-alias-border-l1": pair(toHex(lightBorder1), toHex(darkBorder1)),
				"--dsw-alias-border-l2": pair(toHex(lightBorder2), toHex(darkBorder2)),
				"--dsw-alias-label-primary": pair(toHex(LIGHT_LABEL), toHex(DARK_LABEL)),
				"--dsw-alias-label-secondary": pair(toHex(mix(LIGHT_BG, LIGHT_LABEL, 0.68)), toHex(mix(DARK_BG, DARK_LABEL, 0.72))),
				"--dsw-alias-scrollbar-bg-l1": pair(toHex(lightScroll), toHex(darkScroll)),
				"--dsw-alias-scrollbar-hover-l1": pair(toHex(lightScrollHover), toHex(darkScrollHover))
			};
		}

		// ---- Constants ----
		const SETTINGS_NS = "dsh-wallpaper-engine";
		const API_BASE = "/dsh-wallpaper-engine/api";
		const SKIN_SOURCE = "dsh-wallpaper-engine";
		const LAUNCHER_ID = "dswe-launcher";
		const PANEL_ID = "dswe-panel";

		// ---- Preview → dominant accent color ----
		function loadImage(url) {
			return new Promise((resolve, reject) => {
				const img = new Image();
				img.crossOrigin = "anonymous";
				img.onload = () => resolve(img);
				img.onerror = () => reject(new Error("image load failed"));
				img.src = url;
			});
		}

		/** Sample a scaled-down preview and return its dominant viable color. */
		function dominantColor(img) {
			const SIZE = 48;
			const canvas = document.createElement("canvas");
			canvas.width = SIZE;
			canvas.height = SIZE;
			const g = canvas.getContext("2d", { willReadFrequently: true });
			if (!g) return null;
			g.drawImage(img, 0, 0, SIZE, SIZE);
			let data;
			try {
				data = g.getImageData(0, 0, SIZE, SIZE).data;
			} catch {
				return null;
			}
			const buckets = new Map();
			for (let i = 0; i < data.length; i += 4) {
				const r = data[i];
				const gr = data[i + 1];
				const b = data[i + 2];
				const a = data[i + 3];
				if (a < 200) continue;
				const key = ((r >> 5) << 6) | ((gr >> 5) << 3) | (b >> 5);
				let bucket = buckets.get(key);
				if (!bucket) {
					bucket = { count: 0, rSum: 0, gSum: 0, bSum: 0 };
					buckets.set(key, bucket);
				}
				bucket.count += 1;
				bucket.rSum += r;
				bucket.gSum += gr;
				bucket.bSum += b;
			}
			let best = null;
			for (const bucket of buckets.values()) {
				const color = [bucket.rSum / bucket.count / 255, bucket.gSum / bucket.count / 255, bucket.bSum / bucket.count / 255];
				if (!isViableAccent(color)) continue;
				if (best === null || bucket.count > best.count) best = { count: bucket.count, color };
			}
			return best ? best.color : null;
		}

		function hexToRgb01(hex) {
			const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
			if (!m) return null;
			const n = parseInt(m[1], 16);
			return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
		}

		// ---- Wallpaper image backdrop ----
		const BACKDROP_STYLE_ID = "dswe-backdrop-style";

		/**
		 * Build the scoped "Text color" block: recasts the left rail, workspace,
		 * session rows, the search magnifier, and their icons in a manually
		 * picked color, blended onto the native label color by `depth` (0 =
		 * original, 100 = picked color at full strength). Targets DSH's hashed
		 * component classes directly so the tint stays inside the rail tree and
		 * doesn't recolor the whole app.
		 */
		function uiTextColorCss(textColor, depth, dark) {
			const user = hexToRgb01(textColor);
			if (!user || depth <= 0) return "";
			const k = Math.min(100, Math.max(0, depth)) / 100;
			const label = dark ? [0.949, 0.952, 0.96] : [0.06, 0.063, 0.071];
			const textMain = toHex(mix(label, user, k));
			const textMeta = toHex(mix(label, user, k * 0.8));
			const iconColor = toHex(mix(label, user, k));
			return `body.dswe-backdrop.dswe-colorize .hHd-Xa_root{color:${textMain}!important}body.dswe-backdrop.dswe-colorize .hHd-Xa_iconButton,body.dswe-backdrop.dswe-colorize .qDHVXG_iconButton,body.dswe-backdrop.dswe-colorize .qDHVXG_searchButton,body.dswe-backdrop.dswe-colorize .YDXeBa_slot,body.dswe-backdrop.dswe-colorize .YDXeBa_chevron{color:${iconColor}!important}body.dswe-backdrop.dswe-colorize .YDXeBa_sessionRow,body.dswe-backdrop.dswe-colorize .YDXeBa_projectRow{color:${textMain}!important}body.dswe-backdrop.dswe-colorize .YDXeBa_time,body.dswe-backdrop.dswe-colorize .qDHVXG_sectionHeader,body.dswe-backdrop.dswe-colorize .qDHVXG_empty,body.dswe-backdrop.dswe-colorize .qDHVXG_searchInput{color:${textMeta}!important}body.dswe-backdrop.dswe-colorize .YDXeBa_folderActive{color:${iconColor}!important}`;
		}

		/**
		 * Layer the wallpaper behind the whole shell, three deep so fast switches
		 * never blank and every wallpaper shows its real picture:
		 *   • `body::before` (z-index -3) — the small preview, always immediate;
		 *   • `body::after` (z-index -2) — the high-res image, swapped to a
		 *     screen-sized canvas-scaled blob once the (possibly multi-MB) source
		 *     has downloaded and decoded (huge pkg images otherwise stall the
		 *     DSH webview or never paint);
		 *   • `<video>` (z-index -1) — real media file for video wallpapers.
		 * All `cover`, so the wallpaper fills the window edge-to-edge.
		 * Every major surface's background is forced translucent here — including
		 * the `--dsw-specific-*` variables that `ThemeRuntime.overrideTokens`
		 * silently ignores (the sidebar stayed opaque for that reason).
		 * @param previewUrl - absolute preview image URL.
		 * @param imageUrl - recovered high-res image URL (falls back to preview).
		 * @param mediaUrl - real media file URL for video wallpapers, or null.
		 * @param dark - whether the current color scheme is dark.
		 * @param tint - wallpaper backdrop brightness in 0..100 (0 very dark,
		 *   100 = original image brightness). Drives the `brightness()` filter on
		 *   every backdrop layer so dragging the slider has an immediate effect.
		 * @param textColor - manual text color hex, or "" to keep native labels.
		 * @param textDepth - how strongly the picked color replaces the label.
		 * @returns disposer removing the layer.
		 */
		function applyBackdrop(previewUrl, imageUrl, mediaUrl, dark, tint, textColor, textDepth) {
			let style = document.getElementById(BACKDROP_STYLE_ID);
			if (!style) {
				style = document.createElement("style");
				style.id = BACKDROP_STYLE_ID;
				style.dataset.plugin = "dsh-wallpaper-engine";
				document.head.appendChild(style);
			}
			document.body.classList.add("dswe-backdrop");
			if (textColor && textDepth > 0) document.body.classList.add("dswe-colorize");
			const scrim = dark ? "14,17,21" : "245,245,248";
			// Near-transparent masks: light themes wash the image out under a
			// white scrim, so keep it minimal for a wallpaper-first look.
			const mask = dark ? "rgba(9,11,16,0.12)" : "rgba(247,247,250,0.06)";
			// Tint maps 0..100 → 0.3..1.0 brightness on every backdrop layer; the
			// image/canvas layer reads it via a CSS variable so it applies to the
			// swapped-in blob too.
			const t = Math.min(100, Math.max(0, tint ?? 80));
			const brightness = (0.3 + 0.7 * (t / 100)).toFixed(2);
			document.body.style.setProperty("--dswe-brightness", String(brightness));
			// The hi-res layer reads its source from a CSS variable so we can
			// swap in a canvas-scaled blob without rebuilding the stylesheet.
			document.body.style.setProperty("--dswe-bg-url", `url("${imageUrl}")`);
			const textCss = uiTextColorCss(textColor, textDepth, dark);
			style.textContent = `body.dswe-backdrop{--dsw-alias-bg-base:rgba(${scrim},0.14)!important;--dsw-alias-bg-layer-1:rgba(${scrim},0.34)!important;--dsw-alias-bg-layer-2:rgba(${scrim},0.46)!important;--dsw-alias-bg-layer-3:rgba(${scrim},0.6)!important;--dsw-alias-bg-module-platform:rgba(${scrim},0.4)!important;--dsw-specific-sidebar-fill:rgba(${scrim},0.2)!important;--dsw-specific-menu:rgba(${scrim},0.6)!important}body.dswe-backdrop[data-ds-dark-theme]{--dsw-alias-bg-base:rgba(14,17,21,0.14)!important;--dsw-alias-bg-layer-1:rgba(14,17,21,0.34)!important;--dsw-alias-bg-layer-2:rgba(14,17,21,0.46)!important;--dsw-alias-bg-layer-3:rgba(14,17,21,0.6)!important;--dsw-alias-bg-module-platform:rgba(14,17,21,0.4)!important;--dsw-specific-sidebar-fill:rgba(14,17,21,0.2)!important;--dsw-specific-menu:rgba(14,17,21,0.6)!important}${textCss}body.dswe-backdrop::before{content:"";position:fixed;inset:0;z-index:-3;pointer-events:none;filter:brightness(var(--dswe-brightness,0.86));background-image:linear-gradient(${mask},${mask}),url("${previewUrl}");background-repeat:no-repeat;background-position:center;background-size:cover}body.dswe-backdrop::after{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;filter:brightness(var(--dswe-brightness,0.86));background-image:linear-gradient(${mask},${mask}),var(--dswe-bg-url);background-repeat:no-repeat;background-position:center;background-size:cover}body.dswe-backdrop .dswe-backdrop-video{position:fixed;inset:0;z-index:-1;pointer-events:none;filter:brightness(var(--dswe-brightness,0.86));width:100%;height:100%;object-fit:cover}`;
			// Downscale oversized pkg images to a screen-friendly blob in the
			// background; the small preview keeps the surface covered meanwhile.
			let scaled = false;
			if (imageUrl && imageUrl !== previewUrl) {
				loadScaledBackdrop(imageUrl).then((blobUrl) => {
					if (!blobUrl) {
						heartbeat("backdrop-scale-failed");
						return;
					}
					// The user may have switched wallpapers while this decoded;
					// if the backdrop is gone, release the blob immediately.
					if (!document.body.classList.contains("dswe-backdrop")) {
						URL.revokeObjectURL(blobUrl);
						return;
					}
					document.body.style.setProperty("--dswe-bg-url", `url("${blobUrl}")`);
					scaled = true;
					heartbeat("backdrop-scaled");
				});
			}
			// Video wallpapers play their real media file, exactly like Wallpaper
			// Engine — full resolution and animated — while the preview stays
			// underneath as a poster until the first frame decodes.
			let video = null;
			if (mediaUrl) {
				video = document.createElement("video");
				video.className = "dswe-backdrop-video";
				video.muted = true;
				video.loop = true;
				video.playsInline = true;
				video.autoplay = true;
				video.preload = "metadata";
				video.poster = previewUrl ?? "";
				document.body.appendChild(video);
				const src = document.createElement("source");
				src.src = mediaUrl;
				video.appendChild(src);
				setTimeout(() => {
					try {
						heartbeat(`media-probe ready=${video.readyState} w=${video.videoWidth}x${video.videoHeight} paused=${video.paused} err=${video.error ? video.error.code : "none"} src=${(video.currentSrc || mediaUrl).slice(0, 46)}`);
					} catch (error) {
						heartbeat(`media-probe-error:${error?.message}`);
					}
				}, 4000);
			}
			return () => {
				document.body.classList.remove("dswe-backdrop");
				document.body.classList.remove("dswe-colorize");
				style.remove();
				if (scaled) {
					const cur = document.body.style.getPropertyValue("--dswe-bg-url");
					const m = /url\("(blob:[^"]+)"\)/.exec(cur);
					if (m) URL.revokeObjectURL(m[1]);
				}
				document.body.style.removeProperty("--dswe-bg-url");
				video?.remove();
			};
		}

		/**
		 * Download an image and return a downscaled blob URL capped at
		 * MAX_BACKDROP_DIM on its longest edge, so multi-megabyte pkg images
		 * paint quickly and reliably inside the DSH webview.
		 * @returns a blob URL, or null on load/decode failure.
		 */
		function loadScaledBackdrop(url) {
			const MAX_BACKDROP_DIM = 2560;
			return new Promise((resolve) => {
				const img = new Image();
				img.crossOrigin = "anonymous";
				img.onload = () => {
					try {
						const scale = Math.min(1, MAX_BACKDROP_DIM / Math.max(img.naturalWidth, img.naturalHeight));
						const canvas = document.createElement("canvas");
						canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
						canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
						const g = canvas.getContext("2d");
						if (!g) {
							resolve(null);
							return;
						}
						g.drawImage(img, 0, 0, canvas.width, canvas.height);
						canvas.toBlob((blob) => {
							resolve(blob ? URL.createObjectURL(blob) : null);
						}, "image/jpeg", 0.82);
					} catch {
						resolve(null);
					}
				};
				img.onerror = () => resolve(null);
				img.src = url;
			});
		}

		// Meta is identical across re-applies of the same wallpaper; cache it so
		// rapid switching doesn't refetch for every change event.
		const metaCache = new Map();

		/** Resolve the wallpaper accent color, then apply it as a skin. */
		async function applyWallpaperSkin(ctx, wallpaperPath, tint, backdrop, textColor, textDepth, signal) {
			heartbeat("skin:start");
			let meta = null;
			if (metaCache.has(wallpaperPath)) {
				meta = metaCache.get(wallpaperPath);
				heartbeat("skin:meta-cache");
			} else {
				try {
					const res = await fetch(`${API_BASE}/meta?path=${encodeURIComponent(wallpaperPath)}`, { signal });
					if (res.ok) {
						meta = await res.json();
						metaCache.set(wallpaperPath, meta);
						heartbeat("skin:meta-ok");
					} else {
						heartbeat(`skin:meta-fail:${res.status}`);
					}
				} catch (error) {
					if (error?.name === "AbortError") throw error;
					heartbeat(`skin:meta-error:${error?.message}`);
				}
			}

			let primary = null;
			const schemecolor = meta?.schemecolor ? hexToRgb01(meta.schemecolor) : null;
			if (schemecolor && isViableAccent(schemecolor)) {
				primary = schemecolor;
			} else if (meta?.previewUrl) {
				try {
					const img = await loadImage(meta.previewUrl);
					primary = dominantColor(img);
				} catch (error) {
					heartbeat(`skin:preview-fail:${error?.message}`);
				}
			}

			const disposers = [];
			if (primary !== null) {
				heartbeat(`skin:accent=${toHex(primary)}`);
				// Surface accent is kept at a fixed strength — `tint` now drives
				// the wallpaper backdrop brightness (see applyBackdrop), not the
				// skin token mix, so the slider's effect is unmistakable.
				const tokens = buildThemeTokens(primary, { tint: 80 });
				disposers.push(ctx.theme.overrideTokens(SKIN_SOURCE, tokens));
				heartbeat("skin:override-done");
			}

			if (backdrop && meta?.previewUrl) {
				const mode = ctx.theme.getTheme?.()?.active?.colorScheme ?? "dark";
				disposers.push(applyBackdrop(meta.previewUrl, meta.pkgImageUrl ?? meta.previewUrl, meta.mediaUrl ?? null, mode === "dark", tint, textColor, textDepth));
				heartbeat(`backdrop-applied media=${meta.mediaUrl ? "video" : meta.pkgImageUrl ? "pkg-image" : "image"} tint=${tint} text=${textColor ? "on" : "off"}`);
			}

			if (disposers.length === 0) {
				ctx.logger?.info?.("dsh-wallpaper-engine: no viable accent for", wallpaperPath);
				return null;
			}
			return () => {
				for (const dispose of disposers) {
					try {
						dispose();
					} catch {
						/* already disposed */
					}
				}
			};
		}

		// ---- Launcher button + panel iframe ----
		const STYLE = `
#${LAUNCHER_ID}{position:fixed;right:22px;bottom:22px;z-index:2147483000;width:48px;height:48px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2,#ffffff33);background:var(--dsw-alias-bg-layer-3,#1a1f2b);color:var(--dsw-alias-label-primary,#f2f3f5);cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 20px #0006;transition:transform .12s ease}
#${LAUNCHER_ID}:hover{transform:scale(1.06)}
#${LAUNCHER_ID} svg{width:22px;height:22px}
#${PANEL_ID}{position:fixed;right:22px;bottom:84px;z-index:2147483001;width:470px;height:min(68vh,620px);border:1px solid var(--dsw-alias-border-l2,#ffffff33);border-radius:14px;background:#0e1015;box-shadow:0 12px 40px #0009;visibility:hidden;opacity:0;pointer-events:none;transition:opacity .15s ease}
#${PANEL_ID}.dswe-open{visibility:visible;opacity:1;pointer-events:auto}`;

		function ensureLauncher(ctx) {
			if (document.getElementById(LAUNCHER_ID)) return;
			const style = document.createElement("style");
			style.dataset.plugin = "dsh-wallpaper-engine";
			style.textContent = STYLE;
			document.head.appendChild(style);

			const btn = document.createElement("button");
			btn.id = LAUNCHER_ID;
			btn.title = "壁纸皮肤";
			btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.71 5.63l-2.34-2.34a1 1 0 0 0-1.41 0L4 16.47V21h4.53L20.71 8.34a1 1 0 0 0 0-1.41z"/><path d="M14 3l7 7"/></svg>';

			const panel = document.createElement("iframe");
			panel.id = PANEL_ID;
			panel.title = "壁纸皮肤";
			panel.src = "/dsh-wallpaper-engine/ui/";

			let open = false;
			const toggle = () => {
				open = !open;
				panel.classList.toggle("dswe-open", open);
				btn.style.transform = open ? "scale(1.08)" : "";
				if (open) panel.contentWindow?.postMessage({ type: "dsh-wallpaper-engine:opened" }, "*");
			};
			btn.addEventListener("click", toggle);

			document.body.appendChild(btn);
			document.body.appendChild(panel);
			ctx.effect(() => () => {
				btn.remove();
				panel.remove();
				style.remove();
			});
			heartbeat("launcher-mounted");
		}

		// ---- Plugin entry ----
		//
		// The settings namespace registered by this host plugin is NOT visible on
		// the client settings transport: DSH's web-shell describe only surfaces
		// namespaces registered by web-bundle-layer plugins, and this plugin is a
		// user-patch row (same for dsh-desktop and agent-default-model). So instead
		// of ctx.settingsScope (which stays "unavailable"), the client reads the
		// settings straight from the host HTTP API and re-applies whenever the host
		// broadcasts `settings/document-updated` (the same wire event the built-in
		// settings scope controller listens to).
		function apply(ctx) {
			heartbeat("apply-start");
			const remote = ctx.get("remote");

			const whenReady = () => {
				heartbeat("apply-ready");
				ensureLauncher(ctx);
				let disposeSkin = null;
				// Monotonic apply id: a previous apply may still be in flight
				// when a new one starts (panel message + host document-updated
				// can overlap). Only the latest id may take over disposeSkin;
				// stale ones clean up their own resources so no old backdrop
				// or video leaks behind the new wallpaper.
				let applyId = 0;
				let abortCtrl = null;

				const applyCurrent = () => {
					heartbeat("apply-current");
					const id = ++applyId;
					abortCtrl?.abort();
					abortCtrl = new AbortController();
					if (disposeSkin) {
						disposeSkin();
						disposeSkin = null;
					}
					fetch(`${API_BASE}/settings`, { signal: abortCtrl.signal })
						.then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
						.then((data) => {
							const value = data?.settings;
							heartbeat(`settings:${value?.enabled}:${value?.wallpaperPath ? "path" : "empty"}:tint=${value?.tint}`);
							if (!value || value.enabled !== true || !value.wallpaperPath) return null;
							return applyWallpaperSkin(ctx, value.wallpaperPath, value.tint ?? 80, value.backdrop ?? true, value.textColor ?? "#4a9eff", value.textDepth ?? 40, abortCtrl.signal);
						})
						.then((disposer) => {
							if (id !== applyId) {
								// Superseded mid-flight: drop our own resources.
								disposer?.();
								heartbeat("skin-superseded");
								return;
							}
							disposeSkin = disposer ?? null;
							heartbeat(disposer ? "skin-set-disposer" : "skin-idle");
						})
						.catch((error) => {
							if (error?.name === "AbortError") return;
							heartbeat(`apply-error:${error?.message}`);
						});
				};

				// Re-apply whenever the host document changes (picker panel or the
				// DSH Settings section writes through the host provider).
				const disposeRemote = remote?.$on ? remote.$on("settings/document-updated", () => applyCurrent()) : null;
				// Belt-and-braces: the panel iframe also notifies directly.
				const onMessage = (event) => {
					if (event.data?.type === "dsh-wallpaper-engine:settings-changed") applyCurrent();
				};
				window.addEventListener("message", onMessage);

				applyCurrent();
				ctx.effect(() => () => {
					if (disposeRemote) disposeRemote();
					window.removeEventListener("message", onMessage);
					if (disposeSkin) disposeSkin();
				});
			};

			if (document.body) {
				whenReady();
			} else {
				document.addEventListener("DOMContentLoaded", whenReady, { once: true });
			}
		}

		// `theme` applies the skin; `remote` carries the host settings invalidation.
		exports.inject = ["theme", "remote"];
		exports.apply = apply;
		return module.exports;
	}
});
