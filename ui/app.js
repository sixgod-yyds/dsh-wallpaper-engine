"use strict";

const API = "/dsh-wallpaper-engine/api";

const state = {
	settings: { enabled: true, wallpaperPath: "", tint: 80, backdrop: true, textColor: "#4a9eff", textDepth: 40 },
	selectedPath: "",
	wallpapers: [],
	searchTimer: null
};

const $ = (id) => document.getElementById(id);

// Load previews eagerly with a bounded concurrency queue, so the whole grid
// fills shortly after open without the scroll-triggered emptiness users saw
// with the IntersectionObserver approach. Preview bytes are served whole
// (readFileSync + end), which the DSH HTTP carrier delivers intact.
const previewQueue = [];
let previewInflight = 0;
const PREVIEW_CONCURRENCY = 8;

function enqueuePreview(img, url) {
	previewQueue.push({ img, url });
	flushPreviews();
}

function flushPreviews() {
	while (previewInflight < PREVIEW_CONCURRENCY && previewQueue.length > 0) {
		const { img, url } = previewQueue.shift();
		previewInflight += 1;
		fetch(url)
			.then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`HTTP ${res.status}`))))
			.then((blob) => {
				img.src = URL.createObjectURL(blob);
			})
			.catch(() => {
				img.dispatchEvent(new Event("error"));
			})
			.finally(() => {
				previewInflight -= 1;
				flushPreviews();
			});
	}
}

async function getJson(url, options) {
	const res = await fetch(url, options);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res.json();
}

async function writeSettings(patch) {
	state.settings = { ...state.settings, ...patch };
	await getJson(`${API}/settings`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(patch)
	});
	// Tell the parent shell (client plugin) to re-apply the skin immediately.
	try {
		parent.postMessage({ type: "dsh-wallpaper-engine:settings-changed" }, "*");
	} catch {
		/* panel may be top-level during dev */
	}
}

function applyToControls() {
	$("enabled").checked = state.settings.enabled;
	$("backdrop").checked = state.settings.backdrop;
	$("tint").value = state.settings.tint;
	$("tintValue").textContent = String(state.settings.tint);
	$("textColor").value = state.settings.textColor;
	$("textDepth").value = state.settings.textDepth;
	$("textDepthValue").textContent = String(state.settings.textDepth);
	renderSelection();
}

function renderSelection() {
	for (const card of document.querySelectorAll(".card")) {
		const path = card.dataset.path;
		card.classList.toggle("selected", state.settings.enabled && path === state.settings.wallpaperPath);
	}
}

function renderWallpapers() {
	const grid = $("grid");
	// Release preview blob URLs from the previous render before clearing, so
	// repeated search/re-filter cycles don't leak image buffers in the iframe.
	for (const img of grid.querySelectorAll("img")) {
		if (img.src.startsWith("blob:")) URL.revokeObjectURL(img.src);
	}
	grid.textContent = "";
	if (state.wallpapers.length === 0) {
		const empty = document.createElement("div");
		empty.className = "empty";
		empty.textContent = "未找到壁纸";
		grid.appendChild(empty);
		return;
	}
	for (const item of state.wallpapers) {
		const card = document.createElement("div");
		card.className = "card";
		card.dataset.path = item.dir ?? "";
		card.tabIndex = 0;

		const thumb = document.createElement("div");
		thumb.className = "thumb";

		const img = document.createElement("img");
		img.alt = item.title;
		img.onerror = () => {
			card.classList.add("broken");
			img.remove();
		};
		thumb.appendChild(img);
		card.appendChild(thumb);
		if (item.previewUrl) {
			enqueuePreview(img, item.previewUrl);
		} else {
			img.dispatchEvent(new Event("error"));
		}

		const TYPE_LABELS = { scene: "场景", video: "视频", web: "网页", application: "应用" };
		const CR_LABELS = { everyone: "全年龄", questionable: "有争议", mature: "成人" };
		const type = document.createElement("span");
		type.className = "type";
		type.textContent = TYPE_LABELS[item.type] ?? item.type;
		card.appendChild(type);

		const cr = item.contentrating;
		if (cr) {
			const badge = document.createElement("span");
			const crKey = String(cr).toLowerCase();
			badge.className = `cr cr-${crKey}`;
			badge.textContent = CR_LABELS[crKey] ?? cr;
			card.appendChild(badge);
		}

		const check = document.createElement("span");
		check.className = "check";
		check.textContent = "✓";
		card.appendChild(check);

		const title = document.createElement("div");
		title.className = "title";
		title.textContent = item.title;
		title.title = item.title;
		card.appendChild(title);

		card.addEventListener("click", () => selectWallpaper(item));
		card.addEventListener("keydown", (event) => {
			if (event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				selectWallpaper(item);
			}
		});
		grid.appendChild(card);
	}
	renderSelection();
	reportDiagnostics();
}

