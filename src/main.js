import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { renderIslandSettings, setupIslandSettings } from "./island-settings.js";
import { renderDesktopSettings, setupDesktopSettings } from "./desktop-settings.js";
import {
  refreshLyricsPreviewTrack,
  renderLyricsSettings,
  setupLyricsSettings,
} from "./lyrics-settings.js";
import {
  refreshCustomPicturePreview,
  renderLockScreenSettings,
  setupLockScreenSettings,
} from "./lockscreen-settings.js";
import {
  renderSoundSettings,
  setSoundPageActiveDemand,
  setupSoundSettings,
} from "./sound-settings.js";
import { renderBeatGlowSettings, setupBeatGlowSettings } from "./beat-glow-settings.js";
import {
  applyAppTheme,
  renderGeneralSettings,
  setupGeneralSettings,
} from "./general-settings.js";
import { renderKeysSettings, setupKeysSettings } from "./keys-settings.js";
import { renderWidgetsSettings, setupWidgetsSettings } from "./widgets-settings.js";
import { renderWindowsCustomization, setupWindowsCustomization } from "./windows-customization.js";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

const TAB_DESCRIPTIONS = {
  widgets: "Desktop mini-widgets and layout presets.",
  "windows-customization": "Taskbar, transparency, and Windows shell integration.",
  wallpapers: "Music-reactive and curated minimalist wallpapers.",
};

const state = {
  activeTab: "now-playing",
  config: {
    island: false,
    lock_screen: false,
    desktop: false,
    beat_glow: false,
    keys: false,
    island_style: "macos",
    island_size: "compact",
    island_scale: 100,
    island_open_mode: "click",
    island_hover_instant: true,
    island_look: "black",
    island_glass_opacity: 35,
    island_shape: "classic",
    page_weather: true,
    weather_place: "Current Location",
    when_nothing_plays: true,
    page_timer: true,
    page_notes: true,
    notes_text: "",
    checklist_items: [],
    videos_in_browser: true,
    moment_volume_brightness: true,
    moment_charging: true,
    notifications_enabled: false,
    island_screen_mode: "main",
    away_in_fullscreen: true,
    ls_bg_source: "cover",
    ls_bg_blur: 100,
    ls_picture_path: "",
    ls_picture_name: "",
    ls_gallery_id: "",
    ls_live_scene: "light-wall",
    ls_clock_style: "Mono",
    ls_clock_glass: false,
    ls_clock_size: 100,
    ls_clock_date: true,
    ls_clock_ampm: "auto",
    ls_clock_position: "top-center",
    ls_clock_x: 50,
    ls_clock_y: 20,
    ls_clock_battery: false,
    ls_lock_sound: true,
    ls_unlock_sound: true,
    ls_player_record: true,
    ls_player_glass: "liquid",
    ls_player_opacity: 100,
    ls_player_size: 100,
    ls_player_placement: "with-clock",
    ls_player_x: 50,
    ls_player_y: 64,
    ls_shortcut: "Ctrl+Alt+L",
    ls_idle_minutes: 0,
    ls_windows_lock_sync: false,
    desktop_enabled: false,
    desktop_style: "turntable",
    desktop_live_scene: "light-wall",
    desktop_live_keep_when_idle: true,
    mirror_all_displays: true,
    lyrics_style: "lines",
    lyrics_bg: "black",
    lyrics_color: "#ffffff",
    lyrics_accent_color: "rgba(255, 255, 255, 0.42)",
    lyrics_text_size: 100,
    lyrics_font: "Inter",
    lyrics_scatter: 40,
    lyrics_tilt: 35,
    lyrics_glass: 50,
    lyrics_glow: 65,
    lyrics_intensity: 70,
    lyrics_beat_invert: true,
    lyrics_glitch: 55,
    lyrics_heart_wipe: true,
    lyrics_orbit: 70,
    lyrics_grain: 65,
    lyrics_color_flash: true,
    lyrics_sheen: 75,
    lyrics_light_leaks: true,
    lyrics_energy: 75,
    lyrics_light_flashes: true,
    lyrics_stars_motion: "static",
    stars_line_width: 1.0,
    lyrics_pictures: true,
    lyrics_cover_inside_words: false,
    lyrics_open_when_locked: false,
    lyrics_on_desktop: false,
    lyrics_keep_screen_on: true,
    sound_tray_icon: true,
    sound_desktop_show: false,
    sound_desktop_max_apps: 5,
    sound_desktop_style: "liquid",
    sound_desktop_tone: "dark",
    sound_desktop_accent: "#0a84ff",
    sound_desktop_opacity: 26,
    sound_desktop_corners: 22,
    sound_desktop_font: "Inter",
    sound_desktop_text_color: "auto",
    sound_desktop_size: 100,
    sound_desktop_x: 72,
    sound_desktop_y: 12,
    app_output_routes: {},
    beat_glow_style: "rim",
    beat_glow_thickness: 50,
    beat_glow_brightness: 75,
    beat_glow_motion: "to_the_beat",
    beat_glow_color_mode: "album",
    beat_glow_color1: "#f472b6",
    beat_glow_color2: "#60a5fa",
    beat_glow_on_lockscreen: true,
    general_look: "black",
    open_at_login: true,
    screen_saver_enabled: false,
    screen_saver_minutes: 5,
    screen_saver_ask_password: true,
    performance_mode: "best",
    mixer_shortcut: "Win+Ctrl+Alt+M",
    discord_rpc_enabled: false,
    keys_sound_enabled: false,
    keys_profile: "retro",
    keys_volume: 75,
    keys_sound_on_release: false,
    pet_enabled: false,
    pet_character: "mochi",
    pet_x: 85,
    pet_y: 72,
    pet_best_wpm: 0,
    widgets: {},
    widgets_snap_to_grid: true,
    windows_customization: {},
  },
  media: {
    is_active: false,
    is_playing: false,
    title: "",
    artist: "",
    thumbnail_base64: null,
    position_ms: 0,
    duration_ms: 0,
    is_browser_video: false,
    browser_name: null,
    site_name: null,
  },
  fft: { bass: 0.15, mid: 0.15, high: 0.15 },
  lastMediaSyncTime: Date.now(),
};

