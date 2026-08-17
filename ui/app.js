"use strict";

const API = "/dsh-wallpaper-engine/api";

const state = {
	settings: { enabled: true, wallpaperPath: "", tint: 60 },
	selectedPath: "",
	wallpapers: [],
	searchTimer: null
};

const $ = (id) => document.getElementById(id);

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
}

function applyToControls() {
	$("enabled").checked = state.settings.enabled;
	$("tint").value = state.settings.tint;
	$("tintValue").textContent = String(state.settings.tint);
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
	grid.textContent = "";
	if (state.wallpapers.length === 0) {
		const empty = document.createElement("div");
		empty.className = "empty";
		empty.textContent = "No wallpapers found.";
		grid.appendChild(empty);
		return;
	}
	for (const item of state.wallpapers) {
		const card = document.createElement("div");
		card.className = "card";
		card.dataset.path = item.dir ?? "";
		card.tabIndex = 0;

		const img = document.createElement("img");
		img.loading = "lazy";
		img.alt = item.title;
		if (item.previewUrl) img.src = item.previewUrl;
		card.appendChild(img);

		const type = document.createElement("span");
		type.className = "type";
		type.textContent = item.type;
		card.appendChild(type);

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
}

async function loadWallpapers() {
	const q = encodeURIComponent($("search").value.trim());
	const type = $("type").value;
	const url = `${API}/wallpapers?limit=0${q ? `&q=${q}` : ""}${type !== "all" ? `&type=${type}` : ""}`;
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
		if (status.installRoot) parts.push(`Wallpaper Engine: found`);
		else parts.push(`Wallpaper Engine: not found`);
		if (Number.isFinite(status.wallpaperCount)) parts.push(`${status.wallpaperCount} wallpapers`);
		$("status").textContent = parts.join(" · ");
	} catch {
		$("status").textContent = "API unavailable";
	}
}

async function loadSettings() {
	try {
		const data = await getJson(`${API}/settings`);
		state.settings = { enabled: true, wallpaperPath: "", tint: 60, ...data.settings };
	} catch {
		/* keep defaults */
	}
	applyToControls();
}

function init() {
	$("enabled").addEventListener("change", () => {
		writeSettings({ enabled: $("enabled").checked });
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

	void loadStatus();
	void loadSettings().then(loadWallpapers);
}

document.addEventListener("DOMContentLoaded", init);
