import Schema from "@deepseek-ai/schemastery";
import { resolveWePaths } from "./we-paths.js";
import { WallpaperStore } from "./wallpaper-store.js";
import { NAMESPACE, SettingsSchema, defaultSettings } from "./settings.js";
import { registerWallpaperServer } from "./server.js";

/** Plugin identity used by the Loader and the client module graph. */
export const name = "dsh-wallpaper-engine";

/** Host services this plugin depends on; resolved lazily per-fiber. */
export const inject = ["settings", "webServer"];

/** Loader config: WE discovery overrides. Empty values mean "auto". */
export const Config = Schema.object({
	configPath: Schema.string().default(""),
	workshopRoot: Schema.string().default(""),
	workshopAppId: Schema.string().default("431960"),
	customDirs: Schema.array(Schema.string()).default([])
});

/**
 * Host entry: discover the WE repositories, serve the web panel + JSON API,
 * and persist the user's wallpaper/skin selection to a settings namespace.
 */
export function apply(ctx, config) {
	const paths = resolveWePaths({
		configPath: config.configPath || null,
		workshopAppId: config.workshopAppId,
		customDirs: config.customDirs,
		workshopRoot: config.workshopRoot || null
	});
	const store = new WallpaperStore(paths.repositories, {
		installRoot: paths.installRoot,
		available: paths.available
	});

	let settingsScope = null;
	let settingsProvider = null;
	ctx.inject(["settings"], (sctx) => {
		try {
			settingsProvider = sctx.settings;
			settingsScope = sctx.settings.register(NAMESPACE, SettingsSchema, { base: defaultSettings() });
			ctx.logger.info?.("dsh-wallpaper-engine: settings namespace registered");
		} catch (error) {
			ctx.logger.error?.(`dsh-wallpaper-engine: settings register failed: ${error?.message}`);
		}
	});

	ctx.inject(["webServer"], (sctx) => {
		registerWallpaperServer(sctx, {
			store,
			getSettings: () => settingsScope,
			getSettingsProvider: () => settingsProvider,
			config
		});
	});
}