let progressTimer = null;

function applyRangeFill(el) {
  if (!el) return;
  const min = Number(el.min || 0);
  const max = Number(el.max || 100);
  const val = Number(el.value || 0);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  el.style.setProperty("--range-pct", `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`);
}

function syncAllRangeFills() {
  document.querySelectorAll(".blue-range, .purple-range").forEach(applyRangeFill);
}

function syncMainFftDemand() {
  if (!isTauri) return;
  const needFft =
    (state.activeTab === "lock-screen" && state.config.ls_bg_source === "live") ||
    (state.activeTab === "desktop" && state.config.desktop_style === "live") ||
    (state.activeTab === "lyrics" &&
      (state.config.lyrics_bg === "live" || state.config.lyrics_bg === "cover"));
  invoke("set_audio_fft_active", { active: needFft, source: "main" }).catch(() => {});
}

function formatTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function renderPlayPauseIcon(isPlaying) {
  const icon = document.getElementById("iconPlayPause");
  if (!icon) return;
  icon.innerHTML = isPlaying
    ? `<path d="M6 5h4v14H6zm8 0h4v14h-4z" />`
    : `<path d="M8 5v14l11-7z" />`;
}

function renderProgress() {
  const fill = document.getElementById("mediaProgressFill");
  const timeEl = document.getElementById("mediaTime");
  if (!fill || !timeEl) return;

  const { is_active, is_playing, position_ms, duration_ms } = state.media;
  if (!is_active) {
    fill.style.width = "0%";
    timeEl.textContent = "0:00 / 0:00";
    return;
  }

  let effectivePos = position_ms || 0;
  if (is_playing) {
    effectivePos += Date.now() - state.lastMediaSyncTime;
  }
  if (duration_ms > 0) {
    effectivePos = Math.min(effectivePos, duration_ms);
  }

  const pct = duration_ms > 0 ? Math.min(100, Math.max(0, (effectivePos / duration_ms) * 100)) : 0;
  fill.style.width = `${pct.toFixed(2)}%`;
  timeEl.textContent = `${formatTime(effectivePos)} / ${formatTime(duration_ms)}`;
}

