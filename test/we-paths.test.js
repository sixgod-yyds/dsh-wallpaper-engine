import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { deriveWorkshopRoot, discoverWeInstall, parseInstallDir, readWeConfig, resolveRepositories, resolveWePaths } from "../lib/we-paths.js";
import { resolve } from "node:path";

const WE_APPID = "431960";

test("parseInstallDir reads the ?installdirectory key", () => {
	assert.equal(parseInstallDir({ "?installdirectory": "D:/Steam/steamapps/common/wallpaper_engine" }), "D:/Steam/steamapps/common/wallpaper_engine");
	assert.equal(parseInstallDir({}), null);
	assert.equal(parseInstallDir(null), null);
	assert.equal(parseInstallDir({ "?installdirectory": 42 }), null);
});

test("deriveWorkshopRoot climbs to the library", () => {
	const root = join("D:", "Steam", "steamapps", "common", "wallpaper_engine");
	assert.equal(deriveWorkshopRoot(root, WE_APPID), join("D:", "Steam", "steamapps", "workshop", "content", WE_APPID));
	assert.equal(deriveWorkshopRoot(root, "999999"), join("D:", "Steam", "steamapps", "workshop", "content", "999999"));
});

test("resolveRepositories always returns a stable shape", () => {
	const we = join("D:", "Steam", "steamapps", "common", "wallpaper_engine");
	const repos = resolveRepositories(we, { customDirs: ["Z:/custom"] });
	const names = repos.map((r) => r.name);
	assert.deepEqual(names, ["workshop", "myprojects", "defaultprojects", "custom"]);
	assert.equal(repos[0].kind, "workshop");
	assert.equal(repos[3].path, resolve("Z:/custom"));
});

test("resolveRepositories with no WE root keeps custom dirs", () => {
	const repos = resolveRepositories(null, { customDirs: ["Z:/a", "Z:/b"] });
	assert.deepEqual(repos.map((r) => r.name), ["custom", "custom"]);
});

test("discoverWeInstall falls back to defaults when config.json is absent", () => {
	const result = discoverWeInstall(null);
	// Either found one of the default roots, or reported none — but never throws.
	assert.ok(result.source === null || result.source === "default");
	if (result.root !== null) {
		assert.ok(result.root.length > 0);
	}
});

test("readWeConfig parses a real document", () => {
	const dir = mkdtempSync(join(tmpdir(), "dswe-test-"));
	const configPath = join(dir, "config.json");
	writeFileSync(configPath, JSON.stringify({ "?installdirectory": "D:/fake/we" }), "utf8");
	assert.equal(readWeConfig(configPath)?.["?installdirectory"], "D:/fake/we");
	rmSync(dir, { recursive: true, force: true });
});

test("readWeConfig tolerates missing/invalid files", () => {
	assert.equal(readWeConfig("Z:/definitely/not/here.json"), null);
	const dir = mkdtempSync(join(tmpdir(), "dswe-test-"));
	const bad = join(dir, "bad.json");
	writeFileSync(bad, "not json", "utf8");
	assert.equal(readWeConfig(bad), null);
	rmSync(dir, { recursive: true, force: true });
});

test("resolveWePaths tolerates a non-existent explicit config path", () => {
	const result = resolveWePaths({ configPath: "Z:/nope/config.json" });
	assert.ok(Array.isArray(result.repositories));
	assert.ok(Array.isArray(result.available));
	assert.ok(result.installRoot === null || typeof result.installRoot === "string");
});