/** Report the iframe's real image + layout state to the host heartbeat. */
function reportDiagnostics() {
	setTimeout(() => {
		const imgs = [...document.querySelectorAll(".card img")];
		const broken = document.querySelectorAll(".card.broken").length;
		const decoded = imgs.filter((i) => i.complete && i.naturalWidth > 0).length;
		const pending = imgs.filter((i) => !i.complete).length;
		const srcCounts = imgs.reduce((acc, i) => {
			const k = i.src.startsWith("blob:") ? "blob" : i.src.startsWith("data:") ? "data" : i.src ? "http" : "empty";
			acc[k] = (acc[k] || 0) + 1;
			return acc;
		}, {});
		const probe = imgs[0];
		let probeInfo = null;
		if (probe) {
			const rect = probe.getBoundingClientRect();
			const cs = getComputedStyle(probe);
			probeInfo = {
				rectH: Math.round(rect.height),
				rectW: Math.round(rect.width),
				csDisplay: cs.display,
				csHeight: cs.height,
				csOpacity: cs.opacity,
				csVisibility: cs.visibility,
				naturalW: probe.naturalWidth,
				complete: probe.complete
			};
		}
		const grid = document.getElementById("grid");
		const firstCard = document.querySelector(".card");
		const cardInfo = firstCard ? (() => {
			const r = firstCard.getBoundingClientRect();
			return { h: Math.round(r.height), w: Math.round(r.width) };
		})() : null;
		fetch(`${API}/heartbeat?stage=${encodeURIComponent(`ui:cards=${state.wallpapers.length} decoded=${decoded} pending=${pending} broken=${broken} src=${JSON.stringify(srcCounts)} probe=${JSON.stringify(probeInfo)} card=${JSON.stringify(cardInfo)} gridClient=${grid?.clientHeight}/${grid?.scrollHeight}`)}`).catch(() => {});
	}, 2000);
}

// Re-probe when the launcher opens the panel (boot probe runs while it's closed).
window.addEventListener("message", (event) => {
	if (event.data?.type === "dsh-wallpaper-engine:opened") {
		setTimeout(reportDiagnostics, 900);
	}
});

async function loadWallpapers() {
	const q = encodeURIComponent($("search").value.trim());
	const type = $("type").value;
	const cr = $("cr").value;
	const url = `${API}/wallpapers?limit=0${q ? `&q=${q}` : ""}${type !== "all" ? `&type=${type}` : ""}${cr !== "all" ? `&cr=${cr}` : ""}`;
	try {
		const data = await getJson(url);
		// `dir` is needed by the client for skin lookup; surface it for selection.
		state.wallpapers = data.items.map((item) => ({ ...item, dir: item.dir }));
	} catch {
		state.wallpapers = [];
	}
	renderWallpapers();
}

async function selectWallpaper(item) {
	state.selectedPath = item.dir;
	try {
		await writeSettings({ enabled: true, wallpaperPath: item.dir });
		renderSelection();
	} catch {
		/* panel stays usable even if the write fails */
	}
}

async function loadStatus() {
	try {
		const status = await getJson(`${API}/status`);
		const parts = [];
		if (status.installRoot) parts.push("Wallpaper Engine: 已找到");
		else parts.push("Wallpaper Engine: 未找到");
		if (Number.isFinite(status.wallpaperCount)) parts.push(`${status.wallpaperCount} 张壁纸`);
		$("status").textContent = parts.join(" · ");
	} catch {
		$("status").textContent = "API 不可用";
	}
}

async function loadSettings() {
	try {
		const data = await getJson(`${API}/settings`);
		state.settings = { enabled: true, wallpaperPath: "", tint: 80, backdrop: true, textColor: "#4a9eff", textDepth: 40, ...data.settings };
	} catch {
		/* keep defaults */
	}
	applyToControls();
}

function init() {
	$("enabled").addEventListener("change", () => {
		writeSettings({ enabled: $("enabled").checked });
	});

	$("backdrop").addEventListener("change", () => {
		writeSettings({ backdrop: $("backdrop").checked });
	});

	$("textColor").addEventListener("input", () => {
		writeSettings({ textColor: $("textColor").value });
	});
	$("textDepth").addEventListener("input", () => {
		$("textDepthValue").textContent = $("textDepth").value;
	});
	$("textDepth").addEventListener("change", () => {
		writeSettings({ textDepth: Number($("textDepth").value) });
	});

	$("tint").addEventListener("input", () => {
		$("tintValue").textContent = $("tint").value;
	});
	$("tint").addEventListener("change", () => {
		writeSettings({ tint: Number($("tint").value) });
	});

	$("reset").addEventListener("click", async () => {
		await writeSettings({ enabled: false, wallpaperPath: "" });
		renderSelection();
	});

	$("search").addEventListener("input", () => {
		clearTimeout(state.searchTimer);
		state.searchTimer = setTimeout(loadWallpapers, 220);
	});
	$("type").addEventListener("change", loadWallpapers);
	$("cr").addEventListener("change", loadWallpapers);

	void loadStatus();
	void loadSettings().then(loadWallpapers);
}

document.addEventListener("DOMContentLoaded", init);
