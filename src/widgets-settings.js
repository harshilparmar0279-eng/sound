import { invoke } from "@tauri-apps/api/core";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

export const WIDGET_ACCENT_SWATCHES = [
  { val: "auto", label: "Neutral Gray", color: "#71717a" },
  { val: "#1d4ed8", label: "Deep Blue", color: "#1d4ed8" },
  { val: "#38bdf8", label: "Sky Blue", color: "#38bdf8" },
  { val: "#7c3aed", label: "Indigo/Purple", color: "#7c3aed" },
  { val: "#ec4899", label: "Rose/Magenta", color: "#ec4899" },
  { val: "#f87171", label: "Coral Red", color: "#f87171" },
  { val: "#ea580c", label: "Burnt Orange", color: "#ea580c" },
  { val: "#eab308", label: "Gold/Mustard", color: "#eab308" },
  { val: "#10b981", label: "Emerald Green", color: "#10b981" },
  { val: "#14b8a6", label: "Teal", color: "#14b8a6" },
];

export const CLOCK_COLOR_SWATCHES = [
  { val: "auto", label: "White/Auto", color: "#f8fafc" },
  { val: "#111113", label: "Black", color: "#111113" },
  { val: "album", label: "Album Gradient", color: "linear-gradient(135deg,#38bdf8,#ec4899)" },
  { val: "#fda4af", label: "Dusty Rose", color: "#fda4af" },
];

export const CLOCK_PALETTE_SWATCHES = [
  { val: "neutral", label: "Neutral", color: "#f4f4f5" },
  { val: "cyan-pink", label: "Cyan-Pink", color: "linear-gradient(135deg,#22d3ee,#f472b6)" },
  { val: "amber", label: "Warm Amber", color: "#fbbf24" },
  { val: "mint", label: "Mint Green", color: "#4ade80" },
  { val: "blue", label: "Sky Blue", color: "#60a5fa" },
  { val: "rose", label: "Dusty Rose", color: "#fb7185" },
];

export const CLOCK_STYLES = [
  "Signature",
  "Retro LED",
  "Sci-Fi HUD",
  "Wide",
  "Minimal",
  "Editorial Serif",
  "Outline",
  "Stacked Vertical",
  "Bold Heavy",
  "Rounded",
  "Analog Minimal",
  "Flip Clock",
  "Thin Glass",
  "Typewriter",
];

const CLOCK_LINE_DEFAULTS = {
  day: { font: "Inter", size: 100, weight: 700, italic: false, spacing: 0.25, color: "inherit", shadow: "off", offset_x: 0 },
  date: { font: "Inter", size: 100, weight: 500, italic: false, spacing: 0.08, color: "inherit", shadow: "off", offset_x: 0 },
  time: { font: "Inter", size: 100, weight: 800, italic: false, spacing: -0.02, color: "inherit", shadow: "off", offset_x: 0 },
};

const LIVE_TEXT_VALUES = [
  { label: "Time", token: "{time}" },
  { label: "Date", token: "{date}" },
  { label: "Weekday", token: "{weekday}" },
  { label: "CPU", token: "{cpu}" },
  { label: "GPU", token: "{gpu}" },
  { label: "RAM", token: "{ram}" },
  { label: "Weather", token: "{weather}" },
  { label: "Temperature", token: "{temp}" },
  { label: "City", token: "{city}" },
  { label: "Song", token: "{song}" },
  { label: "Artist", token: "{artist}" },
  { label: "Album", token: "{album}" },
];

const DEFAULT_LIQUID_CARD = {
  style: "liquid",
  tone: "dark",
  accent: "auto",
  opacity: 26,
  corners: 22,
  font: "Inter",
  text_color: "auto",
  size: 100,
};

export const WIDGET_DEFS = [
  // MUSIC (5)
  {
    id: "player",
    cat: "MUSIC",
    title: "Player",
    subtitle: "The cover, the song and its buttons on your desktop",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none"/></svg>`,
    defaults: { enabled: false, under_clock: true, look: "glass", size: 100, x: 6, y: 22 },
    hasLiquidCard: false,
  },
  {
    id: "lyrics",
    cat: "MUSIC",
    title: "Lyrics",
    subtitle: "The line being sung and the next, on your wallpaper",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M9 10h.01M13 10h.01"/></svg>`,
    defaults: { enabled: false, ...DEFAULT_LIQUID_CARD, x: 6, y: 68 },
    hasLiquidCard: true,
  },
  {
    id: "visualizer",
    cat: "MUSIC",
    title: "Visualizer",
    subtitle: "Bars that move with the music",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="6" y1="8" x2="6" y2="16"/><line x1="10" y1="5" x2="10" y2="19"/><line x1="14" y1="7" x2="14" y2="17"/><line x1="18" y1="9" x2="18" y2="15"/></svg>`,
    defaults: { enabled: false, vis_style: "bars", vis_color: "album", design: "card", ...DEFAULT_LIQUID_CARD, x: 34, y: 72 },
    hasLiquidCard: true,
  },
  {
    id: "listening_stats",
    cat: "MUSIC",
    title: "Listening Stats",
    subtitle: "How long you listened this week, and what you played most",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>`,
    defaults: { enabled: false, period: "week", design: "week", ...DEFAULT_LIQUID_CARD, x: 68, y: 52 },
    hasLiquidCard: true,
  },
  {
    id: "record_shelf",
    cat: "MUSIC",
    title: "Record Shelf",
    subtitle: "The albums you played last, as records on a shelf",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>`,
    defaults: { enabled: false, count: 6, ...DEFAULT_LIQUID_CARD, x: 34, y: 10 },
    hasLiquidCard: true,
  },
  // INFO (9)
  {
    id: "clock",
    cat: "INFO",
    title: "Clock",
    subtitle: "The day, the date and the time on your wallpaper",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
    defaults: {
      enabled: false,
      show_date: true,
      battery: false,
      show_time: true,
      color: "auto",
      custom_color: "#ffffff",
      glow: true,
      clock_opacity: "solid",
      size: 100,
      style: "Signature",
      palette: "neutral",
      seconds: "auto",
      ampm: "auto",
      date_capsule: "off",
      background: "none",
      alignment: "center",
      main_line: "day",
      line_order: "main_first",
      edit_line: "day",
      lines: CLOCK_LINE_DEFAULTS,
      x: 34,
      y: 8,
    },
    hasLiquidCard: false,
  },
  {
    id: "system",
    cat: "INFO",
    title: "System",
    subtitle: "How busy the processor, the graphics card, the memory and the network are",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5"/><line x1="9" y1="2" x2="9" y2="6"/><line x1="15" y1="2" x2="15" y2="6"/><line x1="9" y1="18" x2="9" y2="22"/><line x1="15" y1="18" x2="15" y2="22"/><line x1="2" y1="9" x2="6" y2="9"/><line x1="2" y1="15" x2="6" y2="15"/><line x1="18" y1="9" x2="22" y2="9"/><line x1="18" y1="15" x2="22" y2="15"/></svg>`,
    defaults: { enabled: false, design: "graphs", ...DEFAULT_LIQUID_CARD, x: 74, y: 6 },
    hasLiquidCard: true,
  },
  {
    id: "forecast",
    cat: "INFO",
    title: "Forecast",
    subtitle: "The weather where you are and the next hours",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="9" r="3.5"/><path d="M17 18H8a4 4 0 0 1-.4-7.98A5 5 0 0 1 17.4 11a3.5 3.5 0 0 1-.4 7Z"/></svg>`,
    defaults: { enabled: false, design: "hours", ...DEFAULT_LIQUID_CARD, x: 74, y: 26 },
    hasLiquidCard: true,
  },
  {
    id: "calendar",
    cat: "INFO",
    title: "Calendar",
    subtitle: "This month, with today marked",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><line x1="16" y1="3" x2="16" y2="7"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    defaults: { enabled: false, week_starts: "region", design: "month", ...DEFAULT_LIQUID_CARD, x: 74, y: 48 },
    hasLiquidCard: true,
  },
  {
    id: "notes",
    cat: "INFO",
    title: "Notes",
    subtitle: "The island's note and tasks on your wallpaper",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="9" y1="7" x2="20" y2="7"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="17" x2="20" y2="17"/><circle cx="5" cy="7" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="17" r="1"/></svg>`,
    defaults: { enabled: false, design: "note_tasks", ...DEFAULT_LIQUID_CARD, x: 52, y: 10 },
    hasLiquidCard: true,
  },
  {
    id: "timer",
    cat: "INFO",
    title: "Timer",
    subtitle: "The island's timer counting down on your wallpaper",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><line x1="12" y1="13" x2="12" y2="9"/><line x1="9" y1="3" x2="15" y2="3"/></svg>`,
    defaults: { enabled: false, design: "bar", minutes: 5, ...DEFAULT_LIQUID_CARD, x: 52, y: 36 },
    hasLiquidCard: true,
  },
  {
    id: "wireless_battery",
    cat: "INFO",
    title: "Wireless Battery",
    subtitle: "The charge of your headphones, mouse and more — over Bluetooth or USB",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/></svg>`,
    defaults: { enabled: false, only_connected: true, design: "list", ...DEFAULT_LIQUID_CARD, x: 52, y: 60 },
    hasLiquidCard: true,
  },
  {
    id: "live_text",
    cat: "INFO",
    title: "Live Text",
    subtitle: "Your own words, with the time, the song or the weather in them",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><text x="3.5" y="16.5" font-size="12" font-weight="700" fill="currentColor" stroke="none">AA</text></svg>`,
    defaults: {
      enabled: false,
      text: "{song} — {artist}\n{city} · {temp} · {weather}",
      align: "left",
      weight: "semibold",
      shadow: true,
      ...DEFAULT_LIQUID_CARD,
      x: 34,
      y: 44,
    },
    hasLiquidCard: true,
  },
  {
    id: "app_launcher",
    cat: "INFO",
    title: "App Launcher",
    subtitle: "The apps, files, folders and sites you pick, a click away",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>`,
    defaults: {
      enabled: false,
      apps: [],
      design: "4",
      columns: 4,
      names: true,
      title: "",
      ...DEFAULT_LIQUID_CARD,
      x: 32,
      y: 80,
    },
    hasLiquidCard: true,
  },
  // DESKTOP EFFECTS (2)
  {
    id: "weather",
    cat: "DESKTOP EFFECTS",
    title: "Weather",
    subtitle: "Snow, rain, leaves or petals on your wallpaper or over your windows",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 15H7a4 4 0 0 1-.4-7.98A5 5 0 0 1 17.4 8a3.5 3.5 0 0 1 .6 7Z"/><line x1="9" y1="18" x2="8" y2="21"/><line x1="13" y1="18" x2="12" y2="21"/><line x1="17" y1="18" x2="16" y2="21"/></svg>`,
    defaults: { enabled: false, mode: "wallpaper", effect: "weather", amount: "medium" },
    hasLiquidCard: false,
  },
  {
    id: "parallax",
    cat: "DESKTOP EFFECTS",
    title: "Parallax",
    subtitle: "The wallpaper moves a little as the pointer does",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 4 7 17 2.5-6.5L20 12 4 4z"/></svg>`,
    defaults: { enabled: false, amount: 50 },
    hasLiquidCard: false,
  },
];

