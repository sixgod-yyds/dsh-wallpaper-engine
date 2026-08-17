// Standalone diagnostic harness: serves the real WE store + panel on a plain
// http port so the panel can be inspected in a normal browser (preview pane),
// isolated from DSH's webview/iframe embedding.
import http from "node:http";
import { registerWallpaperServer } from "../lib/server.js";
import { WallpaperStore } from "../lib/wallpaper-store.js";
import { resolveWePaths } from "../lib/we-paths.js";

const paths = resolveWePaths({});
const store = new WallpaperStore(paths.repositories, {
	installRoot: paths.installRoot,
	available: paths.available
});

let handler;
const fakeCtx = {
	effect: (cb) => cb(),
	webServer: {
		register: (route) => {
			handler = route.handler;
			return () => {};
		}
	}
};
registerWallpaperServer(fakeCtx, {
	store,
	getSettings: () => ({ get: () => ({}), update: async (v) => v }),
	getSettingsProvider: () => null,
	config: {}
});

const TEST_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>DSWE panel standalone</title>
<style>
	body { margin: 0; background: #0b0d12; font-family: system-ui, sans-serif; }
	#panel {
		position: fixed; right: 22px; bottom: 84px; z-index: 2147483001;
		width: 470px; height: min(68vh, 620px);
		border: 1px solid #ffffff33; border-radius: 14px; background: #0e1015;
		box-shadow: 0 12px 40px #0009; visibility: visible; opacity: 1;
	}
	label { color: #9aa0ad; font-size: 12px; margin: 12px; display: block; }
</style>
</head>
<body>
<label>Same injection as DSH: fixed iframe pointing at /dsh-wallpaper-engine/ui/</label>
<iframe id="panel" title="panel" src="/dsh-wallpaper-engine/ui/"></iframe>
</body>
</html>`;

const server = http.createServer((req, res) => {
	if (req.url === "/" || req.url === "/index.html") {
		res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
		res.end(TEST_HTML);
		return;
	}
	if (req.url?.startsWith("/dsh-wallpaper-engine")) {
		handler(req, res);
		return;
	}
	res.writeHead(404);
	res.end();
});

const PORT = 8931;
server.listen(PORT, "127.0.0.1", () => {
	console.log(`standalone panel on http://127.0.0.1:${PORT}`);
	console.log(`wallpapers: ${store.count}, install root: ${store.installRoot}`);
});
