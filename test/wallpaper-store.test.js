import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WallpaperStore, parseSchemecolor, readProjectMeta } from "../lib/wallpaper-store.js";

/** Build a throwaway WE-like repository with two wallpapers. */
function makeRepo() {
	const root = mkdtempSync(join(tmpdir(), "dswe-repo-"));
	mkdirSync(join(root, "sceneA"), { recursive: true });
	mkdirSync(join(root, "videoB"), { recursive: true });
	mkdirSync(join(root, "broken"), { recursive: true });
	writeFileSync(join(root, "sceneA", "project.json"), JSON.stringify({
		title: "Aurora",
		type: "scene",
		preview: "preview.jpg",
		workshopid: 12345,
		general: { properties: { schemecolor: { value: "0.2 0.45 0.9" } } }
	}), "utf8");
	writeFileSync(join(root, "sceneA", "preview.jpg"), "fake-jpeg", "utf8");
	writeFileSync(join(root, "videoB", "project.json"), JSON.stringify({
		title: "Rain",
		type: "video",
		preview: "preview.jpg"
	}), "utf8");
	writeFileSync(join(root, "videoB", "preview.jpg"), "fake-jpeg", "utf8");
	writeFileSync(join(root, "broken", "project.json"), "not-json", "utf8");
	return root;
}

test("parseSchemecolor parses and validates", () => {
	assert.deepEqual(parseSchemecolor("0.678 0.847 0.902"), [0.678, 0.847, 0.902]);
	assert.deepEqual(parseSchemecolor("  1  0.5  0.25  "), [1, 0.5, 0.25]);
	assert.equal(parseSchemecolor("0.2 0.3"), null);
	assert.equal(parseSchemecolor("abc"), null);
	assert.equal(parseSchemecolor(null), null);
	assert.equal(parseSchemecolor("0.5 0.5 0.5 0.5"), null, "extra parts not accepted as triple");
});

test("parseSchemecolor clamps to 0..1", () => {
	const parsed = parseSchemecolor("2 -1 0.5");
	assert.deepEqual(parsed, [1, 0, 0.5]);
});

test("readProjectMeta normalises a valid project", () => {
	const root = makeRepo();
	try {
		const meta = readProjectMeta(join(root, "sceneA"));
		assert.equal(meta.title, "Aurora");
		assert.equal(meta.type, "scene");
		assert.equal(meta.workshopId, 12345);
		assert.deepEqual(meta.schemecolor, [0.2, 0.45, 0.9]);
		assert.equal(meta.preview, join(root, "sceneA", "preview.jpg"));
		assert.equal(meta.id, "sceneA");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("readProjectMeta normalises WE's inconsistent type casing", () => {
	const root = mkdtempSync(join(tmpdir(), "dswe-repo-"));
	mkdirSync(join(root, "SceneX"), { recursive: true });
	writeFileSync(join(root, "SceneX", "project.json"), JSON.stringify({ title: "Fengling", type: "Scene" }), "utf8");
	try {
		const meta = readProjectMeta(join(root, "SceneX"));
		assert.equal(meta.type, "scene");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("readProjectMeta returns null for malformed projects", () => {
	const root = makeRepo();
	try {
		assert.equal(readProjectMeta(join(root, "broken")), null);
		assert.equal(readProjectMeta(join(root, "nope")), null);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("store lists, filters and finds", () => {
	const root = makeRepo();
	try {
		const store = new WallpaperStore([{ name: "test", kind: "custom", path: root }], { installRoot: root });
		assert.equal(store.count, 2);
		const all = store.list({ limit: 0 });
		assert.equal(all.total, 2);
		const scenes = store.list({ type: "scene" });
		assert.equal(scenes.total, 1);
		assert.equal(scenes.items[0].title, "Aurora");
		const q = store.list({ query: "rain" });
		assert.equal(q.total, 1);
		assert.equal(q.items[0].type, "video");
		const found = store.find(join(root, "sceneA"));
		assert.equal(found.title, "Aurora");
		assert.equal(store.find(join(root, "nope")), null);
		assert.equal(store.installRoot, root);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
