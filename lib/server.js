import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { toHex } from "./color-map.js";
import { NAMESPACE, defaultSettings } from "./settings.js";
import { extractWallpaperImage } from "./scene-pkg.js";

const MIME = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
	".mp4": "video/mp4",
	".webm": "video/webm",
	".mov": "video/quicktime",
	".m4v": "video/x-m4v",
	".ico": "image/x-icon"
};

/** Extensions the media endpoint will stream (Wallpaper Engine video type). */
const VIDEO_EXTS = [".mp4", ".webm", ".mov", ".m4v"];

/** Absolute path to the playable media file of a video wallpaper, or null. */
function mediaPath(item) {
	if (!item || item.type !== "video" || typeof item.file !== "string") return null;
	const abs = join(item.dir, item.file);
	if (!existsSync(abs) || !statSync(abs).isFile()) return null;
	return VIDEO_EXTS.includes(extname(abs).toLowerCase()) ? abs : null;
}

/** API URL for the recovered scene.pkg image, or null when none is available. */
function pkgImageUrlFor(item) {
	if (item?.type !== "scene") return null;
	const pkg = join(item.dir, "scene.pkg");
	const gifPkg = join(item.dir, "gifscene.pkg");
	const candidate = existsSync(pkg) ? pkg : existsSync(gifPkg) ? gifPkg : null;
	return candidate ? `/dsh-wallpaper-engine/api/pkg-image?path=${encodeURIComponent(item.dir)}` : null;
}

function json(res, status, payload) {
	res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
	res.end(JSON.stringify(payload));
}

/** In-memory client heartbeat log for boot diagnostics. */
const heartbeat = [];

/**
 * pkg image extraction cache, keyed by pkg path. Bounded LRU so memory stays
 * flat no matter how many wallpapers are browsed: entries are evicted oldest
 * first once the byte budget or entry cap is exceeded. Each entry additionally
 * holds its decoded pixel footprint (for debugging) and the raw buffer size.
 */
const pkgImageCache = new Map();
const PKG_CACHE_MAX_BYTES = 160 * 1024 * 1024;
const PKG_CACHE_MAX_ENTRIES = 10;

/** Refresh an entry to LRU-most-recent, then evict past the budget. */
function touchCache(key) {
	if (pkgImageCache.has(key)) {
		const value = pkgImageCache.get(key);
		pkgImageCache.delete(key);
		pkgImageCache.set(key, value);
	}
	let bytes = 0;
	for (const v of pkgImageCache.values()) bytes += v.data?.length ?? 0;
	while ((pkgImageCache.size > PKG_CACHE_MAX_ENTRIES || bytes > PKG_CACHE_MAX_BYTES) && pkgImageCache.size > 0) {
		const oldest = pkgImageCache.keys().next().value;
		bytes -= pkgImageCache.get(oldest)?.data?.length ?? 0;
		pkgImageCache.delete(oldest);
	}
}

/** Total bytes the pkg cache currently holds (for diagnostics). */
function pkgCacheBytes() {
	let bytes = 0;
	for (const v of pkgImageCache.values()) bytes += v.data?.length ?? 0;
	return bytes;
}

/**
 * Downscale a recovered wallpaper image with Electron's nativeImage so the
 * cached buffer — and every response — stays small even for multi-MB pkg
 * textures. Returns null when electron is unavailable or no shrink is needed.
 */
async function downscalePkgImage(data, mime) {
	try {
		const electron = await import("electron");
		const { nativeImage } = electron;
		if (!nativeImage) return null;
		const img = nativeImage.createFromBuffer(data);
		if (img.isEmpty()) return null;
		const { width, height } = img.getSize();
		if (!width || !height) return null;
		const scale = Math.min(1, 2560 / Math.max(width, height));
		if (scale >= 1) return null;
		const resized = img.resize({
			width: Math.max(1, Math.round(width * scale)),
			height: Math.max(1, Math.round(height * scale)),
			quality: "good"
		});
		if (resized.isEmpty()) return null;
		return { data: resized.toJPEG(85), mime: "image/jpeg" };
	} catch {
		return null;
	}
}

