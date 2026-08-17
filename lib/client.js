window.__ModuleLoader__.load({
	id: "dsh-wallpaper-engine",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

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
		function buildThemeTokens(primary, tint) {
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

			const darkBg = mix(DARK_BG, brand, k * 0.3);
			const darkL1 = mix(DARK_L1, lighten(brand, 0.12), k * 0.26);
			const darkL2 = mix(DARK_L2, lighten(brand, 0.2), k * 0.24);
			const darkL3 = mix(DARK_L3, lighten(brand, 0.3), k * 0.22);
			const darkHover = mix(darkL2, brand, 0.2);
			const darkBorder1 = mix(darkBg, brand, 0.16);
			const darkBorder2 = mix(darkBg, brand, 0.3);
			const darkScroll = mix(darkBg, brand, 0.3);
			const darkScrollHover = mix(darkBg, brand, 0.5);

			const lightBg = mix(LIGHT_BG, lighten(brand, 0.55), k * 0.14);
			const lightL1 = mix(LIGHT_L1, lighten(brand, 0.65), k * 0.12);
			const lightL2 = mix(LIGHT_L2, lighten(brand, 0.6), k * 0.16);
			const lightHover = mix(lightL2, brand, 0.12);
			const lightBorder1 = mix(lightBg, brand, 0.18);
			const lightBorder2 = mix(lightBg, brand, 0.34);
			const lightScroll = mix(lightBg, brand, 0.16);
			const lightScrollHover = mix(lightBg, brand, 0.3);

			const pair = (light, dark) => ({ light, dark });
			return {
				"--dsw-alias-bg-base": pair(toHex(lightBg), toHex(darkBg)),
				"--dsw-alias-bg-layer-1": pair(toHex(lightL1), toHex(darkL1)),
				"--dsw-alias-bg-layer-2": pair(toHex(lightL2), toHex(darkL2)),
				"--dsw-alias-bg-layer-3": pair(toHex(lightL1), toHex(darkL3)),
				"--dsw-alias-bg-module-platform": pair(toHex(lightL1), toHex(mix(darkL1, brand, 0.12))),
				"--dsw-alias-brand-primary": pair(toHex(lighten(brand, 0.1)), toHex(brand)),
				"--dsw-alias-button-primary-fill": pair(toHex(brand), toHex(brand)),
				"--dsw-alias-button-primary-hover": pair(toHex(lighten(brand, 0.08)), toHex(lighten(brand, 0.12))),
				"--dsw-alias-button-primary-dimmed": pair(toHex(lighten(brand, 0.4)), toHex(darken(brand, 0.35))),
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

		/** Resolve the wallpaper accent color, then apply it as a skin. */
		async function applyWallpaperSkin(ctx, wallpaperPath, tint) {
			let meta = null;
			try {
				const res = await fetch(`${API_BASE}/meta?path=${encodeURIComponent(wallpaperPath)}`);
				if (res.ok) meta = await res.json();
			} catch {
				/* fall through to preview extraction */
			}

			let primary = null;
			const schemecolor = meta?.schemecolor ? hexToRgb01(meta.schemecolor) : null;
			if (schemecolor && isViableAccent(schemecolor)) {
				primary = schemecolor;
			} else if (meta?.previewUrl) {
				try {
					const img = await loadImage(meta.previewUrl);
					primary = dominantColor(img);
				} catch {
					/* no preview → no skin */
				}
			}

			if (primary === null) {
				ctx.logger?.info?.("dsh-wallpaper-engine: no viable accent for", wallpaperPath);
				return null;
			}

			const tokens = buildThemeTokens(primary, tint);
			const disposer = ctx.theme.overrideTokens(SKIN_SOURCE, tokens);
			ctx.logger?.info?.("dsh-wallpaper-engine: applied skin", toHex(primary));
			return () => {
				try {
					disposer();
				} catch {
					/* already disposed */
				}
			};
		}

		// ---- Launcher button + panel iframe ----
		const STYLE = `
#${LAUNCHER_ID}{position:fixed;right:22px;bottom:22px;z-index:2147483000;width:48px;height:48px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2,#ffffff33);background:var(--dsw-alias-bg-layer-3,#1a1f2b);color:var(--dsw-alias-label-primary,#f2f3f5);cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 20px #0006;transition:transform .12s ease}
#${LAUNCHER_ID}:hover{transform:scale(1.06)}
#${LAUNCHER_ID} svg{width:22px;height:22px}
#${PANEL_ID}{position:fixed;right:22px;bottom:84px;z-index:2147483001;width:470px;height:min(68vh,620px);border:1px solid var(--dsw-alias-border-l2,#ffffff33);border-radius:14px;background:#0e1015;box-shadow:0 12px 40px #0009;display:none}`;

		function ensureLauncher(ctx) {
			if (document.getElementById(LAUNCHER_ID)) return;
			const style = document.createElement("style");
			style.dataset.plugin = "dsh-wallpaper-engine";
			style.textContent = STYLE;
			document.head.appendChild(style);

			const btn = document.createElement("button");
			btn.id = LAUNCHER_ID;
			btn.title = "Wallpaper skins";
			btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.71 5.63l-2.34-2.34a1 1 0 0 0-1.41 0L4 16.47V21h4.53L20.71 8.34a1 1 0 0 0 0-1.41z"/><path d="M14 3l7 7"/></svg>';

			const panel = document.createElement("iframe");
			panel.id = PANEL_ID;
			panel.title = "Wallpaper skins";
			panel.src = "/dsh-wallpaper-engine/ui/";

			let open = false;
			const toggle = () => {
				open = !open;
				panel.style.display = open ? "block" : "none";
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
		}

		// ---- Plugin entry ----
		function apply(ctx) {
			const whenReady = () => {
				ensureLauncher(ctx);
				let disposeSkin = null;
				const scope = ctx.settingsScope.bind({ namespace: SETTINGS_NS });

				const applyCurrent = () => {
					const snapshot = scope.getSnapshot();
					const value = snapshot?.status === "ready" ? snapshot.value : null;
					if (disposeSkin) {
						disposeSkin();
						disposeSkin = null;
					}
					if (!value || value.enabled !== true || !value.wallpaperPath) return;
					void applyWallpaperSkin(ctx, value.wallpaperPath, value.tint ?? 60).then((disposer) => {
						disposeSkin = disposer;
					});
				};

				const unsubscribe = scope.subscribe(applyCurrent);
				applyCurrent();

				ctx.effect(() => () => {
					unsubscribe();
					if (disposeSkin) disposeSkin();
				});
			};

			if (document.body) {
				whenReady();
			} else {
				document.addEventListener("DOMContentLoaded", whenReady, { once: true });
			}
		}

		exports.inject = ["theme", "settingsScope"];
		exports.apply = apply;
		return module.exports;
	}
});
