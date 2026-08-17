import Schema from "@deepseek-ai/schemastery";

/** Settings namespace shared by the host provider and the client consumer. */
export const NAMESPACE = "dsh-wallpaper-engine";

/** Schema for the namespace; rendered by DSH's schema-form in Settings. */
export const SettingsSchema = Schema.object({
	enabled: Schema.boolean().default(true),
	wallpaperPath: Schema.string().default(""),
	tint: Schema.number().min(0).max(100).default(60)
});

/** Factory so every registration gets a fresh default object. */
export function defaultSettings() {
	return { enabled: true, wallpaperPath: "", tint: 60 };
}
