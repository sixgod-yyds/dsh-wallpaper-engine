/**
 * Wallpaper Engine `scene.pkg` reader. scene wallpapers ship their real
 * content in a pkg archive whose `.tex` entries often embed the actual
 * high-resolution JPEG/PNG the scene renders — far more complete than the
 * author's `preview.jpg`. This module recovers the largest embedded image.
 *
 * Archive layout (observed): `u32 + "PKGVxxxx" + u32 count`, then per entry
 * `u32 pathLen + path + u32 offset + u32 size`. The version digits vary
 * (`PKGV0001`, `PKGV0006`, `PKGV0012`…) — only the `PKGV` prefix matters.
 */

import { readFileSync } from "node:fs";

const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);
const JPEG_END = Buffer.from([0xff, 0xd9]);
const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const PNG_END = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);

/** Parse the pkg entry table. */
function readEntries(buf) {
	let off = 0;
	const u32 = () => {
		const v = buf.readUInt32LE(off);
		off += 4;
		return v;
	};
	u32();
	const magic = buf.toString("latin1", off, off + 8);
	off += 8;
	if (!magic.startsWith("PKGV")) return null;
	const count = u32();
	const entries = [];
	for (let i = 0; i < count; i++) {
		const pathLen = u32();
		if (pathLen <= 0 || pathLen > 512 || off + pathLen > buf.length) return entries;
		const path = buf.toString("latin1", off, off + pathLen);
		off += pathLen;
		const offset = u32();
		const size = u32();
		if (offset + size > buf.length) return entries;
		entries.push({ path, offset, size });
	}
	return entries;
}

/** Find the largest JPEG or PNG embedded anywhere in one file body. */
function findEmbeddedImage(body) {
	let best = null;
	const jpegStart = body.indexOf(JPEG_START);
	if (jpegStart >= 0) {
		const jpegEnd = body.lastIndexOf(JPEG_END);
		if (jpegEnd > jpegStart + 100) {
			best = { mime: "image/jpeg", data: body.subarray(jpegStart, jpegEnd + 2) };
		}
	}
	const pngStart = body.indexOf(PNG_START);
	if (pngStart >= 0) {
		const candidate = extractPng(body, pngStart);
		if (candidate && (!best || candidate.data.length > best.data.length)) best = candidate;
	}
	return best;
}

/**
 * Slice a PNG out of a byte stream starting at its signature. Some WE .tex
 * payloads store a perfectly valid PNG (IHDR + IDAT chunks) but drop the IEND
 * trailer; those decode fine once the 8-byte IEND magic is appended. Falls
 * back to a plain IEND search when the stream isn't a walkable chunk sequence.
 */
function extractPng(body, start) {
	const walk = start + 8; // after 8-byte PNG signature
	let cursor = walk;
	while (cursor + 8 <= body.length) {
		const len = body.readUInt32BE(cursor);
		const type = body.toString("latin1", cursor + 4, cursor + 8);
		if (len > 0x7fffffff || cursor + 8 + len + 4 > body.length) break;
		cursor += 8 + len + 4; // header + data + crc
		if (type === "IEND") {
			return { mime: "image/png", data: body.subarray(start, cursor) };
		}
	}
	if (cursor > walk) {
		return { mime: "image/png", data: Buffer.concat([body.subarray(start, cursor), PNG_END]) };
	}
	const pngEnd = body.lastIndexOf(PNG_END);
	if (pngEnd > start && pngEnd + 8 <= body.length) {
		return { mime: "image/png", data: body.subarray(start, pngEnd + 8) };
	}
	return null;
}

/**
 * Extract the largest embedded image from a wallpaper's `scene.pkg`.
 * @param pkgPath - absolute path to scene.pkg.
 * @returns `{ mime, data }` or null when nothing usable is recoverable.
 */
export function extractWallpaperImage(pkgPath) {
	const buf = readFileSync(pkgPath);
	const entries = readEntries(buf);
	if (!entries) return null;
	let best = null;
	for (const entry of entries) {
		const ext = entry.path.split(".").pop().toLowerCase();
		if (ext !== "tex" && ext !== "dds") continue;
		const body = buf.subarray(entry.offset, entry.offset + entry.size);
		const img = findEmbeddedImage(body);
		if (img && (!best || img.data.length > best.data.length)) best = img;
	}
	return best ? { mime: best.mime, data: best.data } : null;
}