function updateProgressTimer() {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
  if (state.media.is_active && state.media.is_playing) {
    progressTimer = setInterval(renderProgress, 500);
  }
}

function renderMedia() {
  const card = document.getElementById("mediaCard");
  const artWrap = document.getElementById("mediaArtworkWrap");
  const artImg = document.getElementById("mediaArtworkImg");
  const titleEl = document.getElementById("mediaTitle");
  const artistEl = document.getElementById("mediaArtist");

  const { is_active, is_playing, title, artist, thumbnail_base64, is_browser_video, site_name } =
    state.media;

  if (!is_active) {
    card.classList.remove("is-active");
    artWrap.classList.remove("has-art");
    artImg.removeAttribute("src");
  } else {
    card.classList.add("is-active");
    titleEl.textContent = title || "Unknown Track";
    artistEl.textContent = is_browser_video
      ? site_name || artist || "Browser Video"
      : artist || "Unknown Artist";

    if (thumbnail_base64) {
      const src = thumbnail_base64.startsWith("data:")
        ? thumbnail_base64
        : `data:image/png;base64,${thumbnail_base64}`;
      if (artImg.src !== src) {
        artImg.src = src;
      }
      artWrap.classList.add("has-art");
    } else {
      artWrap.classList.remove("has-art");
      artImg.removeAttribute("src");
    }

    renderPlayPauseIcon(is_playing);
  }

  renderProgress();
  updateProgressTimer();
  renderLockScreenSettings(state.config, state.media);
  refreshLyricsPreviewTrack(state.media);
  applyAppTheme(state.config, state.media);
}

function renderAllConfigUI() {
  const keys = ["island", "lock_screen", "desktop", "beat_glow", "keys"];
  for (const key of keys) {
    const isOn = Boolean(state.config[key]);

    const card = document.getElementById(`card-${key}`);
    if (card) {
      card.classList.toggle("is-on", isOn);
      card.setAttribute("aria-pressed", String(isOn));
    }

    const offBadge = document.querySelector(`[data-status-for="${key}"]`);
    if (offBadge) {
      offBadge.classList.toggle("is-hidden", isOn);
    }
  }

  renderIslandSettings(state.config);
  renderDesktopSettings(state.config);
  renderLyricsSettings(state.config);
  renderSoundSettings(state.config);
  renderBeatGlowSettings(state.config);
  renderGeneralSettings(state.config, state.media);
  renderKeysSettings(state.config);
  renderLockScreenSettings(state.config, state.media);
  renderWidgetsSettings(state.config);
  renderWindowsCustomization(state.config);
  syncAllRangeFills();
  syncMainFftDemand();
}

function navigateToTab(tab) {
  const btn = document.querySelector(`.nav-item[data-tab="${tab}"]`);
  if (btn) btn.click();
}