let activeWidgetId = null;
let appStateRef = null;
let onLocalConfigUpdatedRef = null;
let navigateToTabRef = null;
let cachedDesktopWallpaper = null;
let selectedLauncherIdx = -1;
let weatherPreviewAnim = null;

export function getWidgetConfig(config, id) {
  const def = WIDGET_DEFS.find((w) => w.id === id);
  const raw = (config?.widgets && config.widgets[id]) || {};
  return { ...(def?.defaults || {}), ...raw };
}

async function patchRoot(patch) {
  if (!appStateRef) return;
  Object.assign(appStateRef.config, patch);
  onLocalConfigUpdatedRef?.();
  if (isTauri) {
    try {
      const updated = await invoke("save_island_settings", { patch });
      if (updated && typeof updated === "object") {
        appStateRef.config = { ...appStateRef.config, ...updated };
        onLocalConfigUpdatedRef?.();
      }
    } catch (err) {
      console.error("Failed to save root patch:", err);
    }
  }
}

async function patchWidget(id, patch) {
  if (!appStateRef) return;
  if (!appStateRef.config.widgets || typeof appStateRef.config.widgets !== "object") {
    appStateRef.config.widgets = {};
  }
  const merged = { ...getWidgetConfig(appStateRef.config, id), ...patch };
  appStateRef.config.widgets[id] = merged;

  if (id === "clock" && "enabled" in patch) {
    appStateRef.config.desktop_clock_enabled = Boolean(patch.enabled);
  }
  if (id === "player" && "enabled" in patch) {
    appStateRef.config.desktop_player_enabled = Boolean(patch.enabled);
  }
  if (id === "parallax" && "enabled" in patch) {
    appStateRef.config.desktop_mouse_parallax = Boolean(patch.enabled);
  }

  onLocalConfigUpdatedRef?.();

  if (isTauri) {
    try {
      const updated = await invoke("save_island_settings", {
        patch: { widgets: { [id]: patch } },
      });
      if (updated && typeof updated === "object") {
        appStateRef.config = { ...appStateRef.config, ...updated };
        onLocalConfigUpdatedRef?.();
      }
    } catch (err) {
      console.error("Failed to save widget patch:", err);
    }
  }
}