function readBody(req) {
	return new Promise((resolve) => {
		let size = 0;
		const chunks = [];
		req.on("data", (chunk) => {
			size += chunk.length;
			if (size > 1_000_000) {
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => {
			try {
				resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
			} catch {
				resolve(null);
			}
		});
		req.on("error", () => resolve(null));
	});
}

/** Absolute project root holding the shipped `ui/` panel. */
const UI_ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Serve one static file under `ui/`, refusing anything escaping it. */
function serveStatic(res, pathname) {
	let rel = decodeURIComponent(pathname.replace(/^\/+/, "").replace(/^ui(?:\/|$)/, ""));
	if (rel === "" || rel.endsWith("/")) rel += "index.html";
	const target = normalize(join(UI_ROOT, "ui", rel));
	if (!target.startsWith(join(UI_ROOT, "ui") + sep)) {
		json(res, 403, { error: "forbidden" });
		return;
	}
	if (!existsSync(target) || !statSync(target).isFile()) {
		json(res, 404, { error: "not found" });
		return;
	}
	res.writeHead(200, { "content-type": MIME[extname(target).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-cache" });
	createReadStream(target).pipe(res);
}

/**
 * Register the Wallpaper Engine web surface under `/dsh-wallpaper-engine`:
 * JSON API under `/api/` and the static panel for everything else.
 * @param ctx - host plugin context (must provide `webServer`).
 * @param deps - the wallpaper store, a settings getter, and plugin config.
 */
export function registerWallpaperServer(ctx, { store, getSettings, getSettingsProvider, config }) {
	ctx.effect(() => ctx.webServer.register({
		kind: "prefix",
		path: "/dsh-wallpaper-engine",
		handler: (req, res) => {
			if (req.method === "GET" && req.url?.startsWith("/dsh-wallpaper-engine/api/")) {
				handleApi(req, res, { store, getSettings, getSettingsProvider });
				return;
			}
			if (req.method === "POST" && req.url?.startsWith("/dsh-wallpaper-engine/api/")) {
				handleApi(req, res, { store, getSettings, getSettingsProvider });
				return;
			}
			heartbeat.push({ stage: `req:${req.method} ${req.url ?? ""}`, at: Date.now() });
			serveStatic(res, req.url?.replace(/^\/dsh-wallpaper-engine(?=\/|$)/, "") ?? "/");
		}
	}), "dsh-wallpaper-engine: web surface");
}

async function handleApi(req, res, { store, getSettings, getSettingsProvider }) {
	const url = new URL(req.url, "http://localhost");
	const path = url.pathname.replace(/^\/dsh-wallpaper-engine\/api/, "");
	const params = url.searchParams;
	heartbeat.push({ stage: `req:${req.method} ${path}`, referer: req.headers?.referer ?? "", at: Date.now() });

	switch (path) {
		case "/status": {
			const repos = store.repositories.map((repo) => ({ name: repo.name, kind: repo.kind, path: repo.path }));
			const available = store.available?.length ?? repos.filter((repo) => existsSync(repo.path)).length;
			json(res, 200, {
				installRoot: store.installRoot ?? null,
				repositories: repos,
				availableRepositories: available,
				wallpaperCount: store.count,
				clientHeartbeat: heartbeat.slice(-200)
			});
			return;
		}
		case "/debug-namespaces": {
			const provider = getSettingsProvider?.();
			if (!provider?.describe) {
				json(res, 200, { namespaces: null, note: "settings provider describe unavailable" });
				return;
			}
			try {
				const descriptors = await provider.describe({});
				json(res, 200, {
					namespaces: descriptors.map((d) => d.ns),
					hasPlugin: descriptors.some((d) => d.ns === NAMESPACE)
				});
			} catch (error) {
				json(res, 200, { error: String(error?.message ?? error) });
			}
			return;
		}
		case "/heartbeat": {
			heartbeat.push({ stage: params.get("stage") ?? "", at: Date.now() });
			json(res, 200, { ok: true });
			return;
		}
		case "/wallpapers": {
			const result = store.list({
				query: params.get("q") ?? "",
				type: params.get("type") ?? "all",
				contentRating: params.get("cr") ?? "all",
				limit: Number(params.get("limit") ?? 100) || 0,
				offset: Number(params.get("offset") ?? 0) || 0
			});
			const items = result.items.map((item) => ({
				id: item.id,
				title: item.title,
				type: item.type,
				repo: item.repo,
				dir: item.dir,
				workshopId: item.workshopId,
				contentrating: item.contentrating ?? null,
				schemecolor: item.schemecolor ? toHex(item.schemecolor) : null,
				previewUrl: item.preview ? `/dsh-wallpaper-engine/api/preview?path=${encodeURIComponent(item.dir)}` : null,
				pkgImageUrl: pkgImageUrlFor(item),
				mediaUrl: mediaPath(item) ? `/dsh-wallpaper-engine/api/media?path=${encodeURIComponent(item.dir)}` : null
			}));
			heartbeat.push({ stage: `wallpapers:${result.total}:with-preview=${items.filter((i) => i.previewUrl).length}`, at: Date.now() });
			json(res, 200, { total: result.total, items });
			return;
		}
		case "/meta": {
			const wallpaperPath = params.get("path");
			const item = wallpaperPath ? store.find(wallpaperPath) : null;
			if (!item) {
				json(res, 404, { error: "wallpaper not found" });
				return;
			}
			json(res, 200, {
				id: item.id,
				title: item.title,
				type: item.type,
				repo: item.repo,
				dir: item.dir,
				workshopId: item.workshopId,
				contentrating: item.contentrating ?? null,
				schemecolor: item.schemecolor ? toHex(item.schemecolor) : null,
				previewUrl: item.preview ? `/dsh-wallpaper-engine/api/preview?path=${encodeURIComponent(item.dir)}` : null,
				pkgImageUrl: pkgImageUrlFor(item),
				mediaUrl: mediaPath(item) ? `/dsh-wallpaper-engine/api/media?path=${encodeURIComponent(item.dir)}` : null
			});
			return;
		}
		case "/preview": {
			const wallpaperPath = params.get("path");
			const item = wallpaperPath ? store.find(wallpaperPath) : null;
			if (!item?.preview || !existsSync(item.preview)) {
				heartbeat.push({ stage: `preview:404:${wallpaperPath ?? ""}`, at: Date.now() });
				json(res, 404, { error: "preview not found" });
				return;
			}
			// Send the whole buffer in one end(): streaming via pipe() can be
			// truncated under DSH's HTTP carrier, which surfaces as an image that
			// returns 200 but fails to decode in the browser.
			const body = readFileSync(item.preview);
			heartbeat.push({ stage: `preview:200:${item.preview}:${body.length}`, at: Date.now() });
			res.writeHead(200, { "content-type": MIME[extname(item.preview).toLowerCase()] ?? "image/jpeg", "content-length": body.length, "cache-control": "no-cache" });
			res.end(body);
			return;
		}
		case "/media": {
			const wallpaperPath = params.get("path");
			const item = wallpaperPath ? store.find(wallpaperPath) : null;
			const abs = mediaPath(item);
			if (!abs) {
				json(res, 404, { error: "media not found" });
				return;
			}
			// Whole-buffer send (like /preview): a streamed range-sized body can be
			// truncated by DSH's HTTP carrier, which breaks video playback.
			const body = readFileSync(abs);
			heartbeat.push({ stage: `media:200:${abs}:${body.length}`, at: Date.now() });
			res.writeHead(200, { "content-type": MIME[extname(abs).toLowerCase()] ?? "video/mp4", "content-length": body.length, "cache-control": "no-cache" });
			res.end(body);
			return;
		}
		case "/pkg-image": {
			const wallpaperPath = params.get("path");
			const item = wallpaperPath ? store.find(wallpaperPath) : null;
			const pkg = item ? (existsSync(join(item.dir, "scene.pkg")) ? join(item.dir, "scene.pkg") : join(item.dir, "gifscene.pkg")) : null;
			if (!pkg || !existsSync(pkg)) {
				json(res, 404, { error: "no scene.pkg" });
				return;
			}
			const mtimeMs = statSync(pkg).mtimeMs;
			let hit = pkgImageCache.get(pkg);
			if (!hit || hit.mtimeMs !== mtimeMs) {
				try {
					const extracted = extractWallpaperImage(pkg);
					// Trivial embedded images (icons, 1x1 masks) are useless as a
					// backdrop — treat them as "no image" so the client falls back
					// to the author preview.
					if (extracted && extracted.data.length >= 60 * 1024) {
						// Shrink oversized textures before caching so the buffer and
						// every response stay small (bounded LRU protects against
						// growth from browsing many wallpapers). Gigapixel panorama
						// images (e.g. 17134×62638) can't be decoded by nativeImage
						// at all — caching the raw ~90MB buffer would pin it in RAM
						// and every fetch would stream it, so treat those as
						// unavailable and let the client fall back to the preview.
						const small = await downscalePkgImage(extracted.data, extracted.mime);
						if (small) {
							hit = {
								mtimeMs,
								data: small.data,
								mime: small.mime,
								rawBytes: extracted.data.length
							};
						} else if (extracted.data.length > 25 * 1024 * 1024) {
							hit = { mtimeMs, data: null, mime: null, rawBytes: extracted.data.length };
						} else {
							hit = {
								mtimeMs,
								data: extracted.data,
								mime: extracted.mime,
								rawBytes: extracted.data.length
							};
						}
					} else {
						hit = { mtimeMs, data: null, mime: null, rawBytes: 0 };
					}
				} catch {
					hit = { mtimeMs, data: null, mime: null, rawBytes: 0 };
				}
				pkgImageCache.set(pkg, hit);
				touchCache(pkg);
			} else {
				touchCache(pkg);
			}
			if (!hit.data) {
				heartbeat.push({ stage: `pkg-image:404:${pkg}`, at: Date.now() });
				json(res, 404, { error: "no embedded image" });
				return;
			}
			heartbeat.push({ stage: `pkg-image:200:${pkg}:${hit.data.length}:raw=${hit.rawBytes ?? 0}:cache=${pkgCacheBytes()}`, at: Date.now() });
			res.writeHead(200, { "content-type": hit.mime, "content-length": hit.data.length, "cache-control": "no-cache" });
			res.end(hit.data);
			return;
		}
		case "/debug-memory": {
			json(res, 200, {
				pkgCache: {
					entries: pkgImageCache.size,
					bytes: pkgCacheBytes(),
					maxBytes: PKG_CACHE_MAX_BYTES,
					maxEntries: PKG_CACHE_MAX_ENTRIES
				}
			});
			return;
		}
		case "/settings": {
			if (req.method === "POST") {
				const scope = getSettings();
				if (!scope) {
					json(res, 503, { error: "settings unavailable" });
					return;
				}
				void readBody(req).then((body) => {
					if (!body) {
						json(res, 400, { error: "invalid json" });
						return;
					}
					const next = { ...defaultSettings(), ...scope.get(), ...body };
					scope.update(next).then(
						() => json(res, 200, { ok: true, settings: next }),
						(error) => json(res, 500, { error: String(error?.message ?? error) })
					);
				});
				return;
			}
			const scope = getSettings();
			json(res, 200, { settings: scope ? { ...defaultSettings(), ...scope.get() } : defaultSettings() });
			return;
		}
		default:
			json(res, 404, { error: "unknown endpoint" });
	}
}
