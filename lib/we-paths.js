import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** Wallpaper Engine Steam app id. */
export const WE_APPID = "431960";

/** Config filename Wallpaper Engine writes at its install root. */
export const WE_CONFIG_FILENAME = "config.json";

/** Standard Steam library roots probed when config.json is unavailable. */
export const DEFAULT_STEAM_ROOTS = [
	"C:\\Program Files (x86)\\Steam",
	"C:\\Program Files\\Steam",
	"D:\\Steam",
	"D:\\SteamLibrary",
	"E:\\Steam",
	"E:\\SteamLibrary"
];

/**
 * Read the install directory Wallpaper Engine records in its own config.json.
 * The key is the odd-but-stable `?installdirectory` entry at the document root.
 * @param configJson - parsed config.json document, or null when unreadable.
 * @returns the recorded install root, or null.
 */
export function parseInstallDir(configJson) {
	const value = configJson?.["?installdirectory"];
	return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Parse a Wallpaper Engine config.json at an arbitrary path.
 * @param configPath - absolute path of the config document.
 * @returns the parsed document, or null when missing/invalid.
 */
export function readWeConfig(configPath) {
	try {
		return JSON.parse(readFileSync(configPath, "utf8"));
	} catch {
		return null;
	}
}

/** Resolve the absolute, normalised form of a possibly-relative install dir. */
function normalizeRoot(value) {
	return resolve(value.replaceAll("\\", "/"));
}

/**
 * Locate the Wallpaper Engine install root.
 * Priority: the `?installdirectory` recorded in config.json, then each default
 * Steam library path. The first candidate that actually contains the WE
 * executable wins.
 * @param configPath - absolute path to a config.json to consult, or null.
 * @returns the WE install root, or null when not found.
 */
export function discoverWeInstall(configPath = null) {
	const fromConfig = configPath === null ? null : parseInstallDir(readWeConfig(configPath));
	const candidates = [];
	if (fromConfig !== null) candidates.push(normalizeRoot(fromConfig));
	for (const root of DEFAULT_STEAM_ROOTS) {
		candidates.push(join(root, "steamapps", "common", "wallpaper_engine"));
	}
	for (const candidate of candidates) {
		if (existsSync(candidate) && existsSync(join(candidate, WE_CONFIG_FILENAME))) {
			return { root: candidate, source: candidate === candidates[0] ? "config" : "default" };
		}
	}
	return { root: null, source: null };
}

/**
 * Derive the workshop content root for a WE install living under a Steam
 * library (`<lib>/steamapps/common/wallpaper_engine` → `<lib>/steamapps/workshop/content/<appid>`).
 * @param weRoot - the WE install root.
 * @param workshopAppId - the WE app id (may be re-mapped via config).
 * @returns the workshop content directory for the given app id.
 */
export function deriveWorkshopRoot(weRoot, workshopAppId = WE_APPID) {
	return join(weRoot, "..", "..", "..", "steamapps", "workshop", "content", String(workshopAppId));
}

/**
 * Compose the repository directories the store enumerates.
 * @param weRoot - the WE install root, or null to use only custom dirs.
 * @param options - per-install overrides.
 * @returns the repository list with stable `name` and `path` fields.
 */
export function resolveRepositories(weRoot, { workshopAppId = WE_APPID, customDirs = [], workshopRoot = null } = {}) {
	const repositories = [];
	if (weRoot !== null) {
		const workshop = workshopRoot ?? deriveWorkshopRoot(weRoot, workshopAppId);
		repositories.push({ name: "workshop", kind: "workshop", path: workshop });
		repositories.push({ name: "myprojects", kind: "local", path: join(weRoot, "projects", "myprojects") });
		repositories.push({ name: "defaultprojects", kind: "local", path: join(weRoot, "projects", "defaultprojects") });
	}
	for (const dir of customDirs) repositories.push({ name: "custom", kind: "custom", path: resolve(dir) });
	return repositories;
}

/**
 * Full discovery result: the WE root when found plus the composed repository
 * list, with the repositories that exist on disk marked.
 * @param options - discovery options.
 * @returns the resolved store inputs.
 */
export function resolveWePaths({ configPath = null, workshopAppId = WE_APPID, customDirs = [], workshopRoot = null } = {}) {
	const { root } = discoverWeInstall(configPath);
	const repositories = resolveRepositories(root, { workshopAppId, customDirs, workshopRoot });
	return {
		installRoot: root,
		configPath,
		repositories,
		available: repositories.filter((repo) => existsSync(repo.path))
	};
}
