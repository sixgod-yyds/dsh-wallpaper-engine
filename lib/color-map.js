/**
 * Pure color math: wallpaper accent → the `--dsw-alias-*` token pair table that
 * {@link ./client.js} feeds to `ThemeRuntime.overrideTokens`. No I/O, no DOM —
 * safe to unit test and to share between host and client logic.
 */

/** A color as `[r, g, b]` floats in 0..1. */

/** Precomposed native dark palette, kept close to DSH's default dark scheme. */
const DARK = {
	bgBase: [0.055, 0.063, 0.082],
	bgL1: [0.078, 0.086, 0.11],
	bgL2: [0.102, 0.11, 0.137],
	bgL3: [0.125, 0.133, 0.161],
	label: [0.949, 0.952, 0.96]
};

/** Precomposed native light palette. */
const LIGHT = {
	bgBase: [0.969, 0.969, 0.973],
	bgL1: [0.988, 0.988, 0.992],
	bgL2: [0.945, 0.945, 0.953],
	label: [0.06, 0.063, 0.071]
};

/** Linear RGB channel interpolation. `t` in 0..1. */
export function mix(a, b, t) {
	return [
		a[0] + (b[0] - a[0]) * t,
		a[1] + (b[1] - a[1]) * t,
		a[2] + (b[2] - a[2]) * t
	];
}

/** Lift a color toward white by `t` in 0..1. */
export function lighten(color, t) {
	return mix(color, [1, 1, 1], t);
}

/** Push a color toward black by `t` in 0..1. */
export function darken(color, t) {
	return mix(color, [0, 0, 0], t);
}

/** Perceived luminance in 0..1 (Rec. 709 luma). */
export function luminance([r, g, b]) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Format as a `#rrggbb` hex string. */
export function toHex([r, g, b]) {
	const channel = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
	return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/**
 * A WE `schemecolor` is only usable as an accent when it is not pure
 * black/white and carries some chroma — many authors leave the default
 * `0 0 0`, which must be ignored in favour of extracting from the preview.
 * @param color - `[r,g,b]` in 0..1.
 * @returns true when the color is viable as a theme accent.
 */
export function isViableAccent(color) {
	const [r, g, b] = color;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const lum = luminance(color);
	const saturation = max - min;
	return lum > 0.08 && lum < 0.93 && saturation > 0.12;
}

/**
 * Build the `{light, dark}` token table for one accent color.
 * Text tokens stay at fixed high-contrast values for readability; background
 * and interactive tokens carry the accent, scaled by `tint` (0 keeps the
 * native dark background, 100 pushes the accent furthest).
 * @param primary - accent `[r,g,b]` in 0..1.
 * @param options - `tint` in 0..100 (default 80).
 * @returns `--dsw-alias-*` name → `{light, dark}` hex values.
 *
 * Surface transparency for the wallpaper-image backdrop is NOT baked into the
 * tokens: `ThemeRuntime.overrideTokens` only applies `--dsw-alias-*` variables
 * (and the `--dsw-specific-*` ones are silently dropped), so client.js forces
 * the per-surface alpha directly via an injected `body.dswe-backdrop` stylesheet.
 */
export function buildThemeTokens(primary, { tint = 80 } = {}) {
	const k = Math.min(100, Math.max(0, tint)) / 100;
	const brand = primary;

	// Dark: the accent visibly tints every surface, strongest on interactive
	// elements and edges so the wallpaper's colour is unmistakable.
	const darkBg = mix(DARK.bgBase, darken(brand, 0.05), k * 0.6);
	const darkL1 = mix(DARK.bgL1, brand, k * 0.55);
	const darkL2 = mix(DARK.bgL2, lighten(brand, 0.08), k * 0.55);
	const darkL3 = mix(DARK.bgL3, lighten(brand, 0.18), k * 0.5);
	const darkHover = mix(darkL2, brand, 0.35);
	const darkBorder1 = mix(darkBg, brand, 0.35);
	const darkBorder2 = mix(darkBg, brand, 0.55);
	const darkScroll = mix(darkBg, brand, 0.4);
	const darkScrollHover = mix(darkBg, brand, 0.6);

	const lightBg = mix(LIGHT.bgBase, lighten(brand, 0.4), k * 0.3);
	const lightL1 = mix(LIGHT.bgL1, lighten(brand, 0.5), k * 0.3);
	const lightL2 = mix(LIGHT.bgL2, lighten(brand, 0.45), k * 0.35);
	const lightHover = mix(lightL2, brand, 0.25);
	const lightBorder1 = mix(lightBg, brand, 0.35);
	const lightBorder2 = mix(lightBg, brand, 0.55);
	const lightScroll = mix(lightBg, brand, 0.32);
	const lightScrollHover = mix(lightBg, brand, 0.5);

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
		"--dsw-alias-label-primary": pair(toHex(LIGHT.label), toHex(DARK.label)),
		"--dsw-alias-label-secondary": pair(toHex(mix(LIGHT.bgBase, LIGHT.label, 0.68)), toHex(mix(DARK.bgBase, DARK.label, 0.72))),
		"--dsw-alias-scrollbar-bg-l1": pair(toHex(lightScroll), toHex(darkScroll)),
		"--dsw-alias-scrollbar-hover-l1": pair(toHex(lightScrollHover), toHex(darkScrollHover))
	};
}

/** The default DSH dark background values, used for the "reset" preview. */
export function nativeTokens() {
	return buildThemeTokens([0.1, 0.12, 0.16], { tint: 0 });
}
