import { invoke } from "@tauri-apps/api/core";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

export const WC_MODULES = [
  { id: "transparent_taskbar", title: "Transparent Taskbar", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 15h18"/></svg>` },
  { id: "taskbar_styler", title: "Taskbar Look", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.2" fill="currentColor"/><circle cx="14" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="14" r="1.2" fill="currentColor"/></svg>` },
  { id: "dock_animation", title: "Dock Animation", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.2-4.2"/></svg>` },
  { id: "tray_icons", title: "Tray Icons", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"/></svg>` },
  { id: "taskbar_clock", title: "Taskbar Clock", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>` },
  { id: "system_info", title: "System Info", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.8"/></svg>` },
  { id: "island_media", title: "Island Media Controls", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>` },
  { id: "fluent_player", title: "Taskbar Fluent Media Player", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2.5"/><polygon points="10 9 16 12 10 15" fill="currentColor" stroke="none"/></svg>` },
  { id: "music_lounge", title: "Taskbar Music Lounge", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>` },
  { id: "taskbar_battery", title: "Taskbar Wireless Battery", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>` },
  { id: "start_menu", title: "Start Menu", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>` },
  { id: "translucent_windows", title: "Translucent Windows", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="6" width="13" height="11" rx="2"/><rect x="8" y="9" width="13" height="11" rx="2"/></svg>` },
  { id: "cursors", title: "Cursors", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m5 3 14 8-6.5 2L10 19.5Z"/></svg>` },
  { id: "lighting", title: "Lighting", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.7.6 1 1.4 1 2.1h5c0-.7.3-1.5 1-2.1A6 6 0 0 0 12 3Z"/></svg>` },
];

const TT_SWATCHES = [
  { hex: "#000000", label: "Black" },
  { hex: "#ffffff", label: "White" },
  { hex: "#3f3f46", label: "Dark Gray" },
  { hex: "#0a84ff", label: "Blue" },
  { hex: "#ec4899", label: "Pink" },
  { hex: "#f97316", label: "Orange" },
  { hex: "#14b8a6", label: "Teal" },
  { hex: "#a855f7", label: "Purple" },
];

const STYLER_SWATCHES = [
  { hex: "auto", label: "System" },
  { hex: "#ffffff", label: "White" },
  { hex: "#0a84ff", label: "Blue" },
  { hex: "#ec4899", label: "Pink" },
  { hex: "#f97316", label: "Orange" },
  { hex: "#14b8a6", label: "Teal" },
  { hex: "#a855f7", label: "Purple" },
  { hex: "#22c55e", label: "Green" },
];

const STYLER_PRESETS = {
  floating: { theme: "floating", corner_radius: 10, side_margin: 8, tb_margin: 4, outline: true, hide_separator: true, no_bar_bg: false, btn_corners: 6, btn_spacing: 0, pill: "none" },
  pill: { theme: "pill", corner_radius: 16, side_margin: 16, tb_margin: 5, outline: true, hide_separator: true, no_bar_bg: false, btn_corners: 12, btn_spacing: 4, pill: "frosted" },
  minimal: { theme: "minimal", corner_radius: 6, side_margin: 0, tb_margin: 0, outline: false, hide_separator: true, no_bar_bg: true, btn_corners: 8, btn_spacing: 2, pill: "soft" },
  squircle: { theme: "squircle", corner_radius: 14, side_margin: 12, tb_margin: 4, outline: true, hide_separator: true, no_bar_bg: false, btn_corners: 10, btn_spacing: 3, pill: "none" },
  dock: { theme: "dock", corner_radius: 20, side_margin: 28, tb_margin: 6, outline: true, hide_separator: true, no_bar_bg: false, btn_corners: 14, btn_spacing: 6, pill: "frosted" },
};

const WC_DEFAULTS = {
  transparent_taskbar: {
    enabled: false,
    look: "clear",
    color: "#000000",
    opacity: 0,
    hide_line: false,
    hide_taskbar: false,
    rule_window_open: { enabled: false, look: "blur", color: "#000000", opacity: 60 },
    rule_maximized: { enabled: true, look: "acrylic", color: "#000000", opacity: 80 },
    rule_start_open: { enabled: false, look: "acrylic", color: "#000000", opacity: 85 },
    rule_search_open: { enabled: false, look: "acrylic", color: "#000000", opacity: 85 },
    rule_task_view_open: { enabled: false, look: "blur", color: "#000000", opacity: 70 },
  },
  taskbar_styler: {
    enabled: false,
    theme: "floating",
    corner_radius: 10,
    side_margin: 8,
    tb_margin: 4,
    outline: true,
    hide_separator: true,
    no_bar_bg: false,
    btn_corners: 6,
    btn_spacing: 0,
    pill: "none",
    indicator_style: "windows",
    indicator_color: "auto",
    hide_search: false,
    hide_task_view: false,
  },
  dock_animation: {
    enabled: false,
    size: 140,
    spread: 2,
  },
  tray_icons: {
    enabled: false,
    hide_app_icons: true,
    hide_quick_settings: false,
    hide_input_lang: false,
  },
  taskbar_clock: {
    enabled: false,
    time_format: "auto",
    show_seconds: false,
    date_format: "short_us",
    also_show: "nothing",
    weight: "as_windows",
    text_size: "as_windows",
  },
  system_info: {
    enabled: false,
    show_cpu: true,
    show_gpu: true,
    show_memory: true,
    show_vram: false,
    show_gpu_temp: false,
    mini_graphs: true,
  },
  island_media: { enabled: false, place: "by_tray", show_cover: true, show_progress: true, size: "medium" },
  fluent_player: { enabled: false, place: "by_tray", show_cover: true, show_progress: true, size: "medium" },
  music_lounge: { enabled: false, place: "by_tray", show_cover: true, show_progress: true, size: "medium" },
  taskbar_battery: {
    enabled: false,
    show_headphones: true,
    show_mice: true,
    show_keyboards: true,
    show_controllers: true,
    show_phones: true,
    show_others: true,
    connected_only: true,
    low_at: 20,
    low_color: "amber",
  },
  start_menu: {
    enabled: false,
    theme: "translucent",
    background: "acrylic",
    transparency: 60,
    wallpaper_color: false,
    corners: 12,
    hide_recommended: false,
    hide_search: false,
    hide_account: false,
    hide_power: false,
  },
  translucent_windows: {
    enabled: false,
    backdrop: "mica",
    context_menus: false,
    apply_to: "all_except",
    apps: [],
  },
  cursors: {
    style: "default",
    color: "dark",
    packs: [],
  },
  lighting: {
    enabled: false,
    effect: "beat_pulse",
    brightness: 80,
    your_colors: false,
    movement: "still",
    exe_path: "",
    custom_colors: [],
  },
};

const START_MENU_PRESETS = {
  translucent: { theme: "translucent", background: "acrylic", transparency: 60, wallpaper_color: false, corners: 12, hide_recommended: false, hide_search: false, hide_account: false, hide_power: false },
  compact: { theme: "compact", background: "acrylic", transparency: 55, wallpaper_color: false, corners: 10, hide_recommended: true, hide_search: false, hide_account: false, hide_power: false },
  rounded: { theme: "rounded", background: "acrylic", transparency: 68, wallpaper_color: true, corners: 24, hide_recommended: false, hide_search: false, hide_account: false, hide_power: false },
  minimal: { theme: "minimal", background: "clear", transparency: 78, wallpaper_color: false, corners: 14, hide_recommended: true, hide_search: true, hide_account: true, hide_power: false },
  signature: { theme: "signature", background: "acrylic", transparency: 64, wallpaper_color: true, corners: 18, hide_recommended: false, hide_search: false, hide_account: false, hide_power: false },
};

let openRgbStatus = { installed: false, connected: false, device_count: 0, devices: [], exe_path: "" };
let openRgbDownloading = false;

let activeModuleId = null;
let appStateRef = null;
let onLocalConfigUpdatedRef = null;
let winAnimationsEnabled = true;

function getWcCfg(config, id) {
  const wc = config?.windows_customization || {};
  const def = WC_DEFAULTS[id] || { enabled: false };
  return { ...def, ...(wc[id] || {}) };
}

async function patchWc(id, patch) {
  if (!appStateRef) return;
  const curWc = appStateRef.config.windows_customization || {};
  const nextMod = { ...getWcCfg(appStateRef.config, id), ...patch };
  appStateRef.config.windows_customization = { ...curWc, [id]: nextMod };
  if (onLocalConfigUpdatedRef) onLocalConfigUpdatedRef();

  if (isTauri) {
    try {
      const updated = await invoke("save_island_settings", {
        patch: { windows_customization: { [id]: patch } },
      });
      if (updated && typeof updated === "object") {
        appStateRef.config = { ...appStateRef.config, ...updated };
        if (onLocalConfigUpdatedRef) onLocalConfigUpdatedRef();
      }
    } catch (err) {
      console.error("Failed to save windows_customization:", err);
    }
  }
}

function renderSwitch(id, checked, label) {
  return `<button class="ios-switch ${checked ? "is-on" : ""}" id="${id}" role="switch" aria-checked="${checked}" aria-label="${label}" type="button"><span class="ios-switch-thumb"></span></button>`;
}

function renderHub(config) {
  const hub = document.getElementById("wcHubView");
  if (!hub) return;
  const cards = WC_MODULES.map((m) => {
    const modCfg = getWcCfg(config, m.id);
    const on = m.id === "cursors" ? modCfg.style && modCfg.style !== "default" : Boolean(modCfg.enabled);
    return `
      <button class="wc-hub-card" data-wc-open="${m.id}" type="button">
        <div class="wc-hub-left">
          <div class="wc-hub-badge ${on ? "on" : ""}">${m.icon}</div>
          <div class="wc-hub-text">
            <span class="wc-hub-title">${m.title}</span>
            <span class="wc-hub-status ${on ? "on" : ""}">${on ? "On" : "Off"}</span>
          </div>
        </div>
        <span class="wc-hub-chevron">›</span>
      </button>
    `;
  }).join("");

  hub.innerHTML = `
    <div class="settings-stack">
      <div class="wc-hub-grid">${cards}</div>
    </div>
  `;

  hub.querySelectorAll("[data-wc-open]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      activeModuleId = btn.dataset.wcOpen;
      if (activeModuleId === "dock_animation" && isTauri) {
        try {
          winAnimationsEnabled = await invoke("get_windows_animations_enabled");
        } catch {}
      }
      renderWindowsCustomization(appStateRef?.config || config);
    });
  });
}

function hexToRgba(hex, opacityPct) {
  const clean = String(hex || "#000000").replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${(Math.max(0, Math.min(100, opacityPct)) / 100).toFixed(2)})`;
}

function buildTransparentTaskbarHtml(cfg) {
  const looks = [
    { id: "normal", label: "Normal" },
    { id: "opaque", label: "Opaque" },
    { id: "clear", label: "Clear" },
    { id: "blur", label: "Blur" },
    { id: "acrylic", label: "Acrylic" },
    { id: "album", label: "Album" },
    { id: "beat", label: "Beat" },
  ];

  const previewBg =
    cfg.look === "normal"
      ? "rgba(24, 24, 28, 0.85)"
      : cfg.look === "clear"
      ? hexToRgba(cfg.color, cfg.opacity)
      : cfg.look === "opaque"
      ? hexToRgba(cfg.color, Math.max(92, cfg.opacity))
      : cfg.look === "album"
      ? "linear-gradient(90deg, rgba(244,114,182,0.55), rgba(96,165,250,0.55))"
      : cfg.look === "beat"
      ? "linear-gradient(90deg, rgba(6,182,212,0.6), rgba(236,72,153,0.6))"
      : hexToRgba(cfg.color, Math.max(25, cfg.opacity));
  const blurFilter =
    cfg.look === "blur" || cfg.look === "acrylic" || cfg.look === "album" || cfg.look === "beat"
      ? "backdrop-filter: blur(14px);"
      : "";
  const topBorder = cfg.hide_line ? "border-top-color: transparent;" : "";

  const rules = [
    { key: "rule_window_open", title: "A Window Is Open", sub: "Any window on the taskbar's screen" },
    { key: "rule_maximized", title: "A Window Is Maximized", sub: "Or covers the whole screen" },
    { key: "rule_start_open", title: "Start Is Open", sub: "The Start menu" },
    { key: "rule_search_open", title: "Search Is Open", sub: "Windows Search" },
    { key: "rule_task_view_open", title: "Task View Is Open", sub: "Task View and Alt+Tab" },
  ];

  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[0].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Transparent Taskbar</span>
            <span class="settings-subtitle">Clear, blurred or tinted with the song's cover. Windows' own look comes back when it's off.</span>
          </div>
        </div>
        ${renderSwitch("wcTtMaster", cfg.enabled, "Toggle Transparent Taskbar")}
      </div>
    </div>

    <div class="wc-preview-banner">
      <div class="wc-preview-taskbar" style="background:${previewBg};${blurFilter}${topBorder}">
        <span class="wc-preview-icon c1"></span>
        <span class="wc-preview-icon c2"></span>
        <span class="wc-preview-icon c3"></span>
        <span class="wc-preview-icon c4"></span>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">LOOK</div>
      <div class="settings-card">
        <div class="settings-row col">
          <div class="wc-look-grid">
            ${looks
              .map(
                (l) => `
              <button class="wc-look-tile ${cfg.look === l.id ? "selected" : ""}" data-tt-look="${l.id}" type="button">
                <span class="wc-look-swatch ${l.id}"></span>
                <span class="wc-look-name">${l.label}</span>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text">
            <span class="settings-title">Color</span>
            <span class="settings-subtitle">Over the taskbar</span>
          </div>
          <div class="wc-swatches-row">
            ${TT_SWATCHES.map(
              (s) => `<button class="wc-swatch-btn ${cfg.color === s.hex ? "selected" : ""}" data-tt-color="${s.hex}" style="background:${s.hex};" title="${s.label}" type="button"></button>`
            ).join("")}
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <div class="settings-row-head">
            <span class="settings-title">Opacity</span>
            <span class="slider-hint-text" id="wcTtOpacityVal">${cfg.opacity}%</span>
          </div>
          <div class="slider-wrap">
            <input class="blue-range" id="wcTtOpacity" type="range" min="0" max="100" step="1" value="${cfg.opacity}" />
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text">
            <span class="settings-title">Hide the Line</span>
            <span class="settings-subtitle">The thin line along the taskbar's top</span>
          </div>
          ${renderSwitch("wcTtHideLine", cfg.hide_line, "Hide the Line")}
        </div>
      </div>
      <p class="settings-caption">On an empty desktop.</p>
    </div>

    <div class="settings-group">
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-text">
            <span class="settings-title">Hide Taskbar</span>
            <span class="settings-subtitle">Gone from the screen, even at its edge</span>
          </div>
          ${renderSwitch("wcTtHideTaskbar", cfg.hide_taskbar, "Hide Taskbar")}
        </div>
      </div>
      <p class="settings-caption">The Windows key still opens Start. Your taskbar and Windows' own setting come back when it's off and when the app quits; if it stops unexpectedly, the taskbar still comes back.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">WHILE SOMETHING'S OPEN</div>
      <div class="settings-card">
        ${rules
          .map((r, idx) => {
            const ruleCfg = cfg[r.key] || { enabled: false, look: "acrylic", color: "#000000", opacity: 80 };
            return `
            ${idx > 0 ? '<div class="settings-divider"></div>' : ""}
            <div class="settings-row">
              <div class="settings-text">
                <span class="settings-title">${r.title}</span>
                <span class="settings-subtitle">${r.sub}</span>
              </div>
              ${renderSwitch(`wcTtRule_${r.key}`, ruleCfg.enabled, r.title)}
            </div>
            <div class="wc-rule-expand ${ruleCfg.enabled ? "" : "is-hidden"}">
              <div class="seg-control">
                ${["normal", "opaque", "clear", "blur", "acrylic"]
                  .map(
                    (lk) =>
                      `<button class="seg-btn ${ruleCfg.look === lk ? "active" : ""}" data-rule-look="${r.key}:${lk}" type="button">${lk[0].toUpperCase() + lk.slice(1)}</button>`
                  )
                  .join("")}
              </div>
              <div class="wc-swatches-row">
                ${TT_SWATCHES.map(
                  (s) => `<button class="wc-swatch-btn ${ruleCfg.color === s.hex ? "selected" : ""}" data-rule-color="${r.key}:${s.hex}" style="background:${s.hex};" title="${s.label}" type="button"></button>`
                ).join("")}
              </div>
              <div class="settings-row-head">
                <span class="settings-subtitle">Opacity</span>
                <span class="slider-hint-text">${ruleCfg.opacity}%</span>
              </div>
              <input class="blue-range" data-rule-opacity="${r.key}" type="range" min="0" max="100" step="1" value="${ruleCfg.opacity}" />
            </div>
          `;
          })
          .join("")}
      </div>
      <p class="settings-caption">Each can have a look of its own. When several are true, the lowest in the list wins. On this Windows every taskbar shows the main screen's look.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">SAFETY</div>
      <div class="settings-card">
        <div class="settings-row col">
          <button class="wc-safety-btn" data-safety-toggle type="button">
            <span class="settings-title">Turns Itself Off</span>
            <span class="wc-hub-chevron">›</span>
          </button>
          <div class="wc-safety-body is-hidden">
            Automatically restores Windows' native taskbar appearance and visibility whenever Transparent Taskbar is turned off, when the app closes, or on next launch if Explorer or the app terminates unexpectedly.
          </div>
        </div>
      </div>
    </div>
  `;
}

function buildTaskbarStylerHtml(cfg) {
  const pillBg =
    cfg.pill === "frosted"
      ? "rgba(255,255,255,0.16); backdrop-filter: blur(12px);"
      : cfg.pill === "soft"
      ? "rgba(255,255,255,0.09);"
      : "transparent;";
  const barBg = cfg.no_bar_bg ? "transparent" : "rgba(16, 18, 26, 0.78)";
  const barOutline = cfg.outline && !cfg.no_bar_bg ? "1px solid rgba(255,255,255,0.22)" : "none";
  const indColor = cfg.indicator_color === "auto" ? "#60a5fa" : cfg.indicator_color;
  const indStyle =
    cfg.indicator_style === "hidden"
      ? "display:none;"
      : cfg.indicator_style === "dot"
      ? `width:4px;height:4px;border-radius:50%;background:${indColor};`
      : cfg.indicator_style === "wide"
      ? `width:14px;height:2.5px;background:${indColor};`
      : `width:8px;height:2.5px;background:${indColor};`;

  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[1].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Taskbar Styler</span>
            <span class="settings-subtitle">Reshape Windows' taskbar: rounded and floating, a pill round the buttons, quieter marks. Everything goes back as it was when it's off.</span>
          </div>
        </div>
        ${renderSwitch("wcStylerMaster", cfg.enabled, "Toggle Taskbar Styler")}
      </div>
    </div>

    <div class="wc-preview-banner styler-grad" style="padding: ${cfg.tb_margin}px ${cfg.side_margin}px;">
      <div class="wc-preview-taskbar" style="background:${barBg};border-radius:${cfg.corner_radius}px;border:${barOutline};gap:${4 + cfg.btn_spacing}px;">
        <div class="wc-preview-tb-icons" style="background:${pillBg}gap:${6 + cfg.btn_spacing}px;">
          ${[1, 2, 3, 4]
            .map(
              (i) => `
            <span class="wc-preview-icon c${i}" style="border-radius:${Math.max(3, Math.round(cfg.btn_corners * 0.65))}px;">
              ${i <= 2 ? `<span class="wc-preview-ind" style="${indStyle}"></span>` : ""}
            </span>`
            )
            .join("")}
        </div>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-card">
        <div class="settings-row">
          <span class="settings-title">Theme</span>
          <div class="seg-control">
            ${["floating", "pill", "minimal", "squircle", "dock"]
              .map(
                (t) =>
                  `<button class="seg-btn ${cfg.theme === t ? "active" : ""}" data-styler-preset="${t}" type="button">${t[0].toUpperCase() + t.slice(1)}</button>`
              )
              .join("")}
          </div>
        </div>
      </div>
      <p class="settings-caption">A place to start: change anything below and it becomes your own.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">BAR</div>
      <div class="settings-card">
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Corner Radius</span><span class="slider-hint-text">${cfg.corner_radius} px</span></div>
          <input class="blue-range" id="wcStylerRadius" type="range" min="0" max="24" step="1" value="${cfg.corner_radius}" />
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Side Margin</span><span class="slider-hint-text">${cfg.side_margin} px</span></div>
          <input class="blue-range" id="wcStylerSideMargin" type="range" min="0" max="48" step="1" value="${cfg.side_margin}" />
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Top and Bottom Margin</span><span class="slider-hint-text">${cfg.tb_margin} px</span></div>
          <input class="blue-range" id="wcStylerTbMargin" type="range" min="0" max="16" step="1" value="${cfg.tb_margin}" />
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Outline</span><span class="settings-subtitle">A hairline round the bar</span></div>
          ${renderSwitch("wcStylerOutline", cfg.outline, "Outline")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Hide Separator Lines</span><span class="settings-subtitle">The thin line along the top of the taskbar</span></div>
          ${renderSwitch("wcStylerHideSep", cfg.hide_separator, "Hide Separator Lines")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">No Bar Background</span><span class="settings-subtitle">Only the buttons (and the pill, if one is picked) over the desktop</span></div>
          ${renderSwitch("wcStylerNoBg", cfg.no_bar_bg, "No Bar Background")}
        </div>
      </div>
      <p class="settings-caption">The taskbar's own shape. Transparent Taskbar's look, when it's on, fills it.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">BUTTONS</div>
      <div class="settings-card">
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Button Corners</span><span class="slider-hint-text">${cfg.btn_corners === 0 ? "Windows'" : `${cfg.btn_corners} px`}</span></div>
          <input class="blue-range" id="wcStylerBtnCorners" type="range" min="0" max="20" step="1" value="${cfg.btn_corners}" />
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Button Spacing</span><span class="slider-hint-text">${cfg.btn_spacing} px</span></div>
          <input class="blue-range" id="wcStylerBtnSpacing" type="range" min="0" max="16" step="1" value="${cfg.btn_spacing}" />
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-title">Pill</span>
          <div class="seg-control">
            ${["none", "soft", "frosted"]
              .map((p) => `<button class="seg-btn ${cfg.pill === p ? "active" : ""}" data-styler-pill="${p}" type="button">${p[0].toUpperCase() + p.slice(1)}</button>`)
              .join("")}
          </div>
        </div>
      </div>
      <p class="settings-caption">Corners show where Windows draws a button's background: under the pointer and behind open apps.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">RUNNING INDICATOR</div>
      <div class="settings-card">
        <div class="settings-row">
          <span class="settings-title">Style</span>
          <div class="seg-control">
            ${["windows", "dot", "wide", "hidden"]
              .map((st) => `<button class="seg-btn ${cfg.indicator_style === st ? "active" : ""}" data-styler-ind="${st}" type="button">${st[0].toUpperCase() + st.slice(1)}</button>`)
              .join("")}
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-title">Color</span>
          <div class="wc-swatches-row">
            ${STYLER_SWATCHES.map(
              (s) =>
                `<button class="wc-swatch-btn ${cfg.indicator_color === s.hex ? "selected" : ""}" data-styler-ind-color="${s.hex}" style="background:${s.hex === "auto" ? "linear-gradient(135deg,#60a5fa,#a78bfa)" : s.hex};" title="${s.label}" type="button"></button>`
            ).join("")}
          </div>
        </div>
      </div>
      <p class="settings-caption">The mark under an open app.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">HIDE BUTTONS</div>
      <div class="settings-card">
        <div class="settings-row">
          <span class="settings-title">Search</span>
          ${renderSwitch("wcStylerHideSearch", cfg.hide_search, "Hide Search Button")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-title">Task View</span>
          ${renderSwitch("wcStylerHideTaskView", cfg.hide_task_view, "Hide Task View Button")}
        </div>
      </div>
      <p class="settings-caption">Start always stays. Only the buttons this taskbar has are listed.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">SAFETY</div>
      <div class="settings-card">
        <div class="settings-row col">
          <button class="wc-safety-btn" data-safety-toggle type="button">
            <span class="settings-title">Turns Itself Off</span>
            <span class="wc-hub-chevron">›</span>
          </button>
          <div class="wc-safety-body is-hidden">
            Restores the taskbar's native window region, corners, and original Windows registry Search/Task View button settings when disabled or on app exit.
          </div>
        </div>
      </div>
    </div>
  `;
}

function buildDockAnimationHtml(cfg) {
  const animNotice = !winAnimationsEnabled
    ? `<div class="wc-notice-card"><span>ⓘ</span><span>Animation effects are off in Windows (Settings &gt; Accessibility &gt; Visual effects), so the icons keep their size. Turn them on to see the dock move.</span></div>`
    : "";

  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[2].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Dock Animation</span>
            <span class="settings-subtitle">The taskbar's icons grow under the pointer and ease back as it moves on, as on a dock.</span>
          </div>
        </div>
        ${renderSwitch("wcDockMaster", cfg.enabled, "Toggle Dock Animation")}
      </div>
    </div>

    ${animNotice}

    <div class="wc-preview-banner dock-grad" id="wcDockPreviewBanner">
      <div class="wc-preview-tb-icons" style="background:rgba(255,255,255,0.09);padding:8px 16px;gap:10px;" id="wcDockPreviewDock">
        <span class="wc-preview-icon" style="background:#38bdf8;" title="Start"></span>
        <span class="wc-preview-icon" style="background:#e2e8f0;" title="Search"></span>
        <span class="wc-preview-icon" style="background:#94a3b8;" title="Task View"></span>
        <span class="wc-preview-icon c1"></span>
        <span class="wc-preview-icon c2"></span>
        <span class="wc-preview-icon c3"></span>
        <span class="wc-preview-icon c4"></span>
        <span class="wc-preview-icon c5"></span>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">MAGNIFY</div>
      <div class="settings-card">
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Size</span><span class="slider-hint-text" id="wcDockSizeVal">${cfg.size}%</span></div>
          <input class="blue-range" id="wcDockSize" type="range" min="110" max="200" step="2" value="${cfg.size}" />
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Spread</span><span class="slider-hint-text" id="wcDockSpreadVal">${cfg.spread} ${cfg.spread === 1 ? "button" : "buttons"}</span></div>
          <input class="blue-range" id="wcDockSpread" type="range" min="1" max="5" step="1" value="${cfg.spread}" />
        </div>
      </div>
      <p class="settings-caption">Point at the picture to try it.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">SAFETY</div>
      <div class="settings-card">
        <div class="settings-row col">
          <button class="wc-safety-btn" data-safety-toggle type="button">
            <span class="settings-title">Turns Itself Off</span>
            <span class="wc-hub-chevron">›</span>
          </button>
          <div class="wc-safety-body is-hidden">
            Tracks pointer hover only while inside the taskbar bounds (0% CPU elsewhere) and eases all taskbar icons cleanly back to 100% when turned off or on exit.
          </div>
        </div>
      </div>
    </div>
  `;
}

function buildTrayIconsHtml(cfg) {
  const hideApps = cfg.enabled && cfg.hide_app_icons;
  const hideQs = cfg.enabled && cfg.hide_quick_settings;
  const hideLang = cfg.enabled && cfg.hide_input_lang;

  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[3].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Hide Tray Icons</span>
            <span class="settings-subtitle">Fewer icons beside the clock. The clock stays, and everything comes back when this is off.</span>
          </div>
        </div>
        ${renderSwitch("wcTrayMaster", cfg.enabled, "Toggle Hide Tray Icons")}
      </div>
    </div>

    <div class="wc-tray-preview">
      <div class="wc-tray-group ${hideApps ? "collapsed" : ""}">
        <span style="font-size:11px;color:#d4d4d8;">^</span>
        <span class="wc-tray-dot" style="background:#38bdf8;"></span>
        <span class="wc-tray-dot" style="background:#f472b6;"></span>
        <span class="wc-tray-dot" style="background:#4ade80;"></span>
      </div>
      <div class="wc-tray-group ${hideQs ? "collapsed" : ""}">
        <span style="font-size:11px;">📶</span>
        <span style="font-size:11px;">🔊</span>
        <span style="font-size:11px;">🔋</span>
      </div>
      <div class="wc-tray-group ${hideLang ? "collapsed" : ""}">
        <span style="font-size:11px;font-weight:600;color:#e4e4e7;">ENG</span>
      </div>
      <div class="wc-tray-clock">
        <span>12:34</span>
        <span>10.12.2026</span>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">HIDE</div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">App Icons</span><span class="settings-subtitle">The apps' icons and the arrow to the hidden ones</span></div>
          ${renderSwitch("wcTrayHideApps", cfg.hide_app_icons, "App Icons")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Network, Sound and Battery</span><span class="settings-subtitle">Win+A still opens Quick Settings</span></div>
          ${renderSwitch("wcTrayHideQs", cfg.hide_quick_settings, "Network, Sound and Battery")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Input Language</span><span class="settings-subtitle">Win+Space still switches it</span></div>
          ${renderSwitch("wcTrayHideLang", cfg.hide_input_lang, "Input Language")}
        </div>
      </div>
      <p class="settings-caption">Each group goes from every taskbar that has a tray. The clock always stays.</p>
    </div>

    <div class="settings-group">
      <div class="settings-section-label">SAFETY</div>
      <div class="settings-card">
        <div class="settings-row col">
          <button class="wc-safety-btn" data-safety-toggle type="button">
            <span class="settings-title">Comes Back by Itself</span>
            <span class="wc-hub-chevron">›</span>
          </button>
          <div class="wc-safety-body is-hidden">
            If Explorer restarts or the app closes unexpectedly, hidden tray groups are automatically restored on next launch.
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <button class="wc-safety-btn" data-safety-toggle type="button">
            <span class="settings-title">Turns Itself Off</span>
            <span class="wc-hub-chevron">›</span>
          </button>
          <div class="wc-safety-body is-hidden">
            Turning off Hide Tray Icons immediately restores every hidden icon group while keeping the taskbar clock untouched.
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindDetailEvents(detail, id, config) {
  const cfg = getWcCfg(config, id);

  document.getElementById("wcBackBtn")?.addEventListener("click", () => {
    activeModuleId = null;
    renderWindowsCustomization(appStateRef?.config || config);
  });

  detail.querySelectorAll("[data-safety-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      btn.parentElement?.querySelector(".wc-safety-body")?.classList.toggle("is-hidden");
    });
  });

  if (id === "transparent_taskbar") {
    document.getElementById("wcTtMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    document.getElementById("wcTtHideLine")?.addEventListener("click", () => patchWc(id, { hide_line: !cfg.hide_line }));
    document.getElementById("wcTtHideTaskbar")?.addEventListener("click", () => patchWc(id, { hide_taskbar: !cfg.hide_taskbar }));
    detail.querySelectorAll("[data-tt-look]").forEach((b) =>
      b.addEventListener("click", () => patchWc(id, { look: b.dataset.ttLook }))
    );
    detail.querySelectorAll("[data-tt-color]").forEach((b) =>
      b.addEventListener("click", () => patchWc(id, { color: b.dataset.ttColor }))
    );
    document.getElementById("wcTtOpacity")?.addEventListener("input", (e) => {
      patchWc(id, { opacity: Number(e.target.value) });
    });

    ["rule_window_open", "rule_maximized", "rule_start_open", "rule_search_open", "rule_task_view_open"].forEach((rk) => {
      document.getElementById(`wcTtRule_${rk}`)?.addEventListener("click", () => {
        const cur = cfg[rk] || { enabled: false, look: "acrylic", color: "#000000", opacity: 80 };
        patchWc(id, { [rk]: { ...cur, enabled: !cur.enabled } });
      });
    });

    detail.querySelectorAll("[data-rule-look]").forEach((b) => {
      b.addEventListener("click", () => {
        const [rk, lk] = b.dataset.ruleLook.split(":");
        const cur = cfg[rk] || {};
        patchWc(id, { [rk]: { ...cur, look: lk } });
      });
    });
    detail.querySelectorAll("[data-rule-color]").forEach((b) => {
      b.addEventListener("click", () => {
        const [rk, hex] = b.dataset.ruleColor.split(":");
        const cur = cfg[rk] || {};
        patchWc(id, { [rk]: { ...cur, color: hex } });
      });
    });
    detail.querySelectorAll("[data-rule-opacity]").forEach((sl) => {
      sl.addEventListener("input", (e) => {
        const rk = sl.dataset.ruleOpacity;
        const cur = cfg[rk] || {};
        patchWc(id, { [rk]: { ...cur, opacity: Number(e.target.value) } });
      });
    });
  } else if (id === "taskbar_styler") {
    document.getElementById("wcStylerMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    detail.querySelectorAll("[data-styler-preset]").forEach((b) =>
      b.addEventListener("click", () => patchWc(id, STYLER_PRESETS[b.dataset.stylerPreset] || {}))
    );
    const bindNum = (elId, key) => {
      document.getElementById(elId)?.addEventListener("input", (e) => patchWc(id, { [key]: Number(e.target.value) }));
    };
    bindNum("wcStylerRadius", "corner_radius");
    bindNum("wcStylerSideMargin", "side_margin");
    bindNum("wcStylerTbMargin", "tb_margin");
    bindNum("wcStylerBtnCorners", "btn_corners");
    bindNum("wcStylerBtnSpacing", "btn_spacing");
    document.getElementById("wcStylerOutline")?.addEventListener("click", () => patchWc(id, { outline: !cfg.outline }));
    document.getElementById("wcStylerHideSep")?.addEventListener("click", () => patchWc(id, { hide_separator: !cfg.hide_separator }));
    document.getElementById("wcStylerNoBg")?.addEventListener("click", () => patchWc(id, { no_bar_bg: !cfg.no_bar_bg }));
    document.getElementById("wcStylerHideSearch")?.addEventListener("click", () => patchWc(id, { hide_search: !cfg.hide_search }));
    document.getElementById("wcStylerHideTaskView")?.addEventListener("click", () => patchWc(id, { hide_task_view: !cfg.hide_task_view }));
    detail.querySelectorAll("[data-styler-pill]").forEach((b) =>
      b.addEventListener("click", () => patchWc(id, { pill: b.dataset.stylerPill }))
    );
    detail.querySelectorAll("[data-styler-ind]").forEach((b) =>
      b.addEventListener("click", () => patchWc(id, { indicator_style: b.dataset.stylerInd }))
    );
    detail.querySelectorAll("[data-styler-ind-color]").forEach((b) =>
      b.addEventListener("click", () => patchWc(id, { indicator_color: b.dataset.stylerIndColor }))
    );
  } else if (id === "dock_animation") {
    document.getElementById("wcDockMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    document.getElementById("wcDockSize")?.addEventListener("input", (e) => patchWc(id, { size: Number(e.target.value) }));
    document.getElementById("wcDockSpread")?.addEventListener("input", (e) => patchWc(id, { spread: Number(e.target.value) }));

    const banner = document.getElementById("wcDockPreviewBanner");
    const icons = Array.from(detail.querySelectorAll("#wcDockPreviewDock .wc-preview-icon"));
    banner?.addEventListener("mousemove", (e) => {
      const peak = (cfg.size || 140) / 100;
      const spreadPx = (cfg.spread || 2) * 28;
      icons.forEach((ic) => {
        const r = ic.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const dist = Math.abs(e.clientX - cx);
        const factor = Math.exp(-(dist * dist) / (2 * spreadPx * spreadPx));
        const sc = 1 + (peak - 1) * factor;
        ic.style.transform = `scale(${sc.toFixed(3)}) translateY(${(-(sc - 1) * 10).toFixed(1)}px)`;
      });
    });
    banner?.addEventListener("mouseleave", () => {
      icons.forEach((ic) => {
        ic.style.transform = "scale(1)";
      });
    });
  } else if (id === "tray_icons") {
    document.getElementById("wcTrayMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    document.getElementById("wcTrayHideApps")?.addEventListener("click", () => patchWc(id, { hide_app_icons: !cfg.hide_app_icons }));
    document.getElementById("wcTrayHideQs")?.addEventListener("click", () => patchWc(id, { hide_quick_settings: !cfg.hide_quick_settings }));
    document.getElementById("wcTrayHideLang")?.addEventListener("click", () => patchWc(id, { hide_input_lang: !cfg.hide_input_lang }));
  } else if (id === "taskbar_clock") {
    document.getElementById("wcClockMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    detail.querySelectorAll("[data-clock-time]").forEach((b) => b.addEventListener("click", () => patchWc(id, { time_format: b.dataset.clockTime })));
    document.getElementById("wcClockSeconds")?.addEventListener("click", () => patchWc(id, { show_seconds: !cfg.show_seconds }));
    document.getElementById("wcClockDate")?.addEventListener("change", (e) => patchWc(id, { date_format: e.target.value }));
    document.getElementById("wcClockAlso")?.addEventListener("change", (e) => patchWc(id, { also_show: e.target.value }));
    document.getElementById("wcClockWeight")?.addEventListener("change", (e) => patchWc(id, { weight: e.target.value }));
    document.getElementById("wcClockSize")?.addEventListener("change", (e) => patchWc(id, { text_size: e.target.value }));
  } else if (id === "system_info") {
    document.getElementById("wcSysMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    ["show_cpu", "show_gpu", "show_memory", "show_vram", "show_gpu_temp", "mini_graphs"].forEach((k) => {
      document.getElementById(`wcSys_${k}`)?.addEventListener("click", () => patchWc(id, { [k]: !cfg[k] }));
    });
  } else if (id === "island_media" || id === "fluent_player" || id === "music_lounge") {
    document.getElementById("wcMediaMaster")?.addEventListener("click", async () => {
      const next = !cfg.enabled;
      if (next && appStateRef) {
        const others = ["island_media", "fluent_player", "music_lounge"].filter((k) => k !== id);
        for (const o of others) {
          await patchWc(o, { enabled: false });
        }
      }
      await patchWc(id, { enabled: next });
    });
    detail.querySelectorAll("[data-media-place]").forEach((b) => b.addEventListener("click", () => patchWc(id, { place: b.dataset.mediaPlace })));
    document.getElementById("wcMediaCover")?.addEventListener("click", () => patchWc(id, { show_cover: !cfg.show_cover }));
    document.getElementById("wcMediaProgress")?.addEventListener("click", () => patchWc(id, { show_progress: !cfg.show_progress }));
    detail.querySelectorAll("[data-media-size]").forEach((b) => b.addEventListener("click", () => patchWc(id, { size: b.dataset.mediaSize })));
  } else if (id === "taskbar_battery") {
    document.getElementById("wcBatMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    ["show_headphones", "show_mice", "show_keyboards", "show_controllers", "show_phones", "show_others", "connected_only"].forEach((k) => {
      document.getElementById(`wcBat_${k}`)?.addEventListener("click", () => patchWc(id, { [k]: !cfg[k] }));
    });
    detail.querySelectorAll("[data-bat-low]").forEach((b) => b.addEventListener("click", () => patchWc(id, { low_at: Number(b.dataset.batLow) })));
    detail.querySelectorAll("[data-bat-color]").forEach((b) => b.addEventListener("click", () => patchWc(id, { low_color: b.dataset.batColor })));
  } else if (id === "start_menu") {
    document.getElementById("wcSmMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    detail.querySelectorAll("[data-sm-theme]").forEach((b) =>
      b.addEventListener("click", () => patchWc(id, START_MENU_PRESETS[b.dataset.smTheme] || {}))
    );
    detail.querySelectorAll("[data-sm-bg]").forEach((b) => b.addEventListener("click", () => patchWc(id, { background: b.dataset.smBg })));
    document.getElementById("wcSmTrans")?.addEventListener("input", (e) => patchWc(id, { transparency: Number(e.target.value) }));
    document.getElementById("wcSmWallCol")?.addEventListener("click", () => patchWc(id, { wallpaper_color: !cfg.wallpaper_color }));
    document.getElementById("wcSmCorners")?.addEventListener("input", (e) => patchWc(id, { corners: Number(e.target.value) }));
    ["hide_recommended", "hide_search", "hide_account", "hide_power"].forEach((k) => {
      document.getElementById(`wcSm_${k}`)?.addEventListener("click", () => patchWc(id, { [k]: !cfg[k] }));
    });
  } else if (id === "translucent_windows") {
    document.getElementById("wcTwMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    detail.querySelectorAll("[data-tw-bd]").forEach((b) => b.addEventListener("click", () => patchWc(id, { backdrop: b.dataset.twBd })));
    document.getElementById("wcTwCtx")?.addEventListener("click", () => patchWc(id, { context_menus: !cfg.context_menus }));
    detail.querySelectorAll("[data-tw-apply]").forEach((b) => b.addEventListener("click", () => patchWc(id, { apply_to: b.dataset.twApply })));
    detail.querySelectorAll("[data-tw-rm]").forEach((b) =>
      b.addEventListener("click", () => {
        const nextApps = (cfg.apps || []).filter((x) => x !== b.dataset.twRm);
        patchWc(id, { apps: nextApps });
      })
    );
    document.getElementById("wcTwBrowse")?.addEventListener("click", async () => {
      if (!isTauri) return;
      const exe = await invoke("pick_exe_file").catch(() => null);
      if (exe) {
        const set = new Set([...(cfg.apps || []), exe.toLowerCase()]);
        patchWc(id, { apps: Array.from(set) });
      }
    });
    document.getElementById("wcTwRunning")?.addEventListener("click", async () => {
      const apps = isTauri ? await invoke("get_running_apps").catch(() => []) : [];
      const modal = document.createElement("div");
      modal.className = "wc-modal-backdrop";
      modal.innerHTML = `
        <div class="wc-modal-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="settings-title">Running Apps</span>
            <button class="wc-back-pill" id="wcModalClose" type="button">Close</button>
          </div>
          ${apps.length ? apps.map((a) => `<button class="wc-hub-card" data-pick-exe="${a.exe}" type="button"><span class="wc-hub-title">${a.exe}</span><span class="wc-hub-status">${a.title.slice(0, 26)}</span></button>`).join("") : `<span class="settings-subtitle">No eligible running apps found.</span>`}
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector("#wcModalClose")?.addEventListener("click", () => modal.remove());
      modal.querySelectorAll("[data-pick-exe]").forEach((b) =>
        b.addEventListener("click", () => {
          const set = new Set([...(cfg.apps || []), b.dataset.pickExe]);
          patchWc(id, { apps: Array.from(set) });
          modal.remove();
        })
      );
    });
    document.getElementById("wcTwWarning")?.addEventListener("click", () => {
      const modal = document.createElement("div");
      modal.className = "wc-modal-backdrop";
      modal.innerHTML = `
        <div class="wc-modal-card">
          <span class="settings-title">Translucent Windows — Good to Know</span>
          <p class="settings-subtitle" style="line-height:1.5;">This feature applies Windows 11 DWM backdrop attributes (Mica, Mica Alt, Acrylic) to classic desktop windows. Elevated apps, fullscreen games, anti-cheat processes, and Windows shell components are always excluded. If 3 styled apps close unexpectedly within 10 minutes, the safety fuse turns it off automatically.</p>
          <button class="wc-back-pill" id="wcWarnClose" type="button">Got it</button>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector("#wcWarnClose")?.addEventListener("click", () => modal.remove());
    });
  } else if (id === "cursors") {
    detail.querySelectorAll("[data-cur-style]").forEach((b) => b.addEventListener("click", () => patchWc(id, { style: b.dataset.curStyle })));
    detail.querySelectorAll("[data-cur-color]").forEach((b) => b.addEventListener("click", () => patchWc(id, { color: b.dataset.curColor })));
    document.getElementById("wcCurUseDefault")?.addEventListener("click", () => patchWc(id, { style: "default" }));
    document.getElementById("wcCurOpenWin")?.addEventListener("click", () => isTauri && invoke("open_mouse_pointer_settings").catch(() => {}));
    document.getElementById("wcCurImport")?.addEventListener("click", async () => {
      if (!isTauri) return;
      const pack = await invoke("import_cursor_pack").catch(() => null);
      if (pack) {
        const nextPacks = [...(cfg.packs || []), pack];
        patchWc(id, { packs: nextPacks, style: pack.id });
      }
    });
    detail.querySelectorAll("[data-cur-rm-pack]").forEach((b) =>
      b.addEventListener("click", () => {
        const pid = b.dataset.curRmPack;
        const nextPacks = (cfg.packs || []).filter((p) => p.id !== pid);
        patchWc(id, { packs: nextPacks, style: cfg.style === pid ? "default" : cfg.style });
      })
    );
  } else if (id === "lighting") {
    document.getElementById("wcLightMaster")?.addEventListener("click", () => patchWc(id, { enabled: !cfg.enabled }));
    detail.querySelectorAll("[data-light-eff]").forEach((b) => b.addEventListener("click", () => patchWc(id, { effect: b.dataset.lightEff })));
    document.getElementById("wcLightBright")?.addEventListener("input", (e) => patchWc(id, { brightness: Number(e.target.value) }));
    document.getElementById("wcLightYourCols")?.addEventListener("click", () => patchWc(id, { your_colors: !cfg.your_colors }));
    detail.querySelectorAll("[data-light-mov]").forEach((b) => b.addEventListener("click", () => patchWc(id, { movement: b.dataset.lightMov })));
    document.getElementById("wcLightLocate")?.addEventListener("click", async () => {
      if (!isTauri) return;
      const p = await invoke("locate_openrgb_exe").catch(() => null);
      if (p) patchWc(id, { exe_path: p });
    });
    document.getElementById("wcLightGet")?.addEventListener("click", async () => {
      if (!isTauri || openRgbDownloading) return;
      openRgbDownloading = true;
      renderWindowsCustomization(appStateRef?.config || config);
      try {
        const exe = await invoke("download_openrgb");
        if (exe) await patchWc(id, { exe_path: exe });
      } finally {
        openRgbDownloading = false;
        renderWindowsCustomization(appStateRef?.config || config);
      }
    });
    document.getElementById("wcLightWeb")?.addEventListener("click", () => isTauri && invoke("open_openrgb_website").catch(() => {}));
  }
}

function buildTaskbarClockHtml(cfg) {
  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[4].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Customize the Clock</span>
            <span class="settings-subtitle">Writes the taskbar clock's lines</span>
          </div>
        </div>
        ${renderSwitch("wcClockMaster", cfg.enabled, "Customize the Clock")}
      </div>
    </div>
    <div class="wc-tray-preview">
      <div class="wc-tray-clock" style="font-weight:${cfg.weight === "bold" ? 800 : cfg.weight === "light" ? 300 : 600};">
        <span>${cfg.time_format === "24h" ? (cfg.show_seconds ? "18:42:10" : "18:42") : (cfg.show_seconds ? "6:42:10 PM" : "6:42 PM")}</span>
        ${cfg.date_format !== "hidden" ? `<span>${cfg.date_format === "iso" ? "2026-12-23" : cfg.date_format === "mon_day" ? "Dec 23" : "12/23/2026"}</span>` : ""}
        ${cfg.also_show !== "nothing" ? `<span style="font-size:9px;color:#38bdf8;">${cfg.also_show.toUpperCase()}</span>` : ""}
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">CLOCK</div>
      <div class="settings-card">
        <div class="settings-row">
          <span class="settings-title">Time</span>
          <div class="seg-control">
            ${[["auto", "Auto"], ["12h", "12-Hour"], ["24h", "24-Hour"]].map(([v, l]) => `<button class="seg-btn ${cfg.time_format === v ? "active" : ""}" data-clock-time="${v}" type="button">${l}</button>`).join("")}
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Show Seconds</span><span class="settings-subtitle">The clock then changes every second</span></div>
          ${renderSwitch("wcClockSeconds", cfg.show_seconds, "Show Seconds")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Date</span><span class="settings-subtitle">The line under the time</span></div>
          <select class="dark-select" id="wcClockDate">
            <option value="short_us" ${cfg.date_format === "short_us" ? "selected" : ""}>12/23/2026</option>
            <option value="short_eu" ${cfg.date_format === "short_eu" ? "selected" : ""}>23/12/2026</option>
            <option value="mon_day" ${cfg.date_format === "mon_day" ? "selected" : ""}>Dec 23</option>
            <option value="wk_mon_day" ${cfg.date_format === "wk_mon_day" ? "selected" : ""}>Wed, Dec 23</option>
            <option value="iso" ${cfg.date_format === "iso" ? "selected" : ""}>2026-12-23</option>
            <option value="hidden" ${cfg.date_format === "hidden" ? "selected" : ""}>Hidden</option>
          </select>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Also Show</span><span class="settings-subtitle">One more thing on the clock</span></div>
          <select class="dark-select" id="wcClockAlso">
            <option value="nothing" ${cfg.also_show === "nothing" ? "selected" : ""}>Nothing</option>
            <option value="weekday" ${cfg.also_show === "weekday" ? "selected" : ""}>Weekday</option>
            <option value="week_num" ${cfg.also_show === "week_num" ? "selected" : ""}>Week Number</option>
            <option value="battery" ${cfg.also_show === "battery" ? "selected" : ""}>Battery %</option>
            <option value="cpu" ${cfg.also_show === "cpu" ? "selected" : ""}>CPU %</option>
            <option value="weather" ${cfg.also_show === "weather" ? "selected" : ""}>Weather</option>
          </select>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-title">Weight</span>
          <select class="dark-select" id="wcClockWeight">
            ${["as_windows", "light", "regular", "medium", "semibold", "bold"].map((w) => `<option value="${w}" ${cfg.weight === w ? "selected" : ""}>${w === "as_windows" ? "As Windows" : w[0].toUpperCase() + w.slice(1)}</option>`).join("")}
          </select>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Text Size</span><span class="settings-subtitle">Three lines stay small enough to fit</span></div>
          <select class="dark-select" id="wcClockSize">
            ${["as_windows", "compact", "small", "normal", "large"].map((sz) => `<option value="${sz}" ${cfg.text_size === sz ? "selected" : ""}>${sz === "as_windows" ? "As Windows" : sz[0].toUpperCase() + sz.slice(1)}</option>`).join("")}
          </select>
        </div>
      </div>
      <p class="settings-caption">The clock at the end of the taskbar in custom formats, with one more thing on it if you like. Windows' own clock comes back when it's off.</p>
    </div>
  `;
}

function buildSystemInfoHtml(cfg) {
  const rows = [
    ["show_cpu", "CPU", "How busy the processor is"],
    ["show_gpu", "GPU", "How busy the graphics card is"],
    ["show_memory", "Memory", "How much of the memory is in use"],
    ["show_vram", "Video Memory", "The graphics card's own memory in use"],
    ["show_gpu_temp", "GPU Temperature", "Where the graphics driver tells it. Windows tells no CPU temperature."],
    ["mini_graphs", "Mini Graphs", "The last half minute behind each reading"],
  ];
  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[5].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Show System Info</span>
            <span class="settings-subtitle">In the taskbar, beside the tray</span>
          </div>
        </div>
        ${renderSwitch("wcSysMaster", cfg.enabled, "Show System Info")}
      </div>
    </div>
    <div class="wc-sysinfo-strip">
      ${cfg.show_cpu ? `<div class="wc-sys-pill">${cfg.mini_graphs ? '<span class="wc-sys-spark"></span>' : ""}<span class="wc-sys-k">CPU</span><span class="wc-sys-v">18%</span></div>` : ""}
      ${cfg.show_gpu ? `<div class="wc-sys-pill">${cfg.mini_graphs ? '<span class="wc-sys-spark"></span>' : ""}<span class="wc-sys-k">GPU</span><span class="wc-sys-v">12%</span></div>` : ""}
      ${cfg.show_memory ? `<div class="wc-sys-pill">${cfg.mini_graphs ? '<span class="wc-sys-spark"></span>' : ""}<span class="wc-sys-k">RAM</span><span class="wc-sys-v">54%</span></div>` : ""}
      ${cfg.show_vram ? `<div class="wc-sys-pill">${cfg.mini_graphs ? '<span class="wc-sys-spark"></span>' : ""}<span class="wc-sys-k">VRAM</span><span class="wc-sys-v">2.1G</span></div>` : ""}
      ${cfg.show_gpu_temp ? `<div class="wc-sys-pill"><span class="wc-sys-k">TEMP</span><span class="wc-sys-v">49°C</span></div>` : ""}
    </div>
    <div class="settings-group">
      <div class="settings-section-label">SYSTEM INFO</div>
      <div class="settings-card">
        ${rows
          .map(
            ([k, t, sub], i) => `
          ${i > 0 ? '<div class="settings-divider"></div>' : ""}
          <div class="settings-row">
            <div class="settings-text"><span class="settings-title">${t}</span><span class="settings-subtitle">${sub}</span></div>
            ${renderSwitch(`wcSys_${k}`, cfg[k], t)}
          </div>
        `
          )
          .join("")}
      </div>
      <p class="settings-caption">Small readings at the tray's left, read once a second while they show.</p>
    </div>
  `;
}

function buildTaskbarMediaHtml(cfg, id) {
  const meta =
    id === "island_media"
      ? { title: "Island Media Controls", sub: "The song and its controls in a black pill, as the island", coverSub: "The song's cover, or a note when it has none", cls: "wc-media-pill", artCls: "round", icon: WC_MODULES[6].icon }
      : id === "fluent_player"
      ? { title: "Taskbar Fluent Media Player", sub: "Cover, song and controls in the taskbar, in the Windows 11 style", coverSub: "The song's cover, or a note when it has none", cls: "wc-media-fluent", artCls: "", icon: WC_MODULES[7].icon }
      : { title: "Taskbar Music Lounge", sub: "A card in the taskbar with the cover turning as a record", coverSub: "The cover as a record, turning while the song plays", cls: "wc-media-lounge", artCls: "vinyl", icon: WC_MODULES[8].icon };

  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${meta.icon}</div>
          <div class="settings-text">
            <span class="settings-title">${meta.title}</span>
            <span class="settings-subtitle">${meta.sub}</span>
          </div>
        </div>
        ${renderSwitch("wcMediaMaster", cfg.enabled, meta.title)}
      </div>
    </div>
    <div class="wc-preview-banner">
      <div class="wc-preview-taskbar" style="justify-content:${cfg.place === "after_apps" ? "flex-start" : "flex-end"};background:rgba(16,18,24,0.75);">
        <div class="${meta.cls}" style="transform:scale(${cfg.size === "small" ? 0.88 : cfg.size === "large" ? 1.08 : 1});">
          ${cfg.show_cover ? `<span class="wc-media-art ${meta.artCls}"></span>` : ""}
          <div class="wc-media-meta"><span class="wc-media-t">Golden Hour</span><span class="wc-media-a">JVKE</span></div>
          <div class="wc-media-ctrls"><span>⏮</span><span>⏸</span><span>⏭</span></div>
          ${cfg.show_progress ? '<span class="wc-media-prog"></span>' : ""}
        </div>
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">IN THE TASKBAR</div>
      <div class="settings-card">
        <div class="settings-row">
          <span class="settings-title">Place</span>
          <div class="seg-control">
            <button class="seg-btn ${cfg.place === "by_tray" ? "active" : ""}" data-media-place="by_tray" type="button">By the Tray</button>
            <button class="seg-btn ${cfg.place === "after_apps" ? "active" : ""}" data-media-place="after_apps" type="button">After the Apps</button>
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Show Cover</span><span class="settings-subtitle">${meta.coverSub}</span></div>
          ${renderSwitch("wcMediaCover", cfg.show_cover, "Show Cover")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Show Progress</span><span class="settings-subtitle">A line that fills as the song plays</span></div>
          ${renderSwitch("wcMediaProgress", cfg.show_progress, "Show Progress")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-title">Size</span>
          <div class="seg-control">
            ${["small", "medium", "large"].map((sz) => `<button class="seg-btn ${cfg.size === sz ? "active" : ""}" data-media-size="${sz}" type="button">${sz[0].toUpperCase() + sz.slice(1)}</button>`).join("")}
          </div>
        </div>
      </div>
      <p class="settings-caption">Play, pause and skip from the taskbar. A click on the cover opens the island, or the player while the island is away.</p>
    </div>
  `;
}

function buildTaskbarBatteryHtml(cfg) {
  const devs = [
    ["show_headphones", "Headphones"],
    ["show_mice", "Mice"],
    ["show_keyboards", "Keyboards"],
    ["show_controllers", "Game Controllers"],
    ["show_phones", "Phones"],
    ["show_others", "Others"],
  ];
  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[9].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Taskbar Wireless Battery</span>
            <span class="settings-subtitle">Your wireless devices' charge in the taskbar</span>
          </div>
        </div>
        ${renderSwitch("wcBatMaster", cfg.enabled, "Taskbar Wireless Battery")}
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">DEVICES</div>
      <div class="settings-card">
        ${devs
          .map(
            ([k, l], i) => `
          ${i > 0 ? '<div class="settings-divider"></div>' : ""}
          <div class="settings-row"><span class="settings-title">${l}</span>${renderSwitch(`wcBat_${k}`, cfg[k], l)}</div>
        `
          )
          .join("")}
      </div>
      <p class="settings-caption">The kinds of device shown. Windows tells most Bluetooth devices' charge, USB ones report directly; AirPods' comes from the island.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">SHOW</div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Connected Only</span><span class="settings-subtitle">Off: paired devices that are away too, dimmed</span></div>
          ${renderSwitch("wcBat_connected_only", cfg.connected_only, "Connected Only")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-title">Low At</span>
          <div class="seg-control">
            ${[10, 15, 20, 25, 30].map((v) => `<button class="seg-btn ${cfg.low_at === v ? "active" : ""}" data-bat-low="${v}" type="button">${v}%</button>`).join("")}
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-title">Low Colour</span>
          <div class="seg-control">
            ${["amber", "orange", "red", "pink"].map((c) => `<button class="seg-btn ${cfg.low_color === c ? "active" : ""}" data-bat-color="${c}" type="button">${c[0].toUpperCase() + c.slice(1)}</button>`).join("")}
          </div>
        </div>
      </div>
    </div>
  `;
}

function buildStartMenuHtml(cfg) {
  const smBg =
    cfg.background === "windows"
      ? "rgba(24,24,28,0.92)"
      : cfg.background === "clear"
      ? hexToRgba(cfg.wallpaper_color ? "#2a1e38" : "#141418", Math.max(15, 100 - cfg.transparency))
      : `${hexToRgba(cfg.wallpaper_color ? "#2b1d3d" : "#161822", Math.max(25, 100 - cfg.transparency))}; backdrop-filter: blur(18px);`;

  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[10].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Start Menu Styler</span>
            <span class="settings-subtitle">Windows 11's Start menu in a look of your own. Windows' own comes back when it's off or the app quits.</span>
          </div>
        </div>
        ${renderSwitch("wcSmMaster", cfg.enabled, "Start Menu Styler")}
      </div>
    </div>
    <div class="wc-sm-preview-bg">
      <div class="wc-sm-mock" style="background:${smBg};border-radius:${cfg.corners}px;">
        ${cfg.hide_search ? "" : '<div class="wc-sm-search">Search for apps, settings...</div>'}
        <div class="wc-sm-pins">${new Array(8).fill('<div class="wc-sm-pin"></div>').join("")}</div>
        ${cfg.hide_recommended ? "" : '<div class="wc-sm-rec">Recommended</div>'}
        <div class="wc-sm-foot">
          <span>${cfg.hide_account ? "" : "User"}</span>
          <span>${cfg.hide_power ? "" : "⏻"}</span>
        </div>
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">THEMES</div>
      <div class="settings-card">
        <div class="settings-row col">
          <div class="wc-theme-5">
            ${[["translucent", "Translucent"], ["compact", "Compact"], ["rounded", "Rounded"], ["minimal", "Minimal"], ["signature", "Signature"]].map(([v, l]) => `<button class="wc-look-tile ${cfg.theme === v ? "selected" : ""}" data-sm-theme="${v}" type="button"><span class="wc-look-swatch acrylic"></span><span class="wc-look-name">${l}</span></button>`).join("")}
          </div>
        </div>
      </div>
      <p class="settings-caption">A theme sets everything below. Change any of it to make it your own.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">LOOK</div>
      <div class="settings-card">
        <div class="settings-row">
          <span class="settings-title">Background</span>
          <div class="seg-control">
            ${[["windows", "Windows"], ["acrylic", "Acrylic"], ["clear", "Clear"]].map(([v, l]) => `<button class="seg-btn ${cfg.background === v ? "active" : ""}" data-sm-bg="${v}" type="button">${l}</button>`).join("")}
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Transparency</span><span class="slider-hint-text">${cfg.transparency}%</span></div>
          <input class="blue-range" id="wcSmTrans" type="range" min="0" max="100" step="1" value="${cfg.transparency}" />
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Wallpaper Colour</span><span class="settings-subtitle">The background takes your desktop picture's colour</span></div>
          ${renderSwitch("wcSmWallCol", cfg.wallpaper_color, "Wallpaper Colour")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Corners</span><span class="slider-hint-text">${cfg.corners} px</span></div>
          <input class="blue-range" id="wcSmCorners" type="range" min="0" max="32" step="1" value="${cfg.corners}" />
        </div>
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">HIDE</div>
      <div class="settings-card">
        ${[["hide_recommended", "Recommended", "The recent files and apps Windows suggests"], ["hide_search", "Search Box", "Typing in Start still searches"], ["hide_account", "Account", "Your picture and name at the bottom"], ["hide_power", "Power Button", "Sleep, Shut Down and Restart stay in Ctrl+Alt+Delete"]]
          .map(([k, t, s], i) => `${i > 0 ? '<div class="settings-divider"></div>' : ""}<div class="settings-row"><div class="settings-text"><span class="settings-title">${t}</span><span class="settings-subtitle">${s}</span></div>${renderSwitch(`wcSm_${k}`, cfg[k], t)}</div>`)
          .join("")}
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">SAFETY</div>
      <div class="settings-card">
        <div class="settings-row col">
          <button class="wc-safety-btn" data-safety-toggle type="button"><span class="settings-title">Turns Itself Off</span><span class="wc-hub-chevron">›</span></button>
          <div class="wc-safety-body is-hidden">Restores Windows 11's native Start Menu backdrop, corners, and layout preferences immediately when disabled or on app exit.</div>
        </div>
      </div>
    </div>
  `;
}

function buildTranslucentWindowsHtml(cfg) {
  const apps = cfg.apps || [];
  const emptyText = cfg.apply_to === "only_these" ? "No apps chosen yet — add one below" : "No apps left out — add one below";
  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[11].icon}</div>
          <div class="settings-text"><span class="settings-title">Translucent Windows</span></div>
        </div>
        ${renderSwitch("wcTwMaster", cfg.enabled, "Translucent Windows")}
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">BACKDROP</div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Backdrop</span><span class="settings-subtitle">The wallpaper's colour, softly, as in Settings</span></div>
          <div class="seg-control">
            ${[["mica", "Mica"], ["mica_alt", "Mica Alt"], ["acrylic", "Acrylic"]].map(([v, l]) => `<button class="seg-btn ${cfg.backdrop === v ? "active" : ""}" data-tw-bd="${v}" type="button">${l}</button>`).join("")}
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Context Menus</span><span class="settings-subtitle">Right-click menus see-through too, in dark mode</span></div>
          ${renderSwitch("wcTwCtx", cfg.context_menus, "Context Menus")}
        </div>
      </div>
      <p class="settings-caption">The material Windows draws behind a window, with your wallpaper showing through. Classic apps with Windows' own title bar change. Browsers, Electron and Store apps and Office keep their own look; apps built with WinForms or WPF change in the title bar only.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">APPS</div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Apply To</span><span class="settings-subtitle">${cfg.apply_to === "only_these" ? "Only the apps listed below" : "Every app except those below"}</span></div>
          <div class="seg-control">
            <button class="seg-btn ${cfg.apply_to !== "only_these" ? "active" : ""}" data-tw-apply="all_except" type="button">All Except These</button>
            <button class="seg-btn ${cfg.apply_to === "only_these" ? "active" : ""}" data-tw-apply="only_these" type="button">Only These</button>
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          ${apps.length ? apps.map((exe) => `<div class="wc-app-chip"><span>${exe}</span><button class="wc-back-pill" data-tw-rm="${exe}" type="button">×</button></div>`).join("") : `<span class="settings-subtitle">${emptyText}</span>`}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-title">Add an App</span>
          <div style="display:flex;gap:8px;">
            <button class="wc-back-pill" id="wcTwRunning" type="button">Running App...</button>
            <button class="wc-back-pill" id="wcTwBrowse" type="button">Browse...</button>
          </div>
        </div>
      </div>
      <p class="settings-caption">Always leaves alone games with anti-cheat, Windows' own parts, apps running as administrator and full-screen apps.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">SAFETY</div>
      <div class="settings-card">
        <div class="settings-row"><span class="settings-title">Status</span><span class="slider-hint-text">${cfg.enabled ? "Active" : "Off"}</span></div>
        <div class="settings-divider"></div>
        <div class="settings-row"><div class="settings-text"><span class="settings-title">Turns Itself Off</span><span class="settings-subtitle">An app that crashes with it is left alone from then on, and three crashes in ten minutes turn it off</span></div><span style="color:#0a84ff;font-weight:700;">✓</span></div>
        <div class="settings-divider"></div>
        <div class="settings-row"><div class="settings-text"><span class="settings-title">The Warning</span><span class="settings-subtitle">What it does to other apps, and what can go wrong</span></div><button class="wc-back-pill" id="wcTwWarning" type="button">Show</button></div>
      </div>
      <p class="settings-caption">Every window goes back as it was when it's turned off, when the app quits and if the app stops.</p>
    </div>
  `;
}

function buildCursorsHtml(cfg) {
  const roles = [
    ["Normal Select", "↖"], ["Help Select", "↖?"], ["Working in Background", "◌"], ["Busy", "◎"],
    ["Precision Select", "┼"], ["Text Select", "I"], ["Handwriting", "✎"], ["Unavailable", "⊘"],
    ["Vertical Resize", "↕"], ["Horizontal Resize", "↔"], ["Diagonal Resize 1", "⤢"], ["Diagonal Resize 2", "⤡"],
    ["Move", "✥"], ["Alternate Select", "↑"], ["Link Select", "👆"], ["Location Select", "⌖"], ["Person Select", "👤"],
  ];
  const styles = [
    ["default", "Windows Default"], ["vinyl", "Vinyl"], ["soft", "Soft"], ["classic", "Classic Crisp"],
    ["fluent", "Fluent"], ["neon", "Neon"], ["accent", "Accent"],
  ];
  const packs = cfg.packs || [];
  return `
    <div class="settings-group">
      <div class="settings-section-label">PREVIEW</div>
      <div class="wc-cursor-preview">
        ${roles.map(([name, glyph], idx) => `<div class="wc-cur-item ${idx === 2 || idx === 3 ? "spin" : ""}" title="${name}" style="color:${cfg.color === "light" ? "#ffffff" : "#111114"};"><span>${glyph}</span></div>`).join("")}
      </div>
      <p class="settings-caption">Your pointers as Windows will show them. Busy and Working in Background turn as they will. Point at one for its name.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">POINTER STYLE</div>
      <div class="settings-card">
        <div class="settings-row col">
          <div class="wc-look-grid">
            ${styles.map(([v, l]) => `<button class="wc-look-tile ${cfg.style === v ? "selected" : ""}" data-cur-style="${v}" type="button"><span class="wc-look-swatch ${v === "neon" ? "beat" : v === "accent" ? "album" : "normal"}"></span><span class="wc-look-name">${l}</span></button>`).join("")}
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Pointer Color</span><span class="settings-subtitle">For built-in sets</span></div>
          <div class="seg-control">
            <button class="seg-btn ${cfg.color === "light" ? "active" : ""}" data-cur-color="light" type="button">Light</button>
            <button class="seg-btn ${cfg.color !== "light" ? "active" : ""}" data-cur-color="dark" type="button">Dark</button>
          </div>
        </div>
      </div>
      <p class="settings-caption">Draws its sets on this PC, sharp at every pointer size and display scale. Windows Default puts back the pointers you had.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">IMPORTED PACKS</div>
      <div class="settings-card">
        <div class="settings-row col">
          ${packs.length ? packs.map((p) => `<div class="wc-app-chip"><button class="wc-back-pill" data-cur-style="${p.id}" type="button">${p.name}</button><button class="wc-back-pill" data-cur-rm-pack="${p.id}" type="button">×</button></div>`).join("") : `<span class="settings-subtitle">No packs imported yet</span>`}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Import a Pack</span><span class="settings-subtitle">Pick its install.inf, its .zip, or one of its pointer files</span></div>
          <button class="wc-back-pill" id="wcCurImport" type="button">Import...</button>
        </div>
      </div>
      <p class="settings-caption">Use a pointer pack you downloaded: a folder or .zip with .cur and .ani files, usually with an install.inf. Copies the pointers; it never runs the pack's installer.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">SIZE</div>
      <div class="settings-card">
        <div class="settings-row"><span class="settings-title">Pointer Size</span><button class="wc-back-pill" id="wcCurOpenWin" type="button">Open Settings</button></div>
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">SAFETY</div>
      <div class="settings-card">
        <div class="settings-row"><span class="settings-title">Status</span><span class="slider-hint-text">${cfg.style === "default" ? "Your own pointers" : cfg.style}</span></div>
        <div class="settings-divider"></div>
        <div class="settings-row"><div class="settings-text"><span class="settings-title">Put Back</span><span class="settings-subtitle">Your own pointers come back when you pick Windows Default, quit or uninstall. A pointer you change in Windows stays yours.</span></div><button class="wc-back-pill" id="wcCurUseDefault" type="button">Use Windows Default</button></div>
        <div class="settings-divider"></div>
        <div class="settings-row"><div class="settings-text"><span class="settings-title">Fuse</span><span class="settings-subtitle">If applying fails three times in ten minutes, turns its pointers off</span></div><span style="color:#0a84ff;font-weight:700;">✓</span></div>
      </div>
      <p class="settings-caption">Writes down your pointers before it changes them, and puts them back exactly.</p>
    </div>
  `;
}

function buildLightingHtml(cfg) {
  const dots = ["#f472b6", "#fb7185", "#fbbf24", "#34d399", "#38bdf8", "#818cf8", "#a78bfa", "#f472b6", "#fb7185", "#38bdf8"];
  const effects = [
    ["beat_pulse", "Beat Pulse", "A flash on every beat"],
    ["cover_colors", "Cover Colours", "The cover's colours, drifting slowly"],
    ["calm", "Calm", "A slow breath in one colour"],
  ];
  const statusText = openRgbDownloading
    ? "Downloading OpenRGB..."
    : openRgbStatus.connected
    ? `Connected to OpenRGB SDK — ${openRgbStatus.device_count} devices ready`
    : openRgbStatus.installed
    ? "OpenRGB ready"
    : "OpenRGB isn't on this PC. Can download it (22 MB) from its official releases, or use a copy you already have.";

  return `
    <div class="settings-card">
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="master-island-icon ${cfg.enabled ? "is-on" : ""}">${WC_MODULES[13].icon}</div>
          <div class="settings-text">
            <span class="settings-title">Light to the Music</span>
            <span class="settings-subtitle">Your PC's RGB lights follow the music, through OpenRGB</span>
          </div>
        </div>
        ${renderSwitch("wcLightMaster", cfg.enabled, "Light to the Music")}
      </div>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">OPENRGB</div>
      <div class="settings-card">
        <div class="settings-row col">
          <span class="settings-title">Status</span>
          <span class="settings-subtitle">${statusText}</span>
          <div style="display:flex;gap:8px;margin-top:6px;">
            <button class="wc-back-pill" style="background:#0a84ff;border-color:#0a84ff;color:#fff;" id="wcLightGet" type="button">${openRgbDownloading ? "Downloading..." : "Get OpenRGB"}</button>
            <button class="wc-back-pill" id="wcLightLocate" type="button">Locate...</button>
          </div>
        </div>
      </div>
      <p class="settings-caption">The free program it talks to your lights through. Starts it while the switch is on and ends it when it's off; one you started yourself is left as it is.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">EFFECT</div>
      <div class="settings-card">
        <div class="settings-row col" style="gap:8px;">
          ${effects
            .map(
              ([id, t, s]) => `
            <button class="wc-led-row ${cfg.effect === id ? "selected" : ""}" data-light-eff="${id}" type="button">
              <div class="settings-text"><span class="settings-title">${t}</span><span class="settings-subtitle">${s}</span></div>
              <div class="wc-led-dots">${dots.map((c, idx) => `<span class="wc-led-dot" style="background:${c};animation-delay:${idx * 0.12}s;"></span>`).join("")}</div>
            </button>
          `
            )
            .join("")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row col">
          <div class="settings-row-head"><span class="settings-title">Brightness</span><span class="slider-hint-text">${cfg.brightness}%</span></div>
          <input class="blue-range" id="wcLightBright" type="range" min="0" max="100" step="1" value="${cfg.brightness}" />
        </div>
      </div>
      <p class="settings-caption">How the lights move with the song. The colours come from its cover.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">YOUR COLOURS</div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Your Colours</span><span class="settings-subtitle">Instead of the effect above</span></div>
          ${renderSwitch("wcLightYourCols", cfg.your_colors, "Your Colours")}
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <div class="settings-text"><span class="settings-title">Movement</span><span class="settings-subtitle">Your colours stay lit while Light to the Music is on, music or not</span></div>
          <div class="seg-control">
            <button class="seg-btn ${cfg.movement !== "with_music" ? "active" : ""}" data-light-mov="still" type="button">Still</button>
            <button class="seg-btn ${cfg.movement === "with_music" ? "active" : ""}" data-light-mov="with_music" type="button">With the Music</button>
          </div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-row">
          <span class="settings-subtitle">${openRgbStatus.devices?.length ? openRgbStatus.devices.map((d) => d.name).join(", ") : "No Devices Yet"}</span>
        </div>
      </div>
      <p class="settings-caption">A colour of your own for each device, and each of its zones. When it's off, each goes back to its own look.</p>
    </div>
    <div class="settings-group">
      <div class="settings-section-label">GOOD TO KNOW</div>
      <div class="settings-card">
        <div class="settings-row col"><span class="settings-title">Your Lights Come Back</span><span class="settings-subtitle">Writes down each device's look as OpenRGB reads it before changing it, and puts that back. It never saves anything into a device, so turning the PC off and on always brings a device's own look back, also for one whose look OpenRGB can't read.</span></div>
        <div class="settings-divider"></div>
        <div class="settings-row col"><span class="settings-title">Other RGB Apps</span><span class="settings-subtitle">Close Armoury Crate, iCUE, Synapse, SignalRGB and similar while Light to the Music is on: two programs driving the same lights fight, and a device one of them holds may not appear.</span></div>
        <div class="settings-divider"></div>
        <div class="settings-row col"><span class="settings-title">Devices That Need Administrator</span><span class="settings-subtitle">Memory and other SMBus devices appear only with OpenRGB run as administrator (with PawnIO), which this app never does. To light them, start it that way yourself with its SDK server on.</span></div>
        <div class="settings-divider"></div>
        <div class="settings-row col"><span class="settings-title">Smart App Control</span><span class="settings-subtitle">On Windows 11, Smart App Control can block OpenRGB, which isn't signed. Windows has no exception for one app; turning it off is your choice in Windows Security, and this app never changes it.</span></div>
        <div class="settings-divider"></div>
        <div class="settings-row"><div class="settings-text"><span class="settings-title">About OpenRGB</span><span class="settings-subtitle">OpenRGB is a free program by its own authors (GPL-2.0), not part of this app.</span></div><button class="wc-back-pill" id="wcLightWeb" type="button">Website</button></div>
      </div>
    </div>
  `;
}

function renderDetail(config, id) {
  const detail = document.getElementById("wcDetailView");
  if (!detail) return;
  const modMeta = WC_MODULES.find((m) => m.id === id) || { title: id };
  const cfg = getWcCfg(config, id);

  let bodyHtml = "";
  if (id === "transparent_taskbar") bodyHtml = buildTransparentTaskbarHtml(cfg);
  else if (id === "taskbar_styler") bodyHtml = buildTaskbarStylerHtml(cfg);
  else if (id === "dock_animation") bodyHtml = buildDockAnimationHtml(cfg);
  else if (id === "tray_icons") bodyHtml = buildTrayIconsHtml(cfg);
  else if (id === "taskbar_clock") bodyHtml = buildTaskbarClockHtml(cfg);
  else if (id === "system_info") bodyHtml = buildSystemInfoHtml(cfg);
  else if (id === "island_media" || id === "fluent_player" || id === "music_lounge") bodyHtml = buildTaskbarMediaHtml(cfg, id);
  else if (id === "taskbar_battery") bodyHtml = buildTaskbarBatteryHtml(cfg);
  else if (id === "start_menu") bodyHtml = buildStartMenuHtml(cfg);
  else if (id === "translucent_windows") bodyHtml = buildTranslucentWindowsHtml(cfg);
  else if (id === "cursors") bodyHtml = buildCursorsHtml(cfg);
  else if (id === "lighting") bodyHtml = buildLightingHtml(cfg);

  detail.innerHTML = `
    <div class="settings-stack">
      <div class="wc-detail-topbar">
        <button class="wc-back-pill" id="wcBackBtn" type="button">‹ Customization</button>
        <span class="wc-detail-title">${modMeta.title}</span>
      </div>
      ${bodyHtml}
    </div>
  `;

  bindDetailEvents(detail, id, config);
}

export function renderWindowsCustomization(config) {
  const hub = document.getElementById("wcHubView");
  const detail = document.getElementById("wcDetailView");
  if (!hub || !detail) return;

  if (activeModuleId) {
    hub.classList.add("is-hidden");
    detail.classList.remove("is-hidden");
    renderDetail(config, activeModuleId);
  } else {
    detail.classList.add("is-hidden");
    hub.classList.remove("is-hidden");
    renderHub(config);
  }
}

export function setupWindowsCustomization(appState, onLocalConfigUpdated) {
  appStateRef = appState;
  onLocalConfigUpdatedRef = onLocalConfigUpdated;
  if (isTauri) {
    invoke("get_windows_animations_enabled")
      .then((ok) => {
        winAnimationsEnabled = Boolean(ok);
      })
      .catch(() => {});
    invoke("get_openrgb_status", { exePath: appState.config?.windows_customization?.lighting?.exe_path || "" })
      .then((st) => {
        if (st) openRgbStatus = st;
      })
      .catch(() => {});
  }
  renderWindowsCustomization(appState.config);
}