function setupSidebarNavigation() {
  const navItems = Array.from(document.querySelectorAll(".nav-item"));
  const nowPlayingPage = document.getElementById("page-now-playing");
  const islandPage = document.getElementById("page-island");
  const desktopPage = document.getElementById("page-desktop");
  const lyricsPage = document.getElementById("page-lyrics");
  const soundPage = document.getElementById("page-sound");
  const beatGlowPage = document.getElementById("page-beat-glow");
  const generalPage = document.getElementById("page-general");
  const keysPage = document.getElementById("page-keys");
  const lockScreenPage = document.getElementById("page-lock-screen");
  const widgetsPage = document.getElementById("page-widgets");
  const wcPage = document.getElementById("page-windows-customization");
  const placeholderPage = document.getElementById("page-placeholder");
  const headerTitle = document.getElementById("headerTitle");
  const headerIcon = document.getElementById("headerIcon");
  const placeholderTitle = document.getElementById("placeholderTitle");
  const placeholderDesc = document.getElementById("placeholderDesc");

  const dedicatedTabs = new Set([
    "now-playing",
    "island",
    "desktop",
    "lyrics",
    "sound",
    "beat-glow",
    "lock-screen",
    "general",
    "keys",
    "widgets",
    "windows-customization",
  ]);

  navItems.forEach((btn) => {
    btn.addEventListener("click", () => {
      navItems.forEach((item) => item.classList.remove("active"));
      btn.classList.add("active");

      const tab = btn.dataset.tab;
      state.activeTab = tab;
      const label = btn.dataset.label || "Now Playing";
      const badgeSvg = btn.querySelector(".nav-icon-badge")?.innerHTML;

      headerTitle.textContent = label;
      if (badgeSvg && headerIcon) {
        headerIcon.innerHTML = badgeSvg;
      }

      nowPlayingPage.classList.toggle("active", tab === "now-playing");
      islandPage.classList.toggle("active", tab === "island");
      desktopPage.classList.toggle("active", tab === "desktop");
      lyricsPage.classList.toggle("active", tab === "lyrics");
      soundPage?.classList.toggle("active", tab === "sound");
      beatGlowPage?.classList.toggle("active", tab === "beat-glow");
      generalPage?.classList.toggle("active", tab === "general");
      keysPage?.classList.toggle("active", tab === "keys");
      lockScreenPage.classList.toggle("active", tab === "lock-screen");
      widgetsPage?.classList.toggle("active", tab === "widgets");
      wcPage?.classList.toggle("active", tab === "windows-customization");
      const isPlaceholder = !dedicatedTabs.has(tab);
      placeholderPage.classList.toggle("active", isPlaceholder);

      if (isPlaceholder) {
        placeholderTitle.textContent = label;
        placeholderDesc.textContent =
          TAB_DESCRIPTIONS[tab] || "This section will be built in the next phase.";
      }

      setSoundPageActiveDemand(tab === "sound");
      syncMainFftDemand();
    });
  });

  const searchInput = document.getElementById("sidebarSearch");
  const mainNavItems = Array.from(document.querySelectorAll("#sidebarMainNav .nav-item"));
  const bottomNavItems = Array.from(document.querySelectorAll("#sidebarBottomNav .nav-item"));
  const allSearchable = [...mainNavItems, ...bottomNavItems];
  const emptyEl = document.getElementById("sidebarEmpty");

  searchInput.addEventListener("input", () => {
    const query = searchInput.value.trim().toLowerCase();
    let visibleCount = 0;

    allSearchable.forEach((item) => {
      const label = (item.dataset.label || "").toLowerCase();
      const matches = !query || label.includes(query);
      item.classList.toggle("hidden-by-search", !matches);
      if (matches) visibleCount += 1;
    });

    emptyEl.classList.toggle("visible", visibleCount === 0);
  });
}

async function handleToggle(key) {
  const commandMap = {
    island: "toggle_island",
    lock_screen: "toggle_lock_screen",
    beat_glow: "toggle_beat_glow",
    desktop: "toggle_desktop",
  };

  const cmd = commandMap[key];
  if (!cmd) return;

  state.config[key] = !state.config[key];
  renderAllConfigUI();

  if (isTauri) {
    try {
      const updated = await invoke(cmd);
      if (updated && typeof updated === "object") {
        state.config = { ...state.config, ...updated };
        renderAllConfigUI();
      }
    } catch (err) {
      console.error(`Failed to toggle ${key}:`, err);
    }
  }
}

function setupToggleCards() {
  document.querySelectorAll(".toggle-card").forEach((card) => {
    card.addEventListener("click", () => {
      const key = card.dataset.toggle;
      if (key) handleToggle(key);
    });
  });
}

function setupMediaControls() {
  document.getElementById("btnPrev")?.addEventListener("click", () => {
    if (isTauri) invoke("media_prev").catch(console.error);
  });

  document.getElementById("btnPlayPause")?.addEventListener("click", () => {
    if (isTauri) invoke("media_play_pause").catch(console.error);
  });

  document.getElementById("btnNext")?.addEventListener("click", () => {
    if (isTauri) invoke("media_next").catch(console.error);
  });
}

