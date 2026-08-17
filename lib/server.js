import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { toHex } from "./color-map.js";
import { defaultSettings } from "./settings.js";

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
	".ico": "image/x-icon"
};

function json(res, status, payload) {
	res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
	res.end(JSON.stringify(payload));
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
export function registerWallpaperServer(ctx, { store, getSettings, config }) {
	ctx.effect(() => ctx.webServer.register({
		kind: "prefix",
		path: "/dsh-wallpaper-engine",
		handler: (req, res) => {
			if (req.method === "GET" && req.url?.startsWith("/dsh-wallpaper-engine/api/")) {
				handleApi(req, res, { store, getSettings });
				return;
			}
			if (req.method === "POST" && req.url?.startsWith("/dsh-wallpaper-engine/api/")) {
				handleApi(req, res, { store, getSettings });
				return;
			}
			serveStatic(res, req.url?.replace(/^\/dsh-wallpaper-engine(?=\/|$)/, "") ?? "/");
		}
	}), "dsh-wallpaper-engine: web surface");
}

function handleApi(req, res, { store, getSettings }) {
	const url = new URL(req.url, "http://localhost");
	const path = url.pathname.replace(/^\/dsh-wallpaper-engine\/api/, "");
	const params = url.searchParams;

	switch (path) {
		case "/status": {
			const repos = store.repositories.map((repo) => ({ name: repo.name, kind: repo.kind, path: repo.path }));
			const available = store.available?.length ?? repos.filter((repo) => existsSync(repo.path)).length;
			json(res, 200, {
				installRoot: store.installRoot ?? null,
				repositories: repos,
				availableRepositories: available,
				wallpaperCount: store.count
			});
			return;
		}
		case "/wallpapers": {
			const result = store.list({
				query: params.get("q") ?? "",
				type: params.get("type") ?? "all",
				limit: Number(params.get("limit") ?? 100) || 0,
				offset: Number(params.get("offset") ?? 0) || 0
			});
			json(res, 200, {
				total: result.total,
				items: result.items.map((item) => ({
					id: item.id,
					title: item.title,
					type: item.type,
					repo: item.repo,
					dir: item.dir,
					workshopId: item.workshopId,
					schemecolor: item.schemecolor ? toHex(item.schemecolor) : null,
					previewUrl: item.preview ? `/dsh-wallpaper-engine/api/preview?path=${encodeURIComponent(item.preview)}` : null
				}))
			});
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
				schemecolor: item.schemecolor ? toHex(item.schemecolor) : null,
				previewUrl: item.preview ? `/dsh-wallpaper-engine/api/preview?path=${encodeURIComponent(item.preview)}` : null
			});
			return;
		}
		case "/preview": {
			const wallpaperPath = params.get("path");
			const item = wallpaperPath ? store.find(wallpaperPath) : null;
			if (!item?.preview || !existsSync(item.preview)) {
				json(res, 404, { error: "preview not found" });
				return;
			}
			res.writeHead(200, { "content-type": MIME[extname(item.preview).toLowerCase()] ?? "image/jpeg", "cache-control": "no-cache" });
			createReadStream(item.preview).pipe(res);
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
