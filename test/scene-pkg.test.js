import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractWallpaperImage } from "../lib/scene-pkg.js";

const PNG_BODY = Buffer.concat([
	Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
	Buffer.alloc(64, 0xaa),
	Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82])
]);

// A PNG whose IDAT runs to the end of the file with the IEND trailer missing —
// some WE .tex payloads store PNGs this way and the reader must repair them.
const PNG_TRUNCATED = Buffer.concat([
	Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
	// IHDR chunk
	Buffer.from([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]),
	Buffer.alloc(13, 0x01),
	Buffer.alloc(4),
	// one IDAT chunk
	Buffer.from([0x00, 0x00, 0x00, 0x08, 0x49, 0x44, 0x41, 0x54]),
	Buffer.alloc(8, 0x55),
	Buffer.alloc(4)
	// no IEND
]);

const JPEG_BODY = Buffer.concat([
	Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
	Buffer.alloc(128, 0xcc),
	Buffer.from([0xff, 0xd9])
]);

/** Build a synthetic scene.pkg with one tex entry containing `body`. */
function buildPkg(body, path = "materials/tex1.tex", version = "PKGV0001") {
	const header = Buffer.alloc(16);
	header.writeUInt32LE(1, 0);
	header.write(version, 4, "latin1");
	header.writeUInt32LE(1, 12);
	const pathB = Buffer.from(path, "latin1");
	const table = Buffer.alloc(4 + pathB.length + 8);
	table.writeUInt32LE(pathB.length, 0);
	pathB.copy(table, 4);
	const offset = header.length + table.length;
	table.writeUInt32LE(offset, 4 + pathB.length);
	table.writeUInt32LE(body.length, 8 + pathB.length);
	return Buffer.concat([header, table, body]);
}

function writeTemp(name, buf) {
	const dir = mkdtempSync(join(tmpdir(), "dswe-pkg-"));
	const p = join(dir, name);
	writeFileSync(p, buf);
	return p;
}

test("extracts an embedded PNG from a tex entry", () => {
	const pkg = writeTemp("a.pkg", buildPkg(PNG_BODY));
	const result = extractWallpaperImage(pkg);
	assert.ok(result, "expected an extracted image");
	assert.equal(result.mime, "image/png");
	assert.equal(result.data.length, PNG_BODY.length);
});

test("extracts an embedded JPEG from a tex entry", () => {
	const pkg = writeTemp("a.pkg", buildPkg(JPEG_BODY));
	const result = extractWallpaperImage(pkg);
	assert.ok(result, "expected an extracted image");
	assert.equal(result.mime, "image/jpeg");
	assert.ok(result.data.length >= JPEG_BODY.length - 2);
});

test("picks the larger image when a tex holds both", () => {
	// JPEG_BODY (134B) is larger than PNG_BODY (80B); the larger one wins.
	const both = Buffer.concat([PNG_BODY, JPEG_BODY]);
	const pkg = writeTemp("a.pkg", buildPkg(both));
	const result = extractWallpaperImage(pkg);
	assert.ok(result);
	assert.equal(result.mime, "image/jpeg");
	assert.equal(result.data.length, JPEG_BODY.length);
});

test("ignores non-tex entries", () => {
	const pkg = writeTemp("a.pkg", buildPkg(JPEG_BODY, "scene.json"));
	const result = extractWallpaperImage(pkg);
	assert.equal(result, null);
});

test("accepts newer pkg versions (PKGV0012)", () => {
	const pkg = writeTemp("a.pkg", buildPkg(PNG_BODY, "materials/tex1.tex", "PKGV0012"));
	const result = extractWallpaperImage(pkg);
	assert.ok(result, "expected extraction despite newer version");
	assert.equal(result.mime, "image/png");
});

test("repairs a PNG whose IEND trailer was stripped", () => {
	const pkg = writeTemp("a.pkg", buildPkg(PNG_TRUNCATED, "materials/t.tex"));
	const result = extractWallpaperImage(pkg);
	assert.ok(result, "expected a repaired png");
	assert.equal(result.mime, "image/png");
	assert.equal(result.data.length, PNG_TRUNCATED.length + 8, "appends the 8-byte IEND");
	assert.deepEqual(result.data.subarray(-8), Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]), "trailer is IEND");
});

test("returns null when a tex has no embedded image", () => {
	const pkg = writeTemp("a.pkg", buildPkg(Buffer.alloc(32, 0x41)));
	const result = extractWallpaperImage(pkg);
	assert.equal(result, null);
});