async function setupWindowControls() {
  const btnMin = document.getElementById("btnMinimize");
  const btnMax = document.getElementById("btnMaximize");
  const btnClose = document.getElementById("btnClose");
  const iconMax = document.getElementById("iconMaximize");

  if (!isTauri) return;

  const appWindow = getCurrentWindow();

  const syncMaximizeIcon = async () => {
    try {
      const maximized = await appWindow.isMaximized();
      document.documentElement.classList.toggle("is-maximized", maximized);
      if (!iconMax) return;
      if (maximized) {
        iconMax.innerHTML = `
          <rect x="3.5" y="1.8" width="6.7" height="6.7" rx="0.7" />
          <path d="M1.8 4.2v5.4a.8.8 0 0 0 .8.8h5.4" />
        `;
        btnMax.title = "Restore";
      } else {
        iconMax.innerHTML = `<rect x="2.2" y="2.2" width="7.6" height="7.6" rx="0.8" />`;
        btnMax.title = "Maximize";
      }
    } catch {
      // Ignore if window state cannot be queried
    }
  };

  btnMin?.addEventListener("click", () => appWindow.minimize());
  btnMax?.addEventListener("click", async () => {
    await appWindow.toggleMaximize();
    syncMaximizeIcon();
  });
  btnClose?.addEventListener("click", () => appWindow.close());

  await syncMaximizeIcon();
  appWindow.onResized(() => {
    syncMaximizeIcon();
  });
}

async function initBackendSync() {
  if (!isTauri) {
    renderAllConfigUI();
    renderMedia();
    return;
  }

  try {
    const cfg = await invoke("get_config");
    if (cfg && typeof cfg === "object") {
      state.config = { ...state.config, ...cfg };
    }
  } catch (err) {
    console.error("Failed to load config:", err);
  }
  await refreshCustomPicturePreview(state.config);
  renderAllConfigUI();

  try {
    const media = await invoke("get_media_state");
    if (media && typeof media === "object") {
      state.media = { ...state.media, ...media };
      state.lastMediaSyncTime = Date.now();
    }
  } catch (err) {
    console.error("Failed to fetch initial media state:", err);
  }
  renderMedia();

  await listen("media-state-changed", (event) => {
    if (event.payload && typeof event.payload === "object") {
      state.media = { ...state.media, ...event.payload };
      state.lastMediaSyncTime = Date.now();
      renderMedia();
    }
  });

  await listen("config-changed", async (event) => {
    if (event.payload && typeof event.payload === "object") {
      const prevPic = state.config.ls_picture_path;
      state.config = { ...state.config, ...event.payload };
      if (prevPic !== state.config.ls_picture_path) {
        await refreshCustomPicturePreview(state.config);
      }
      renderAllConfigUI();
    }
  });

  await listen("audio-fft", (event) => {
    if (event.payload) {
      state.fft = event.payload;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupSidebarNavigation();
  setupToggleCards();
  setupIslandSettings(state, renderAllConfigUI);
  setupDesktopSettings(state, renderAllConfigUI, navigateToTab);
  setupLyricsSettings(state, renderAllConfigUI);
  setupSoundSettings(state, renderAllConfigUI);
  setupBeatGlowSettings(state, renderAllConfigUI);
  setupGeneralSettings(state, renderAllConfigUI, navigateToTab);
  setupKeysSettings(state, renderAllConfigUI);
  setupLockScreenSettings(state, renderAllConfigUI);
  setupWidgetsSettings(state, renderAllConfigUI, navigateToTab);
  setupWindowsCustomization(state, renderAllConfigUI);
  setupMediaControls();
  setupWindowControls();
  document.addEventListener("input", (e) => {
    if (e.target && e.target.matches?.(".blue-range, .purple-range")) {
      applyRangeFill(e.target);
    }
  });
  syncAllRangeFills();
  initBackendSync();
});