function renderHub(config) {
  const hub = document.getElementById("widgetsHubView");
  if (!hub) return;

  const cats = ["MUSIC", "INFO", "DESKTOP EFFECTS"];
  const snapOn = config.widgets_snap_to_grid !== false;
  hub.innerHTML =
    cats
      .map((cat) => {
        const items = WIDGET_DEFS.filter((w) => w.cat === cat);
        return `
        <div class="settings-group">
          <div class="settings-section-label">${cat}</div>
          <div class="widgets-hub-grid">
            ${items
              .map((w) => {
                const wc = getWidgetConfig(config, w.id);
                const isOn = Boolean(wc.enabled);
                return `
                <button class="widget-hub-card" data-open-widget="${w.id}" type="button">
                  <span class="widget-hub-left">
                    <span class="widget-hub-ico ${isOn ? "is-on" : ""}">${w.icon}</span>
                    <span class="widget-hub-meta">
                      <span class="widget-hub-title">${w.title}</span>
                      <span class="widget-hub-status ${isOn ? "is-on" : ""}">${isOn ? "On" : "Off"}</span>
                    </span>
                  </span>
                  <svg class="nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>`;
              })
              .join("")}
          </div>
        </div>`;
      })
      .join("") +
    `
    <div class="settings-group">
      <div class="settings-section-label">ARRANGE</div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-text">
            <span class="settings-title">Snap to Grid</span>
            <span class="settings-subtitle">In Move..., a card's corner lands on a 24-point grid.</span>
          </div>
          <button class="ios-switch ${snapOn ? "is-on" : ""}" id="widgetsSnapGridSwitch" type="button" role="switch" aria-checked="${snapOn}">
            <span class="ios-switch-thumb"></span>
          </button>
        </div>
      </div>
    </div>`;

  hub.querySelectorAll("[data-open-widget]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeWidgetId = btn.dataset.openWidget;
      renderWidgetsSettings(appStateRef.config);
    });
  });

  document.getElementById("widgetsSnapGridSwitch")?.addEventListener("click", () => {
    patchRoot({ widgets_snap_to_grid: !(appStateRef.config.widgets_snap_to_grid !== false) });
  });
}

function renderLiquidCardControls(def, wc, grouped = false) {
  if (!def.hasLiquidCard) return "";
  const inner = `
        <div class="settings-row">
          <div class="settings-row-left">
            <span class="settings-icon-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="4" width="16" height="16" rx="4"/></svg>
            </span>
            <div class="settings-text">
              <span class="settings-title">Style</span>
              <span class="settings-subtitle">The wallpaper behind it, softly blurred and bent at the edge, with a bright rim</span>
            </div>
          </div>
          <select class="dark-select" data-w-select="style">
            ${["liquid", "frosted", "solid", "clear"]
              .map((s) => `<option value="${s}" ${wc.style === s ? "selected" : ""}>${s[0].toUpperCase() + s.slice(1)}</option>`)
              .join("")}
          </select>
        </div>

        <div class="settings-row">
          <div class="settings-row-left">
            <span class="settings-icon-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none"/></svg>
            </span>
            <div class="settings-text">
              <span class="settings-title">Tone</span>
              <span class="settings-subtitle">Auto is light or dark by the wallpaper behind each card.</span>
            </div>
          </div>
          <div class="seg-control">
            ${["dark", "light", "auto"]
              .map((t) => `<button class="seg-btn ${wc.tone === t ? "active" : ""}" data-w-seg="tone" data-val="${t}" type="button">${t[0].toUpperCase() + t.slice(1)}</button>`)
              .join("")}
          </div>
        </div>

        <div class="settings-row col">
          <div class="settings-row-head">
            <span class="settings-title">Accent</span>
          </div>
          <div class="widget-swatches-row">
            ${WIDGET_ACCENT_SWATCHES.map(
              (s) => `<button class="widget-swatch ${wc.accent === s.val ? "selected" : ""}" data-w-swatch="${s.val}" style="background:${s.color};" title="${s.label}" type="button"></button>`
            ).join("")}
          </div>
        </div>

        <div class="settings-row col">
          <div class="settings-row-head">
            <span class="settings-title">Opacity</span>
            <span class="slider-value-text">${wc.opacity}%</span>
          </div>
          <div class="slider-wrap">
            <input class="blue-range" data-w-range="opacity" type="range" min="0" max="100" step="1" value="${wc.opacity}" />
          </div>
        </div>

        <div class="settings-row col">
          <div class="settings-row-head">
            <span class="settings-title">Corners</span>
            <span class="slider-value-text">${wc.corners}</span>
          </div>
          <div class="slider-wrap">
            <input class="blue-range" data-w-range="corners" type="range" min="0" max="40" step="1" value="${wc.corners}" />
          </div>
        </div>

        <div class="settings-row">
          <span class="settings-title">Font</span>
          <select class="dark-select" data-w-select="font">
            ${["Inter", "SF Pro Display", "Segoe UI", "JetBrains Mono", "Georgia"]
              .map((f) => `<option value="${f}" ${wc.font === f ? "selected" : ""}>${f}</option>`)
              .join("")}
          </select>
        </div>

        <div class="settings-row">
          <span class="settings-title">Text Color</span>
          <div class="seg-control">
            ${["auto", "white", "black", "accent"]
              .map((c) => `<button class="seg-btn ${wc.text_color === c ? "active" : ""}" data-w-seg="text_color" data-val="${c}" type="button">${c[0].toUpperCase() + c.slice(1)}</button>`)
              .join("")}
          </div>
        </div>

        <div class="settings-row col">
          <div class="settings-row-head">
            <span class="settings-title">Size</span>
            <span class="slider-value-text">${wc.size}%</span>
          </div>
          <div class="slider-wrap">
            <input class="blue-range" data-w-range="size" type="range" min="50" max="150" step="5" value="${wc.size}" />
          </div>
        </div>

        <div class="settings-row">
          <span class="settings-title">Position</span>
          <button class="subtle-action-btn" id="widgetMoveBtn" type="button">Move...</button>
        </div>`;

  if (grouped) return inner;
  return `
    <div class="settings-group">
      <div class="settings-section-label">${def.title}</div>
      <div class="settings-card">${inner}</div>
    </div>`;
}

function renderSpecificControls(def, wc, rootConfig) {
  switch (def.id) {
    case "player":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Player</div>
          <div class="widget-player-preview-box">
            <div class="widget-pp-wall" ${cachedDesktopWallpaper ? `style="background-image:url('${cachedDesktopWallpaper}')"` : ""}></div>
            <div class="widget-pp-card look-${wc.look}" style="transform:scale(${Math.min(1.15, Math.max(0.65, (wc.size || 100) / 100))});">
              <div class="widget-pp-art"></div>
              <div class="widget-pp-meta">
                <strong>Golden Hour</strong>
                <span>Nova Lane</span>
              </div>
              <div class="widget-pp-btns">⏮ ⏸ ⏭</div>
            </div>
          </div>
          <div class="settings-card">
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Under the Clock</span>
                <span class="settings-subtitle">Goes wherever the clock goes</span>
              </div>
              <button class="ios-switch ${wc.under_clock ? "is-on" : ""}" data-w-toggle="under_clock" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            <div class="settings-row">
              <span class="settings-title">Position</span>
              <button class="subtle-action-btn" id="widgetMoveBtn" type="button">Move...</button>
            </div>
            <div class="settings-row">
              <span class="settings-title">Look</span>
              <div class="seg-control">
                ${["glass", "black", "clear"]
                  .map((l) => `<button class="seg-btn ${wc.look === l ? "active" : ""}" data-w-seg="look" data-val="${l}" type="button">${l[0].toUpperCase() + l.slice(1)}</button>`)
                  .join("")}
              </div>
            </div>
            <div class="settings-row col">
              <div class="settings-row-head">
                <span class="settings-title">Size</span>
                <span class="slider-value-text">${wc.size}%</span>
              </div>
              <div class="slider-wrap">
                <input class="blue-range" data-w-range="size" type="range" min="60" max="140" step="5" value="${wc.size}" />
              </div>
            </div>
          </div>
          <p class="settings-caption">Above the icons, so its buttons work. It steps aside while nothing plays, while a window fills the screen, and while the album or the lyrics are on the desktop.</p>
        </div>`;

    case "lyrics":
      return `
        ${renderLiquidCardControls(def, wc, false)}
        <p class="settings-caption">The words of the song playing, line by line, as synced lyrics find them. Each word lights as it's sung; lyrics without timing light a whole line at once.</p>`;

    case "visualizer":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Visualizer</div>
          <div class="settings-card">
            <div class="settings-row">
              <span class="settings-title">Style</span>
              <div class="seg-control">
                ${["bars", "mirror", "peaks"]
                  .map((s) => `<button class="seg-btn ${wc.vis_style === s ? "active" : ""}" data-w-seg="vis_style" data-val="${s}" type="button">${s[0].toUpperCase() + s.slice(1)}</button>`)
                  .join("")}
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Color</span>
              <div class="seg-control">
                ${["white", "album"]
                  .map((c) => `<button class="seg-btn ${wc.vis_color === c ? "active" : ""}" data-w-seg="vis_color" data-val="${c}" type="button">${c[0].toUpperCase() + c.slice(1)}</button>`)
                  .join("")}
              </div>
            </div>
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid">
                <button class="widget-design-card ${wc.design === "card" ? "selected" : ""}" data-w-seg="design" data-val="card" type="button">
                  <div class="wd-preview wd-vis-card"><span></span><span></span><span></span><span></span></div>
                  <strong>Card</strong>
                  <small>Medium</small>
                </button>
                <button class="widget-design-card ${wc.design === "bars_only" ? "selected" : ""}" data-w-seg="design" data-val="bars_only" type="button">
                  <div class="wd-preview wd-vis-bars"><span></span><span></span><span></span><span></span></div>
                  <strong>Bars Only</strong>
                  <small>Medium</small>
                </button>
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
          <p class="settings-caption">The music playing as bars, from the sound Beat Glow hears. It moves only while music plays and the desktop can be seen.</p>
        </div>`;

    case "listening_stats":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Listening Stats</div>
          <div class="settings-card">
            <div class="settings-row">
              <span class="settings-title">Period</span>
              <div class="seg-control">
                ${["week", "month"]
                  .map((p) => `<button class="seg-btn ${wc.period === p ? "active" : ""}" data-w-seg="period" data-val="${p}" type="button">${p[0].toUpperCase() + p.slice(1)}</button>`)
                  .join("")}
              </div>
            </div>
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid">
                <button class="widget-design-card ${wc.design === "week" ? "selected" : ""}" data-w-seg="design" data-val="week" type="button">
                  <div class="wd-preview">🎧 4h 8min • 65 plays</div>
                  <strong>Week</strong>
                  <small>Large</small>
                </button>
                <button class="widget-design-card ${wc.design === "compact" ? "selected" : ""}" data-w-seg="design" data-val="compact" type="button">
                  <div class="wd-preview">🎧 This Week</div>
                  <strong>Compact</strong>
                  <small>Small</small>
                </button>
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
        </div>`;

    case "record_shelf":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Record Shelf</div>
          <div class="settings-card">
            <div class="settings-row">
              <span class="settings-title">Records</span>
              <div class="seg-control">
                ${[4, 6, 8]
                  .map((n) => `<button class="seg-btn ${Number(wc.count) === n ? "active" : ""}" data-w-num="count" data-val="${n}" type="button">${n}</button>`)
                  .join("")}
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
          <p class="settings-caption">The albums you played last, newest first, standing on a shelf with their covers. An album joins once you've heard 30 seconds of it.</p>
        </div>`;

    case "clock": {
      const now = new Date();
      const dayText = now.toLocaleDateString(undefined, { weekday: "long" }).toUpperCase().split("").join(" ");
      const dateText = now.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }).toUpperCase();
      const timeText = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const clockColor = wc.color === "custom" ? (wc.custom_color || "#ffffff") : wc.color === "#111113" ? "#111113" : wc.color === "#fda4af" ? "#fda4af" : "#ffffff";
      const linesMap = { ...CLOCK_LINE_DEFAULTS, ...(wc.lines || {}) };
      const editKey = wc.edit_line || "day";
      const editLine = { ...CLOCK_LINE_DEFAULTS[editKey], ...(linesMap[editKey] || {}) };
      const lineStyle = (k) => {
        const l = { ...CLOCK_LINE_DEFAULTS[k], ...(linesMap[k] || {}) };
        const sh = l.shadow === "strong" ? "0 4px 18px rgba(0,0,0,0.85)" : l.shadow === "soft" ? "0 2px 10px rgba(0,0,0,0.5)" : "none";
        const col = l.color && l.color !== "inherit" ? `color:${l.color};` : "";
        return `font-family:${l.font};font-weight:${l.weight};font-style:${l.italic ? "italic" : "normal"};letter-spacing:${l.spacing}em;text-shadow:${sh};transform:translateX(${l.offset_x * 0.4}px) scale(${l.size / 100});${col}`;
      };

      return `
        <div class="settings-group">
          <div class="settings-section-label">Clock</div>
          <div class="settings-card">
            <div class="widget-clock-preview-box">
              <div class="widget-pp-wall" ${cachedDesktopWallpaper ? `style="background-image:url('${cachedDesktopWallpaper}')"` : ""}></div>
              <div class="widget-cp-content align-${wc.alignment || "center"} bg-${wc.background || "none"} ${wc.glow ? "has-glow" : ""} ${wc.clock_opacity === "transparent" ? "is-trans" : ""}" style="color:${clockColor};transform:scale(${Math.min(1.15, Math.max(0.6, (wc.size || 100) / 100))});">
                ${wc.show_date && wc.date_capsule === "above" ? `<div class="wcp-capsule">${dateText}${wc.battery ? " • 86%" : ""}</div>` : ""}
                <div class="wcp-day" style="${lineStyle("day")}">${dayText}</div>
                ${wc.show_date && wc.date_capsule === "off" ? `<div class="wcp-date" style="${lineStyle("date")}">${dateText}${wc.battery ? " • 86%" : ""}</div>` : ""}
                ${wc.show_time ? `<div class="wcp-time" style="${lineStyle("time")}">${timeText}</div>` : ""}
                ${wc.show_date && wc.date_capsule === "below" ? `<div class="wcp-capsule">${dateText}${wc.battery ? " • 86%" : ""}</div>` : ""}
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Position</span>
              <button class="subtle-action-btn" id="widgetMoveBtn" type="button">Move...</button>
            </div>
            <div class="settings-row">
              <span class="settings-title">Show Date</span>
              <button class="ios-switch ${wc.show_date ? "is-on" : ""}" data-w-toggle="show_date" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Battery</span>
                <span class="settings-subtitle">The PC's charge after the date</span>
              </div>
              <button class="ios-switch ${wc.battery ? "is-on" : ""}" data-w-toggle="battery" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            <div class="settings-row">
              <span class="settings-title">Show Time</span>
              <button class="ios-switch ${wc.show_time ? "is-on" : ""}" data-w-toggle="show_time" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            <div class="settings-row col">
              <span class="settings-title">Color</span>
              <div class="widget-swatches-row">
                ${CLOCK_COLOR_SWATCHES.map(
                  (s) => `<button class="widget-swatch ${wc.color === s.val ? "selected" : ""}" data-w-seg="color" data-val="${s.val}" style="background:${s.color};" title="${s.label}" type="button"></button>`
                ).join("")}
                <input class="widget-color-picker ${wc.color === "custom" ? "selected" : ""}" id="clockCustomColor" type="color" value="${wc.custom_color || "#ffffff"}" title="Custom Color" />
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Glow</span>
                <span class="settings-subtitle">A soft light around the letters</span>
              </div>
              <button class="ios-switch ${wc.glow ? "is-on" : ""}" data-w-toggle="glow" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            <div class="settings-row">
              <span class="settings-title">Opacity</span>
              <div class="seg-control">
                ${["solid", "transparent"].map((o) => `<button class="seg-btn ${wc.clock_opacity === o ? "active" : ""}" data-w-seg="clock_opacity" data-val="${o}" type="button">${o[0].toUpperCase() + o.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row col">
              <div class="settings-row-head">
                <span class="settings-title">Size</span>
                <span class="slider-value-text">${wc.size}%</span>
              </div>
              <div class="slider-wrap">
                <input class="blue-range" data-w-range="size" type="range" min="50" max="150" step="5" value="${wc.size}" />
              </div>
            </div>
          </div>
          <p class="settings-caption">On your wallpaper, under the icons. It steps aside while the album or the lyrics are on the desktop, and stays over Live. The time is 12- or 24-hour as Windows' region settings say.</p>
        </div>

        <div class="settings-group">
          <div class="settings-section-label">Style</div>
          <div class="settings-card">
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Style</span>
                <span class="settings-subtitle">Signature, or one of thirteen clocks</span>
              </div>
              <select class="dark-select" data-w-select="style">
                ${CLOCK_STYLES.map((s) => `<option value="${s}" ${wc.style === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </div>
            <div class="settings-row col">
              <span class="settings-title">Palette</span>
              <div class="widget-swatches-row">
                ${CLOCK_PALETTE_SWATCHES.map(
                  (p) => `<button class="widget-swatch ${wc.palette === p.val ? "selected" : ""}" data-w-seg="palette" data-val="${p.val}" style="background:${p.color};" title="${p.label}" type="button"></button>`
                ).join("")}
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Seconds</span>
                <span class="settings-subtitle">Auto shows them in Retro LED, Sci-Fi HUD and Wide, on mains power</span>
              </div>
              <div class="seg-control">
                ${["auto", "always", "never"].map((s) => `<button class="seg-btn ${wc.seconds === s ? "active" : ""}" data-w-seg="seconds" data-val="${s}" type="button">${s[0].toUpperCase() + s.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">AM/PM</span>
                <span class="settings-subtitle">This style shows it only when On</span>
              </div>
              <div class="seg-control">
                ${["auto", "on", "off"].map((a) => `<button class="seg-btn ${wc.ampm === a ? "active" : ""}" data-w-seg="ampm" data-val="${a}" type="button">${a[0].toUpperCase() + a.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Date Capsule</span>
                <span class="settings-subtitle">The date in a small pill over or under the time</span>
              </div>
              <div class="seg-control">
                ${["off", "above", "below"].map((d) => `<button class="seg-btn ${wc.date_capsule === d ? "active" : ""}" data-w-seg="date_capsule" data-val="${d}" type="button">${d[0].toUpperCase() + d.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Background</span>
                <span class="settings-subtitle">A card behind the clock</span>
              </div>
              <div class="seg-control">
                ${["none", "glass", "black"].map((b) => `<button class="seg-btn ${wc.background === b ? "active" : ""}" data-w-seg="background" data-val="${b}" type="button">${b[0].toUpperCase() + b.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Alignment</span>
              <div class="seg-control">
                ${["left", "center", "right"].map((a) => `<button class="seg-btn ${wc.alignment === a ? "active" : ""}" data-w-seg="alignment" data-val="${a}" type="button">${a[0].toUpperCase() + a.slice(1)}</button>`).join("")}
              </div>
            </div>
          </div>
        </div>

        <div class="settings-group">
          <div class="settings-section-label">Per-Line Typography</div>
          <div class="settings-card">
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Main Line</span>
                <span class="settings-subtitle">The largest of the three</span>
              </div>
              <div class="seg-control">
                ${["day", "date", "time"].map((m) => `<button class="seg-btn ${wc.main_line === m ? "active" : ""}" data-w-seg="main_line" data-val="${m}" type="button">${m[0].toUpperCase() + m.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Order</span>
              <div class="seg-control">
                ${[["main_first", "Main First"], ["main_middle", "Main Middle"], ["main_last", "Main Last"]]
                  .map(([v, l]) => `<button class="seg-btn ${wc.line_order === v ? "active" : ""}" data-w-seg="line_order" data-val="${v}" type="button">${l}</button>`)
                  .join("")}
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Edit Line</span>
              <div class="seg-control">
                ${["day", "date", "time"].map((e) => `<button class="seg-btn ${editKey === e ? "active" : ""}" data-w-seg="edit_line" data-val="${e}" type="button">${e[0].toUpperCase() + e.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Font</span>
              <select class="dark-select" data-clock-line="font">
                ${["Inter", "SF Pro Display", "Segoe UI", "JetBrains Mono", "Georgia", "Montserrat", "Oswald"]
                  .map((f) => `<option value="${f}" ${editLine.font === f ? "selected" : ""}>${f}</option>`)
                  .join("")}
              </select>
            </div>
            <div class="settings-row col">
              <div class="settings-row-head">
                <span class="settings-title">Line Size</span>
                <span class="slider-value-text">${editLine.size}%</span>
              </div>
              <div class="slider-wrap"><input class="blue-range" data-clock-line-range="size" type="range" min="50" max="200" step="5" value="${editLine.size}" /></div>
            </div>
            <div class="settings-row col">
              <div class="settings-row-head">
                <span class="settings-title">Weight</span>
                <span class="slider-value-text">${editLine.weight}</span>
              </div>
              <div class="slider-wrap"><input class="blue-range" data-clock-line-range="weight" type="range" min="100" max="900" step="100" value="${editLine.weight}" /></div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Italic</span>
              <button class="ios-switch ${editLine.italic ? "is-on" : ""}" data-clock-line-toggle="italic" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            <div class="settings-row col">
              <div class="settings-row-head">
                <span class="settings-title">Letter Spacing</span>
                <span class="slider-value-text">${Number(editLine.spacing).toFixed(2)}em</span>
              </div>
              <div class="slider-wrap"><input class="blue-range" data-clock-line-range="spacing" type="range" min="-0.05" max="0.8" step="0.01" value="${editLine.spacing}" /></div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Line Color Override</span>
              <div style="display:flex;gap:8px;align-items:center;">
                <button class="subtle-action-btn" id="clockLineInheritColor" type="button">Inherit</button>
                <input class="widget-color-picker" id="clockLineColorPicker" type="color" value="${editLine.color && editLine.color !== "inherit" ? editLine.color : "#ffffff"}" />
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Shadow</span>
              <div class="seg-control">
                ${["off", "soft", "strong"].map((s) => `<button class="seg-btn ${editLine.shadow === s ? "active" : ""}" data-clock-line-seg="shadow" data-val="${s}" type="button">${s[0].toUpperCase() + s.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row col">
              <div class="settings-row-head">
                <span class="settings-title">Move Across</span>
                <span class="slider-value-text">${editLine.offset_x}px</span>
              </div>
              <div class="slider-wrap"><input class="blue-range" data-clock-line-range="offset_x" type="range" min="-100" max="100" step="2" value="${editLine.offset_x}" /></div>
            </div>
          </div>
        </div>`;
    }

    case "system":
      return `
        <div class="settings-group">
          <div class="settings-section-label">System</div>
          <div class="settings-card">
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid">
                ${[
                  ["graphs", "Graphs", "Medium", "CPU • GPU • RAM"],
                  ["one_ring", "One Ring", "Small", "CPU 24%"],
                  ["rings", "Rings", "Medium", "CPU • GPU • RAM"],
                  ["bars", "Bars", "Medium", "Bars & Net"],
                ]
                  .map(
                    ([val, title, sz, preview]) => `
                  <button class="widget-design-card ${wc.design === val ? "selected" : ""}" data-w-seg="design" data-val="${val}" type="button">
                    <div class="wd-preview">${preview}</div>
                    <strong>${title}</strong>
                    <small>${sz}</small>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
        </div>`;

    case "forecast": {
      const hasPlace = rootConfig.weather_place && rootConfig.weather_place !== "Current Location";
      return `
        <div class="settings-group">
          <div class="settings-section-label">Forecast</div>
          <div class="settings-card">
            ${!hasPlace ? `<div class="settings-row"><span class="settings-subtitle">Weather location isn't set yet. Type your city under the Island's Weather.</span></div>` : ""}
            <button class="settings-nav-row" id="widgetNavIslandWeather" type="button">
              <span class="settings-title">Weather in the Island</span>
              <svg class="nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid cols-3">
                ${[
                  ["hours", "Hours", "Medium", "Next 6h"],
                  ["now", "Now", "Small", "24° Clear"],
                  ["days", "Days", "Large", "5-Day"],
                ]
                  .map(
                    ([val, title, sz, preview]) => `
                  <button class="widget-design-card ${wc.design === val ? "selected" : ""}" data-w-seg="design" data-val="${val}" type="button">
                    <div class="wd-preview">${preview}</div>
                    <strong>${title}</strong>
                    <small>${sz}</small>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
        </div>`;
    }

    case "calendar":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Calendar</div>
          <div class="settings-card">
            <div class="settings-row">
              <span class="settings-title">Week Starts On</span>
              <div class="seg-control">
                ${["region", "monday", "sunday"].map((w) => `<button class="seg-btn ${wc.week_starts === w ? "active" : ""}" data-w-seg="week_starts" data-val="${w}" type="button">${w[0].toUpperCase() + w.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid cols-3">
                ${[
                  ["month", "Month", "Large", "Grid"],
                  ["today", "Today", "Small", String(new Date().getDate())],
                  ["week", "Week", "Medium", "7 Days"],
                ]
                  .map(
                    ([val, title, sz, preview]) => `
                  <button class="widget-design-card ${wc.design === val ? "selected" : ""}" data-w-seg="design" data-val="${val}" type="button">
                    <div class="wd-preview">${preview}</div>
                    <strong>${title}</strong>
                    <small>${sz}</small>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
        </div>`;

    case "notes":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Notes</div>
          <div class="settings-card">
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid cols-3">
                ${[
                  ["note_tasks", "Note and Tasks", "Medium", "Note + ☑"],
                  ["tasks", "Tasks", "Medium", "☑ Tasks"],
                  ["sticky", "Sticky Note", "Medium", "Note"],
                ]
                  .map(
                    ([val, title, sz, preview]) => `
                  <button class="widget-design-card ${wc.design === val ? "selected" : ""}" data-w-seg="design" data-val="${val}" type="button">
                    <div class="wd-preview">${preview}</div>
                    <strong>${title}</strong>
                    <small>${sz}</small>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
          <p class="settings-caption">The note and the tasks you keep on the island, as they change. Write and tick them on the island.</p>
        </div>`;

    case "timer":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Timer</div>
          <div class="settings-card">
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid">
                <button class="widget-design-card ${wc.design === "bar" ? "selected" : ""}" data-w-seg="design" data-val="bar" type="button">
                  <div class="wd-preview">05:00 ▬▬▬</div>
                  <strong>Bar</strong>
                  <small>Medium</small>
                </button>
                <button class="widget-design-card ${wc.design === "ring" ? "selected" : ""}" data-w-seg="design" data-val="ring" type="button">
                  <div class="wd-preview">◯ 05:00</div>
                  <strong>Ring</strong>
                  <small>Small</small>
                </button>
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
        </div>`;

    case "wireless_battery":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Wireless Battery</div>
          <div class="settings-card">
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Only Connected</span>
                <span class="settings-subtitle">Hide the devices paired but not connected now</span>
              </div>
              <button class="ios-switch ${wc.only_connected ? "is-on" : ""}" data-w-toggle="only_connected" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid">
                <button class="widget-design-card ${wc.design === "list" ? "selected" : ""}" data-w-seg="design" data-val="list" type="button">
                  <div class="wd-preview">⚡ Devices List</div>
                  <strong>List</strong>
                  <small>Medium</small>
                </button>
                <button class="widget-design-card ${wc.design === "rings" ? "selected" : ""}" data-w-seg="design" data-val="rings" type="button">
                  <div class="wd-preview">◯ ◯ ◯ ◯</div>
                  <strong>Rings</strong>
                  <small>Small</small>
                </button>
              </div>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
        </div>`;

    case "live_text":
      return `
        <div class="settings-group">
          <div class="settings-section-label">Live Text</div>
          <div class="settings-card">
            <div class="settings-row col">
              <textarea class="dark-textarea" id="widgetLiveTextInput" placeholder="{song} — {artist}&#10;{city} · {temp} · {weather}">${(wc.text || "").replace(/</g, "&lt;")}</textarea>
              <span class="settings-subtitle" style="margin-top:8px;">Values</span>
              <div class="widget-values-pills">
                ${LIVE_TEXT_VALUES.map((v) => `<button class="widget-val-pill" data-insert-token="${v.token}" type="button">${v.label}</button>`).join("")}
              </div>
            </div>
          </div>
          <p class="settings-caption">Your words on the wallpaper, under the icons. A name in braces becomes its value and changes with it; {gputemp}, {down} and {up} work too. A line with nothing to show is left out, and {{ and }} are braces.</p>
        </div>
        <div class="settings-group">
          <div class="settings-card">
            <div class="settings-row">
              <span class="settings-title">Align</span>
              <div class="seg-control">
                ${["left", "center", "right"].map((a) => `<button class="seg-btn ${wc.align === a ? "active" : ""}" data-w-seg="align" data-val="${a}" type="button">${a[0].toUpperCase() + a.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-title">Weight</span>
              <div class="seg-control">
                ${["regular", "semibold", "bold"].map((w) => `<button class="seg-btn ${wc.weight === w ? "active" : ""}" data-w-seg="weight" data-val="${w}" type="button">${w[0].toUpperCase() + w.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Shadow</span>
                <span class="settings-subtitle">A soft shade under bare words, so they read on any wallpaper</span>
              </div>
              <button class="ios-switch ${wc.shadow ? "is-on" : ""}" data-w-toggle="shadow" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
        </div>`;

    case "app_launcher": {
      const apps = Array.isArray(wc.apps) ? wc.apps : [];
      return `
        <div class="settings-group">
          <div class="settings-section-label">Apps</div>
          <div class="settings-card" id="launcherAppsCard">
            ${
              apps.length === 0
                ? `<div class="settings-row"><span class="settings-subtitle">No apps yet. Choose them from Start's list, or add a file, a folder or a website.</span></div>`
                : apps
                    .map(
                      (a, idx) => `
                  <div class="launcher-item-row ${selectedLauncherIdx === idx ? "is-selected" : ""}" draggable="true" data-l-idx="${idx}" tabindex="0">
                    <div class="launcher-item-left">
                      <span>⋮⋮</span>
                      <strong>${a.name}</strong>
                      <span class="launcher-badge">${a.kind || "App"}</span>
                    </div>
                    <button class="subtle-action-btn danger" data-remove-app="${idx}" type="button">×</button>
                  </div>`
                    )
                    .join("")
            }
            <div class="launcher-actions-row">
              <button class="subtle-action-btn" id="launcherChooseApps" type="button">Choose Apps...</button>
              <button class="subtle-action-btn" id="launcherAddFile" type="button">Add File...</button>
              <button class="subtle-action-btn" id="launcherAddFolder" type="button">Add Folder...</button>
              <button class="subtle-action-btn" id="launcherAddSite" type="button">Add Website...</button>
            </div>
          </div>
          <p class="settings-caption">What the card opens, in its order: apps from Start, files, folders and websites. Drag one to move it, or select it and press Alt+Up or Alt+Down; Delete takes it off.</p>
        </div>
        <div class="settings-group">
          <div class="settings-section-label">Layout</div>
          <div class="settings-card">
            <div class="settings-row col">
              <span class="settings-title">Design</span>
              <div class="widget-design-grid">
                ${[
                  ["4", "4 Apps", "Small", "2×2"],
                  ["8", "8 Apps", "Medium", "4×2"],
                  ["16", "16 Apps", "Large", "4×4"],
                  ["32", "32 Apps", "Extra Large", "8×4"],
                ]
                  .map(
                    ([val, title, sz, preview]) => `
                  <button class="widget-design-card ${String(wc.design) === val ? "selected" : ""}" data-w-seg="design" data-val="${val}" type="button">
                    <div class="wd-preview">${preview}</div>
                    <strong>${title}</strong>
                    <small>${sz}</small>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
            <div class="settings-row col">
              <div class="settings-row-head">
                <span class="settings-title">Columns</span>
                <span class="slider-value-text">${wc.columns}</span>
              </div>
              <div class="slider-wrap"><input class="blue-range" data-w-range="columns" type="range" min="2" max="8" step="1" value="${wc.columns}" /></div>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Names</span>
                <span class="settings-subtitle">Each app's name under its icon, where the size leaves room</span>
              </div>
              <button class="ios-switch ${wc.names ? "is-on" : ""}" data-w-toggle="names" type="button"><span class="ios-switch-thumb"></span></button>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Title</span>
                <span class="settings-subtitle">A line over the icons; empty, none</span>
              </div>
              <input class="dark-text-input" id="launcherTitleInput" type="text" value="${(wc.title || "").replace(/"/g, "&quot;")}" placeholder="No title" />
            </div>
            ${renderLiquidCardControls(def, wc, true)}
          </div>
        </div>`;
    }

    case "weather": {
      const hasPlace = rootConfig.weather_place && rootConfig.weather_place !== "Current Location";
      return `
        <div class="widget-weather-preview-box">
          <div class="widget-pp-wall" ${cachedDesktopWallpaper ? `style="background-image:url('${cachedDesktopWallpaper}')"` : ""}></div>
          <canvas class="widget-weather-canvas" id="widgetWeatherPreviewCanvas"></canvas>
        </div>
        <div class="settings-group">
          <div class="settings-section-label">Weather</div>
          <div class="settings-card">
            <div class="settings-row">
              <span class="settings-title">Mode</span>
              <div class="seg-control">
                ${[["wallpaper", "On the Wallpaper"], ["windows", "Over Windows"]]
                  .map(([v, l]) => `<button class="seg-btn ${wc.mode === v ? "active" : ""}" data-w-seg="mode" data-val="${v}" type="button">${l}</button>`)
                  .join("")}
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">Effect</span>
                <span class="settings-subtitle">Snow when it snows where you are, rain when it rains. Nothing falls on a clear day.</span>
              </div>
              <select class="dark-select" data-w-select="effect">
                ${[["weather", "By the Weather"], ["snow", "Snow"], ["rain", "Rain"], ["leaves", "Leaves"], ["petals", "Petals"]]
                  .map(([v, l]) => `<option value="${v}" ${wc.effect === v ? "selected" : ""}>${l}</option>`)
                  .join("")}
              </select>
            </div>
            <div class="settings-row">
              <span class="settings-title">Amount</span>
              <div class="seg-control">
                ${["light", "medium", "heavy"].map((a) => `<button class="seg-btn ${wc.amount === a ? "active" : ""}" data-w-seg="amount" data-val="${a}" type="button">${a[0].toUpperCase() + a.slice(1)}</button>`).join("")}
              </div>
            </div>
            <div class="settings-row">
              <span class="settings-subtitle">It pauses on a display whose Live wallpaper has its own snow, rain, leaves or petals, and comes back when the wallpaper changes.</span>
            </div>
            ${!hasPlace ? `<div class="settings-row"><span class="settings-subtitle">Weather location isn't set yet. Type your city under the Island's Weather.</span></div>` : ""}
            <button class="settings-nav-row" id="widgetNavIslandWeather" type="button">
              <span class="settings-title">Weather in the Island</span>
              <svg class="nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
        </div>`;
    }

    case "parallax":
      return `
        <div class="widget-parallax-preview-box" id="widgetParallaxPreviewBox">
          <div class="widget-pp-wall" id="widgetParallaxPreviewWall" ${cachedDesktopWallpaper ? `style="background-image:url('${cachedDesktopWallpaper}');transform:scale(1.08);"` : `style="transform:scale(1.08);"`}></div>
        </div>
        <div class="settings-group">
          <div class="settings-section-label">Parallax</div>
          <div class="settings-card">
            <div class="settings-row col">
              <div class="settings-row-head">
                <span class="settings-title">Amount</span>
                <span class="slider-value-text">${wc.amount}%</span>
              </div>
              <div class="slider-wrap">
                <input class="blue-range" data-w-range="amount" type="range" min="0" max="100" step="2" value="${wc.amount}" />
              </div>
            </div>
          </div>
          <p class="settings-caption">Draws your wallpaper a little bigger and slides it against the pointer. Turned off, the desktop is Windows' own again.</p>
        </div>`;

    default:
      return "";
  }
}

function startWeatherPreviewCanvas(wc) {
  if (weatherPreviewAnim) {
    cancelAnimationFrame(weatherPreviewAnim);
    weatherPreviewAnim = null;
  }
  const canvas = document.getElementById("widgetWeatherPreviewCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const count = wc.amount === "heavy" ? 65 : wc.amount === "light" ? 18 : 38;
  const eff = wc.effect === "weather" ? "snow" : wc.effect;
  const drops = Array.from({ length: count }, () => ({
    x: Math.random() * 480,
    y: Math.random() * 150,
    r: 1.4 + Math.random() * 2.2,
    vy: eff === "rain" ? 5 + Math.random() * 4 : 0.8 + Math.random() * 1.2,
    vx: eff === "rain" ? -0.9 : (Math.random() - 0.5) * 0.8,
  }));
  const tick = () => {
    const cur = document.getElementById("widgetWeatherPreviewCanvas");
    if (!cur) return;
    weatherPreviewAnim = requestAnimationFrame(tick);
    if (cur.width !== cur.clientWidth || cur.height !== cur.clientHeight) {
      cur.width = cur.clientWidth || 440;
      cur.height = cur.clientHeight || 150;
    }
    ctx.clearRect(0, 0, cur.width, cur.height);
    for (const d of drops) {
      d.x = (d.x + d.vx + cur.width) % cur.width;
      d.y += d.vy;
      if (d.y > cur.height) {
        d.y = -6;
        d.x = Math.random() * cur.width;
      }
      ctx.fillStyle = eff === "leaves" ? "#fb923c" : eff === "petals" ? "#fbcfe8" : "rgba(255,255,255,0.75)";
      ctx.strokeStyle = "rgba(200, 225, 255, 0.55)";
      if (eff === "rain") {
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.vx, d.y + 9);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
  weatherPreviewAnim = requestAnimationFrame(tick);
}

async function openStartAppsModal(wc) {
  if (!isTauri) return;
  let apps = [];
  try {
    apps = await invoke("scan_start_menu_apps");
  } catch {
    apps = [];
  }
  const backdrop = document.createElement("div");
  backdrop.className = "launcher-modal-backdrop";
  backdrop.innerHTML = `
    <div class="launcher-modal">
      <div class="launcher-modal-head">
        <input class="dark-text-input" id="lmSearch" type="text" placeholder="Search Start Menu apps..." style="flex:1;" />
        <button class="subtle-action-btn" id="lmClose" type="button">Done</button>
      </div>
      <div class="launcher-modal-list" id="lmList"></div>
    </div>`;
  document.body.appendChild(backdrop);

  const listEl = backdrop.querySelector("#lmList");
  const renderList = (q = "") => {
    const filtered = apps.filter((a) => a.name.toLowerCase().includes(q.toLowerCase())).slice(0, 80);
    listEl.innerHTML = filtered
      .map((a, i) => `<button class="launcher-modal-item" data-pick="${i}" type="button"><span>${a.name}</span><span class="launcher-badge">+ Add</span></button>`)
      .join("");
    listEl.querySelectorAll("[data-pick]").forEach((b) => {
      b.addEventListener("click", () => {
        const picked = filtered[Number(b.dataset.pick)];
        const cur = Array.isArray(wc.apps) ? wc.apps : [];
        if (!cur.some((x) => x.path === picked.path)) {
          patchWidget("app_launcher", { apps: [...cur, picked] });
        }
        backdrop.remove();
      });
    });
  };
  renderList();
  backdrop.querySelector("#lmSearch")?.addEventListener("input", (e) => renderList(e.target.value));
  backdrop.querySelector("#lmClose")?.addEventListener("click", () => backdrop.remove());
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) backdrop.remove();
  });
}

function renderDetail(config, id) {
  const detail = document.getElementById("widgetsDetailView");
  const def = WIDGET_DEFS.find((w) => w.id === id);
  if (!detail || !def) return;

  const wc = getWidgetConfig(config, id);
  const isOn = Boolean(wc.enabled);

  detail.innerHTML = `
    <div class="widget-detail-nav">
      <button class="widget-back-pill" id="widgetBackBtn" type="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        <span>Widgets</span>
      </button>
      <h2 class="widget-detail-title">${def.title}</h2>
    </div>

    <div class="settings-group">
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-row-left">
            <span class="settings-icon-box ${isOn ? "active-blue" : ""}">${def.icon}</span>
            <div class="settings-text">
              <span class="settings-title">${def.title}</span>
              <span class="settings-subtitle">${def.subtitle}</span>
            </div>
          </div>
          <button class="ios-switch ${isOn ? "is-on" : ""}" data-w-toggle="enabled" type="button"><span class="ios-switch-thumb"></span></button>
        </div>
      </div>
    </div>

    ${renderSpecificControls(def, wc, config)}
  `;

  document.getElementById("widgetBackBtn")?.addEventListener("click", () => {
    activeWidgetId = null;
    if (weatherPreviewAnim) cancelAnimationFrame(weatherPreviewAnim);
    renderWidgetsSettings(appStateRef.config);
  });

  detail.querySelectorAll("[data-w-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.wToggle;
      patchWidget(id, { [k]: !wc[k] });
    });
  });

  detail.querySelectorAll("[data-w-seg]").forEach((btn) => {
    btn.addEventListener("click", () => patchWidget(id, { [btn.dataset.wSeg]: btn.dataset.val }));
  });

  detail.querySelectorAll("[data-w-num]").forEach((btn) => {
    btn.addEventListener("click", () => patchWidget(id, { [btn.dataset.wNum]: Number(btn.dataset.val) }));
  });

  detail.querySelectorAll("[data-w-swatch]").forEach((btn) => {
    btn.addEventListener("click", () => patchWidget(id, { accent: btn.dataset.wSwatch }));
  });

  detail.querySelectorAll("[data-w-select]").forEach((sel) => {
    sel.addEventListener("change", () => patchWidget(id, { [sel.dataset.wSelect]: sel.value }));
  });

  detail.querySelectorAll("[data-w-range]").forEach((rng) => {
    rng.addEventListener("input", () => patchWidget(id, { [rng.dataset.wRange]: Number(rng.value) }));
  });

  document.getElementById("clockCustomColor")?.addEventListener("input", (e) => {
    patchWidget("clock", { color: "custom", custom_color: e.target.value });
  });

  // Clock Per-Line bindings
  const patchClockLine = (subPatch) => {
    const key = wc.edit_line || "day";
    const lines = { ...CLOCK_LINE_DEFAULTS, ...(wc.lines || {}) };
    lines[key] = { ...CLOCK_LINE_DEFAULTS[key], ...(lines[key] || {}), ...subPatch };
    patchWidget("clock", { lines });
  };
  detail.querySelector("[data-clock-line]")?.addEventListener("change", (e) => patchClockLine({ font: e.target.value }));
  detail.querySelectorAll("[data-clock-line-range]").forEach((r) => {
    r.addEventListener("input", () => patchClockLine({ [r.dataset.clockLineRange]: Number(r.value) }));
  });
  detail.querySelector("[data-clock-line-toggle]")?.addEventListener("click", () => {
    const key = wc.edit_line || "day";
    const cur = (wc.lines && wc.lines[key]?.italic) || false;
    patchClockLine({ italic: !cur });
  });
  detail.querySelectorAll("[data-clock-line-seg]").forEach((b) => {
    b.addEventListener("click", () => patchClockLine({ shadow: b.dataset.val }));
  });
  document.getElementById("clockLineInheritColor")?.addEventListener("click", () => patchClockLine({ color: "inherit" }));
  document.getElementById("clockLineColorPicker")?.addEventListener("input", (e) => patchClockLine({ color: e.target.value }));

  // Live Text bindings
  const liveTa = document.getElementById("widgetLiveTextInput");
  liveTa?.addEventListener("input", (e) => patchWidget("live_text", { text: e.target.value }));
  detail.querySelectorAll("[data-insert-token]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!liveTa) return;
      const tok = btn.dataset.insertToken;
      const s = liveTa.selectionStart ?? liveTa.value.length;
      const e = liveTa.selectionEnd ?? liveTa.value.length;
      const next = liveTa.value.slice(0, s) + tok + liveTa.value.slice(e);
      liveTa.value = next;
      patchWidget("live_text", { text: next });
    });
  });

  // Forecast & Weather -> Island Weather nav link
  document.getElementById("widgetNavIslandWeather")?.addEventListener("click", () => {
    navigateToTabRef?.("island");
  });

  // App Launcher bindings
  document.getElementById("launcherTitleInput")?.addEventListener("input", (e) => patchWidget("app_launcher", { title: e.target.value }));
  document.getElementById("launcherChooseApps")?.addEventListener("click", () => openStartAppsModal(wc));
  document.getElementById("launcherAddFile")?.addEventListener("click", async () => {
    if (!isTauri) return;
    const path = await invoke("pick_launcher_file").catch(() => null);
    if (!path) return;
    const name = path.split(/[\\/]/).pop()?.replace(/\.(exe|lnk)$/i, "") || "File";
    patchWidget("app_launcher", { apps: [...(wc.apps || []), { name, path, kind: "File" }] });
  });
  document.getElementById("launcherAddFolder")?.addEventListener("click", async () => {
    if (!isTauri) return;
    const path = await invoke("pick_launcher_folder").catch(() => null);
    if (!path) return;
    const name = path.split(/[\\/]/).filter(Boolean).pop() || "Folder";
    patchWidget("app_launcher", { apps: [...(wc.apps || []), { name, path, kind: "Folder" }] });
  });
  document.getElementById("launcherAddSite")?.addEventListener("click", () => {
    const url = window.prompt("Website URL (e.g., https://open.spotify.com):");
    if (!url) return;
    const cleanUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    const name = window.prompt("Shortcut Name:", cleanUrl.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0]) || "Site";
    patchWidget("app_launcher", { apps: [...(wc.apps || []), { name, path: cleanUrl, kind: "Site" }] });
  });

  detail.querySelectorAll("[data-remove-app]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.removeApp);
      patchWidget("app_launcher", { apps: (wc.apps || []).filter((_, i) => i !== idx) });
    });
  });

  let dragFromIdx = -1;
  detail.querySelectorAll("[data-l-idx]").forEach((row) => {
    const idx = Number(row.dataset.lIdx);
    row.addEventListener("click", () => {
      selectedLauncherIdx = idx;
      renderDetail(appStateRef.config, "app_launcher");
    });
    row.addEventListener("keydown", (e) => {
      const apps = [...(wc.apps || [])];
      if (e.key === "Delete") {
        patchWidget("app_launcher", { apps: apps.filter((_, i) => i !== idx) });
      } else if (e.altKey && e.key === "ArrowUp" && idx > 0) {
        [apps[idx - 1], apps[idx]] = [apps[idx], apps[idx - 1]];
        selectedLauncherIdx = idx - 1;
        patchWidget("app_launcher", { apps });
      } else if (e.altKey && e.key === "ArrowDown" && idx < apps.length - 1) {
        [apps[idx + 1], apps[idx]] = [apps[idx], apps[idx + 1]];
        selectedLauncherIdx = idx + 1;
        patchWidget("app_launcher", { apps });
      }
    });
    row.addEventListener("dragstart", () => { dragFromIdx = idx; });
    row.addEventListener("dragover", (e) => e.preventDefault());
    row.addEventListener("drop", () => {
      if (dragFromIdx < 0 || dragFromIdx === idx) return;
      const apps = [...(wc.apps || [])];
      const [moved] = apps.splice(dragFromIdx, 1);
      apps.splice(idx, 0, moved);
      patchWidget("app_launcher", { apps });
    });
  });

  // Weather & Parallax live previews
  if (id === "weather") startWeatherPreviewCanvas(wc);
  if (id === "parallax") {
    const box = document.getElementById("widgetParallaxPreviewBox");
    const wall = document.getElementById("widgetParallaxPreviewWall");
    box?.addEventListener("mousemove", (e) => {
      if (!wall) return;
      const r = box.getBoundingClientRect();
      const amp = (Number(wc.amount ?? 50) / 100) * 16;
      const dx = ((e.clientX - r.left) / r.width - 0.5) * amp;
      const dy = ((e.clientY - r.top) / r.height - 0.5) * amp;
      wall.style.transform = `translate3d(${(-dx).toFixed(1)}px, ${(-dy).toFixed(1)}px, 0) scale(1.08)`;
    });
    box?.addEventListener("mouseleave", () => {
      if (wall) wall.style.transform = "scale(1.08)";
    });
  }

  document.getElementById("widgetMoveBtn")?.addEventListener("click", async () => {
    if (!wc.enabled) await patchWidget(id, { enabled: true });
    if (isTauri) invoke("start_widget_move_mode", { widgetId: id }).catch(() => {});
  });
}

export function renderWidgetsSettings(config) {
  const hub = document.getElementById("widgetsHubView");
  const detail = document.getElementById("widgetsDetailView");
  if (!hub || !detail) return;

  if (activeWidgetId) {
    hub.classList.add("is-hidden");
    detail.classList.remove("is-hidden");
    renderDetail(config, activeWidgetId);
  } else {
    detail.classList.add("is-hidden");
    hub.classList.remove("is-hidden");
    renderHub(config);
  }
}

export function setupWidgetsSettings(appState, onLocalConfigUpdated, navigateToTab) {
  appStateRef = appState;
  onLocalConfigUpdatedRef = onLocalConfigUpdated;
  navigateToTabRef = navigateToTab;
  if (isTauri && !cachedDesktopWallpaper) {
    invoke("get_desktop_wallpaper")
      .then((d) => {
        if (d) cachedDesktopWallpaper = d;
      })
      .catch(() => {});
  }
  renderWidgetsSettings(appState.config);
}
