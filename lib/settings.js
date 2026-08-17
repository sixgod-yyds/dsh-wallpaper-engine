import Schema from "@deepseek-ai/schemastery";

/** Settings namespace shared by the host provider and the client consumer. */
export const NAMESPACE = "dsh-wallpaper-engine";

/** Schema for the namespace; rendered by DSH's schema-form in Settings. */
export const SettingsSchema = Schema.object({
	enabled: Schema.boolean().default(true),
	wallpaperPath: Schema.string().default(""),
	tint: Schema.number().min(0).max(100).default(80),
	backdrop: Schema.boolean().default(true),
	// Manual text color for the left rail / workspace / sessions / icons.
	// `textDepth` mixes that color onto the native label color: 0 keeps the
	// original, 100 applies the picked color at full strength.
	textColor: Schema.string().default("#4a9eff"),
	textDepth: Schema.number().min(0).max(100).default(40)
});

/** Factory so every registration gets a fresh default object. */
export function defaultSettings() {
	return { enabled: true, wallpaperPath: "", tint: 80, backdrop: true, textColor: "#4a9eff", textDepth: 40 };
}
