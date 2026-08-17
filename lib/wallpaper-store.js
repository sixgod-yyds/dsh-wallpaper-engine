import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";

/** Wallpaper types Wallpaper Engine emits in project.json. */
export const WALLPAPER_TYPES = ["scene", "video", "web", "application"];

/**
 * Parse a WE `schemecolor` value — three space-separated 0..1 floats,
 * e.g. `"0.678 0.847 0.902"`.
 * @param value - the raw property value.
 * @returns `[r, g, b]` in 0..1, or null when malformed.
 */
export function parseSchemecolor(value) {
	if (typeof value !== "string") return null;
	const parts = value.trim().split(/\s+/).map(Number);
	if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
	const [r, g, b] = parts;
	return [clamp01(r), clamp01(g), clamp01(b)];
}

function clamp01(n) {
	return Math.min(1, Math.max(0, n));
}

function isKnownType(value) {
	return WALLPAPER_TYPES.includes(value);
}

/**
 * Read and normalise one wallpaper project.
 * @param dir - absolute path of a wallpaper directory holding project.json.
 * @returns the normalised entry, or null when the project is unreadable.
 */
export function readProjectMeta(dir) {
	const projectPath = join(dir, "project.json");
	if (!existsSync(projectPath)) return null;
	let raw;
	try {
		raw = JSON.parse(readFileSync(projectPath, "utf8"));
	} catch {
		return null;
	}
	const title = typeof raw.title === "string" && raw.title.length > 0 ? raw.title : basename(dir);
	// WE emits inconsistent casing ("scene" vs "Scene"); normalise so type
	// filters and scene.pkg / video detection work uniformly.
	const rawType = typeof raw.type === "string" ? raw.type.toLowerCase() : "";
	const type = isKnownType(rawType) ? rawType : "unknown";
	const previewRel = typeof raw.preview === "string" ? raw.preview : null;
	const preview = previewRel !== null && existsSync(join(dir, previewRel)) ? join(dir, previewRel) : null;
	return {
		id: basename(dir),
		dir,
		title,
		type,
		preview,
		previewRel,
		workshopId: typeof raw.workshopid === "number" ? raw.workshopid : null,
		file: typeof raw.file === "string" ? raw.file : null,
		contentrating: typeof raw.contentrating === "string" ? raw.contentrating : null,
		schemecolor: parseSchemecolor(raw.general?.properties?.schemecolor?.value)
	};
}

/**
 * Read-only facade over the WE repositories. Scan results are cached in
 * memory; call {@link refresh} after the repositories change.
 */
export class WallpaperStore {
	/**
	 * @param repositories - `{name, path}[]` from `resolveWePaths`.
	 * @param options - discovery metadata surfaced by the API.
	 */
	constructor(repositories, { installRoot = null, available = null } = {}) {
		this.repositories = repositories;
		this.installRoot = installRoot;
		this.available = available ?? repositories.filter((repo) => existsSync(repo.path));
		this.cache = null;
	}

	/** Rescan every repository and rebuild the cache. */
	refresh() {
		const items = [];
		for (const repo of this.repositories) {
			let entries;
			try {
				entries = readdirSync(repo.path, { withFileTypes: true });
			} catch {
				continue;
			}
			for (const entry of entries) {
				if (!entry.isDirectory()) continue;
				const meta = readProjectMeta(join(repo.path, entry.name));
				if (meta !== null) items.push({ ...meta, repo: repo.name });
			}
		}
		this.cache = items;
		return items;
	}

	/**
	 * List wallpapers with optional filters.
	 * @param options - query (title substring, case-insensitive), type filter,
	 *   contentRating ("all" | "everyone" | "mature" | "questionable"),
	 *   pagination. `limit` of 0 returns everything.
	 */
	list({ query = "", type = "all", contentRating = "all", limit = 100, offset = 0 } = {}) {
		const all = this.cache ?? this.refresh();
		let items = all;
		if (query.length > 0) {
			const needle = query.toLowerCase();
			items = items.filter((item) => item.title.toLowerCase().includes(needle));
		}
		if (type !== "all") items = items.filter((item) => item.type === type);
		if (contentRating !== "all") items = items.filter((item) => (item.contentrating ?? "").toLowerCase() === contentRating);
		const total = items.length;
		const slice = limit > 0 ? items.slice(offset, offset + limit) : items;
		return { total, items: slice };
	}

	/** Find one entry by its absolute directory path. */
	find(absPath) {
		return (this.cache ?? this.refresh()).find((item) => item.dir === resolve(absPath)) ?? null;
	}

	/** Number of wallpapers currently known. */
	get count() {
		return (this.cache ?? this.refresh()).length;
	}
}
