import { test } from "node:test";
import assert from "node:assert/strict";
import { buildThemeTokens, darken, isViableAccent, lighten, luminance, mix, toHex } from "../lib/color-map.js";

test("mix interpolates linearly", () => {
	assert.deepEqual(mix([0, 0, 0], [1, 1, 1], 0.5), [0.5, 0.5, 0.5]);
	assert.deepEqual(mix([0.2, 0.4, 0.6], [0.6, 0.8, 1.0], 0.25), [0.3, 0.5, 0.7]);
});

test("lighten/darken stay within 0..1", () => {
	assert.deepEqual(lighten([0.5, 0.5, 0.5], 0.5), [0.75, 0.75, 0.75]);
	assert.deepEqual(darken([0.5, 0.5, 0.5], 0.5), [0.25, 0.25, 0.25]);
});

test("toHex formats correctly", () => {
	assert.equal(toHex([1, 0, 0]), "#ff0000");
	assert.equal(toHex([0, 1, 0]), "#00ff00");
	assert.equal(toHex([0, 0, 0]), "#000000");
	assert.equal(toHex([0.5, 0.5, 0.5]), "#808080");
});

test("luminance is reasonable", () => {
	assert.equal(luminance([1, 1, 1]), 1);
	assert.equal(luminance([0, 0, 0]), 0);
	const lum = luminance([0.5, 0.5, 0.5]);
	assert.ok(lum > 0.4 && lum < 0.6);
});

test("isViableAccent rejects non-accents", () => {
	assert.equal(isViableAccent([0, 0, 0]), false, "black");
	assert.equal(isViableAccent([1, 1, 1]), false, "white");
	assert.equal(isViableAccent([0.5, 0.5, 0.5]), false, "gray");
	assert.equal(isViableAccent([0.06, 0.04, 0.04]), false, "near-black");
	assert.equal(isViableAccent([0.2, 0.45, 0.9]), true, "blue");
	assert.equal(isViableAccent([0.9, 0.2, 0.15]), true, "red");
	assert.equal(isViableAccent([0.3, 0.6, 0.35]), true, "green");
});

test("buildThemeTokens returns paired light/dark hex values", () => {
	const tokens = buildThemeTokens([0.2, 0.45, 0.9], { tint: 60 });
	assert.ok(Object.keys(tokens).length >= 10, "token count");
	for (const [name, pair] of Object.entries(tokens)) {
		assert.match(pair.light, /^#[0-9a-f]{6}$/, `${name}.light`);
		assert.match(pair.dark, /^#[0-9a-f]{6}$/, `${name}.dark`);
	}
});

test("buildThemeTokens keeps text readable in dark mode", () => {
	const tokens = buildThemeTokens([0.2, 0.45, 0.9], { tint: 100 });
	const labelLuma = luminance([
		parseInt(tokens["--dsw-alias-label-primary"].dark.slice(1, 3), 16) / 255,
		parseInt(tokens["--dsw-alias-label-primary"].dark.slice(3, 5), 16) / 255,
		parseInt(tokens["--dsw-alias-label-primary"].dark.slice(5, 7), 16) / 255
	]);
	assert.ok(labelLuma > 0.85, `label luma ${labelLuma}`);
});

test("tint=0 keeps a near-native dark background", () => {
	const tokens = buildThemeTokens([0.9, 0.1, 0.1], { tint: 0 });
	assert.equal(tokens["--dsw-alias-bg-base"].dark, "#0e1015");
});

test("tint shifts the background toward the accent", () => {
	const primary = [0.2, 0.45, 0.9];
	const low = buildThemeTokens(primary, { tint: 10 })["--dsw-alias-bg-base"].dark;
	const high = buildThemeTokens(primary, { tint: 100 })["--dsw-alias-bg-base"].dark;
	assert.notEqual(low, high);
	const lumLow = luminance([parseInt(low.slice(1, 3), 16), parseInt(low.slice(3, 5), 16), parseInt(low.slice(5, 7), 16)]).toFixed(3);
	const lumHigh = luminance([parseInt(high.slice(1, 3), 16), parseInt(high.slice(3, 5), 16), parseInt(high.slice(5, 7), 16)]).toFixed(3);
	assert.ok(Number(lumHigh) >= Number(lumLow), "higher tint is not darker");
});

test("tint clamps out of range", () => {
	const a = buildThemeTokens([0.2, 0.45, 0.9], { tint: -5 });
	const b = buildThemeTokens([0.2, 0.45, 0.9], { tint: 999 });
	assert.deepEqual(a, buildThemeTokens([0.2, 0.45, 0.9], { tint: 0 }));
	assert.deepEqual(b, buildThemeTokens([0.2, 0.45, 0.9], { tint: 100 }));
});
