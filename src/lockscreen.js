import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { renderLiveSceneFrame } from "./live-scenes.js";
import { LyricsRenderer } from "./lyrics-engine.js";
import { playLockSound, playUnlockSound } from "./lock-sounds.js";
import { getGalleryWallpaperUrl } from "./wallpaper-gallery.js";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

const CLOCK_STYLES = ["Mono", "Light", "Classic", "Rounded", "Bold", "Editorial"];
const CLOCK_FONT_CSS = {
  Mono: `"Cascadia Mono", "Consolas", monospace`,
  Light: `"Segoe UI Light", "Segoe UI Variable", sans-serif`,
  Classic: `"Georgia", "Times New Roman", serif`,
  Rounded: `"Segoe UI Variable Display", "Segoe UI", sans-serif`,
  Bold: `"Segoe UI Black", "Impact", sans-serif`,
  Editorial: `"Palatino Linotype", "Georgia", serif`,
};

const PRESET_COORDS = {
  "top-left": [18, 18],
  "top-center": [50, 18],
  "top-right": [82, 18],
  "middle-left": [18, 48],
  center: [50, 48],
  "middle-right": [82, 48],
  "bottom-left": [18, 76],
  "bottom-center": [50, 76],
  "bottom-right": [82, 76],
};

const state = {
  config: {
    lock_screen: false,
    ls_bg_source: "cover",
    ls_bg_blur: 100,
    ls_picture_path: "",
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
    lyrics_style: "lines",
    lyrics_bg: "black",
    lyrics_color: "#ffffff",
    lyrics_scatter: 40,
    lyrics_tilt: 35,
    lyrics_glass: 50,
    lyrics_pictures: true,
    lyrics_cover_inside_words: false,
    lyrics_stars_motion: "static",
    stars_line_width: 1.0,
    lyrics_open_when_locked: false,
    desktop_live_scene: "light-wall",
  },
  media: {
    is_active: false,
    is_playing: false,
    title: "",
    artist: "",
    thumbnail_base64: null,
    position_ms: 0,
    duration_ms: 0,
  },
  power: { battery_percent: 100, has_battery: false, is_charging: false },
  fft: { bass: 0.1, mid: 0.1, high: 0.1 },
  desktopWallpaperUrl: null,
  customPictureUrl: null,
  stage: "default", // "default" | "cover" | "lyrics"
  editMode: null, // null | "move-clock" | "move-player"
  draftDrag: { x: 50, y: 50 },
  lyrics: { trackKey: "", data: null, activeIndex: -1, loading: false },
  lastSync: Date.now(),
  isSeeking: false,
};

let clockTickTimer = null;
let liveAnimId = null;
let lyricsAnimId = null;
let lsLyricsRenderer = null;
let spacePressTimer = null;
let lastSpaceTs = 0;

function syncLockscreenFftDemand() {
  if (!isTauri) return;
  const visible = document.getElementById("lsRoot")?.classList.contains("visible");
  const needFft =
    Boolean(visible) &&
    (state.config.ls_bg_source === "live" ||
      (state.stage === "lyrics" &&
        (state.config.lyrics_bg === "live" || state.config.lyrics_bg === "cover")));
  invoke("set_audio_fft_active", { active: needFft, source: "lockscreen" }).catch(() => {});
}

function formatTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function getEffectivePositionMs() {
  if (!state.media.is_active) return 0;
  let pos = state.media.position_ms || 0;
  if (state.media.is_playing) {
    pos += Date.now() - state.lastSync;
  }
  if (state.media.duration_ms > 0) {
    pos = Math.min(pos, state.media.duration_ms);
  }
  return pos;
}

function patchConfig(patch) {
  Object.assign(state.config, patch);
  if (isTauri) {
    invoke("save_island_settings", { patch }).catch(console.error);
  }
}

/* ==================== BACKGROUND & COLOR AURA ==================== */
function renderBackground() {
  const root = document.getElementById("lsRoot");
  const bgLayer = document.getElementById("lsBgLayer");
  const bgImg = document.getElementById("lsBgImg");
  const bgVideo = document.getElementById("lsBgVideo");
  const cfg = state.config;

  const blurPx = ((Number(cfg.ls_bg_blur ?? 100) / 100) * 42).toFixed(1);
  bgLayer.style.filter = `blur(${blurPx}px)`;

  const isLive = cfg.ls_bg_source === "live";
  root.classList.toggle("is-live-bg", isLive);

  syncLockscreenFftDemand();

  if (isLive) {
    root.classList.remove("is-video-bg");
    startLiveBgLoop();
    return;
  }
  stopLiveBgLoop();

  let srcUrl = state.desktopWallpaperUrl;
  let isVideo = false;
  if (cfg.ls_bg_source === "cover" && state.media.thumbnail_base64) {
    srcUrl = state.media.thumbnail_base64;
  } else if (cfg.ls_bg_source === "picture") {
    if (cfg.ls_gallery_id) {
      srcUrl = getGalleryWallpaperUrl(cfg.ls_gallery_id);
    } else if (state.customPictureUrl) {
      srcUrl = state.customPictureUrl;
      isVideo = state.customPictureUrl.startsWith("data:video/");
    }
  }

  root.classList.toggle("is-video-bg", isVideo);
  if (isVideo && srcUrl) {
    if (bgVideo.src !== srcUrl) bgVideo.src = srcUrl;
  } else {
    bgVideo.removeAttribute("src");
    bgImg.style.backgroundImage = srcUrl
      ? `url("${srcUrl}")`
      : `radial-gradient(circle at 32% 30%, #1d4ed8 0%, #09132c 55%, #04060d 100%)`;
  }
}

function updateCoverDominantAura(dataUrl) {
  const aura = document.getElementById("lsBgCoverAura");
  if (!aura) return;
  if (!dataUrl) {
    aura.style.background = `radial-gradient(circle at 50% 45%, #312e81 0%, #090d16 75%)`;
    return;
  }
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = 16;
      c.height = 16;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      let r = 0,
        g = 0,
        b = 0,
        count = 0;
      for (let i = 0; i < data.length; i += 4) {
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        count += 1;
      }
      r = Math.round(r / count);
      g = Math.round(g / count);
      b = Math.round(b / count);
      aura.style.background = `radial-gradient(circle at 50% 42%, rgba(${r}, ${g}, ${b}, 0.85) 0%, rgba(${Math.floor(
        r * 0.25
      )}, ${Math.floor(g * 0.25)}, ${Math.floor(b * 0.25)}, 0.96) 72%, #05060a 100%)`;
    } catch {
      aura.style.background = `radial-gradient(circle at 50% 45%, #312e81 0%, #090d16 75%)`;
    }
  };
  img.src = dataUrl;
}

function startLiveBgLoop() {
  if (liveAnimId) return;
  const canvas = document.getElementById("lsBgCanvas");
  let lastTs = 0;
  const loop = (ts) => {
    liveAnimId = requestAnimationFrame(loop);
    if (!canvas) return;
    const mode = state.config.performance_mode || "best";
    if (mode === "light" && ts - lastTs < 32) return;
    lastTs = ts;
    const scale = mode === "light" ? 0.5 : mode === "balanced" ? 0.75 : 1.0;
    const targetW = Math.max(1, Math.floor(window.innerWidth * scale));
    const targetH = Math.max(1, Math.floor(window.innerHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext("2d");
    if (ctx) {
      renderLiveSceneFrame(
        ctx,
        canvas.width,
        canvas.height,
        state.config.ls_live_scene || "light-wall",
        ts / 1000,
        state.fft
      );
    }
  };
  liveAnimId = requestAnimationFrame(loop);
}

function stopLiveBgLoop() {
  if (liveAnimId) {
    cancelAnimationFrame(liveAnimId);
    liveAnimId = null;
  }
}

/* ==================== CLOCK & LAYOUT ==================== */
function getClockCoords() {
  if (state.editMode === "move-clock") {
    return [state.draftDrag.x, state.draftDrag.y];
  }
  if (state.config.ls_clock_position === "custom") {
    return [state.config.ls_clock_x ?? 50, state.config.ls_clock_y ?? 20];
  }
  return PRESET_COORDS[state.config.ls_clock_position] || [50, 18];
}

function getPlayerCoords(clockX, clockY) {
  if (state.editMode === "move-player") {
    return [state.draftDrag.x, state.draftDrag.y];
  }
  const placement = state.config.ls_player_placement || "with-clock";
  if (placement === "own-place") {
    return [state.config.ls_player_x ?? 50, state.config.ls_player_y ?? 64];
  }
  if (placement === "bottom") {
    return [50, 74];
  }
  // "with-clock": under the clock, or over it when the clock is low
  const playerY = clockY > 56 ? Math.max(22, clockY - 32) : Math.min(76, clockY + 38);
  return [clockX, playerY];
}

function renderClockAndPositions() {
  const cfg = state.config;
  const clockBox = document.getElementById("lsClockBox");
  const clockDate = document.getElementById("lsClockDate");
  const clockTime = document.getElementById("lsClockTime");
  const playerBox = document.getElementById("lsPlayerBox");

  const now = new Date();
  let hrs = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, "0");
  let suffix = "";
  if (cfg.ls_clock_ampm === "on") {
    suffix = hrs >= 12 ? " PM" : " AM";
    hrs = hrs % 12 || 12;
  } else if (cfg.ls_clock_ampm === "auto") {
    hrs = hrs % 12 || 12;
  }

  clockTime.textContent = `${hrs}:${mins}${suffix}`;
  clockTime.style.fontFamily = CLOCK_FONT_CSS[cfg.ls_clock_style] || CLOCK_FONT_CSS.Mono;
  clockTime.classList.toggle("is-glass", Boolean(cfg.ls_clock_glass));

  const dateStr = now.toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  clockDate.style.display = cfg.ls_clock_date ? "block" : "none";
  clockDate.textContent =
    cfg.ls_clock_battery && state.power.has_battery
      ? `${dateStr} · ${state.power.battery_percent}%`
      : dateStr;

  const [cx, cy] = getClockCoords();
  const cScale = Number(cfg.ls_clock_size ?? 100) / 100;
  clockBox.style.left = `${cx}%`;
  clockBox.style.top = `${cy}%`;
  clockBox.style.transform = `translate(-50%, -50%) scale(${cScale.toFixed(2)})`;

  const [px, py] = getPlayerCoords(cx, cy);
  const pScale = Number(cfg.ls_player_size ?? 100) / 100;
  playerBox.style.left = `${px}%`;
  playerBox.style.top = `${py}%`;
  playerBox.style.transform = `translate(-50%, -50%) scale(${pScale.toFixed(2)})`;
}

/* ==================== PLAYER & VINYL ==================== */
function renderPlayer() {
  const cfg = state.config;
  const m = state.media;

  const vinylWrap = document.getElementById("lsVinylWrap");
  const vinylDisc = document.getElementById("lsVinylDisc");
  const vinylLabel = document.getElementById("lsVinylLabel");
  const vinylArt = document.getElementById("lsVinylArt");

  const card = document.getElementById("lsPlayerCard");
  const coverBtn = document.getElementById("lsCardCoverBtn");
  const coverImg = document.getElementById("lsCardCoverImg");
  const titleEl = document.getElementById("lsCardTitle");
  const artistEl = document.getElementById("lsCardArtist");
  const playIcon = document.getElementById("lsPlayIcon");

  vinylWrap.style.display = cfg.ls_player_record ? "block" : "none";
  vinylDisc.classList.toggle("spinning", Boolean(m.is_active && m.is_playing));

  const artSrc = m.is_active && m.thumbnail_base64 ? m.thumbnail_base64 : null;
  if (artSrc) {
    if (vinylArt.src !== artSrc) vinylArt.src = artSrc;
    vinylLabel.classList.add("has-art");
    if (coverImg.src !== artSrc) coverImg.src = artSrc;
    coverBtn.classList.add("has-art");
    document.getElementById("lsFullCoverImg").src = artSrc;
    document.getElementById("lsFullCoverBtn").classList.add("has-art");
    document.getElementById("lsLyricsMiniImg").src = artSrc;
  } else {
    vinylLabel.classList.remove("has-art");
    coverBtn.classList.remove("has-art");
    document.getElementById("lsFullCoverBtn").classList.remove("has-art");
  }
  updateCoverDominantAura(artSrc);

  // Glass & Opacity
  const op = Number(cfg.ls_player_opacity ?? 100) / 100;
  card.className = `ls-player-card glass-${cfg.ls_player_glass || "liquid"} ${
    op <= 0.02 ? "no-card" : ""
  }`;
  card.style.setProperty("--card-op", op.toFixed(2));

  const tText = m.is_active ? m.title || "Unknown Track" : "Not Playing";
  const aText = m.is_active ? m.artist || "Unknown Artist" : "Play something in Spotify or any player";
  titleEl.textContent = tText;
  artistEl.textContent = aText;
  document.getElementById("lsFullTitle").textContent = tText;
  document.getElementById("lsFullArtist").textContent = m.is_active ? aText : "";
  document.getElementById("lsLyricsSong").textContent = tText;
  document.getElementById("lsLyricsArtist").textContent = m.is_active ? aText : "";

  playIcon.innerHTML = m.is_playing
    ? `<path d="M6 5h4v14H6zm8 0h4v14h-4z" />`
    : `<path d="M8 5v14l11-7z" />`;

  renderProgressAndLyricsTick();
}

/* ==================== STAGES & LYRICS ==================== */
function setStage(nextStage) {
  state.stage = nextStage;
  const root = document.getElementById("lsRoot");
  root.classList.remove("stage-default", "stage-cover", "stage-lyrics");
  root.classList.add(`stage-${nextStage}`);

  if (nextStage === "lyrics") {
    ensureLyricsLoaded();
    startLockLyricsLoop();
  } else {
    stopLockLyricsLoop();
  }
  syncLockscreenFftDemand();
}

function cycleStage() {
  if (state.editMode) return;
  if (state.stage === "default") setStage("cover");
  else if (state.stage === "cover") setStage("lyrics");
  else setStage("default");
}

async function ensureLyricsLoaded() {
  if (!state.media.is_active || !state.media.title) {
    state.lyrics = { trackKey: "", data: null, activeIndex: -1, loading: false };
    return;
  }

  const key = `${state.media.title}||${state.media.artist}`;
  if (state.lyrics.trackKey === key && state.lyrics.data) {
    return;
  }

  state.lyrics = { trackKey: key, data: null, activeIndex: -1, loading: true };
  if (!isTauri) return;
  try {
    const res = await invoke("fetch_lyrics", {
      trackName: state.media.title,
      artistName: state.media.artist || "",
    });
    if (state.lyrics.trackKey === key) {
      state.lyrics.data = res;
      state.lyrics.loading = false;
    }
  } catch {
    // Fallback handled gracefully by LyricsRenderer
  }
}

function startLockLyricsLoop() {
  if (lyricsAnimId) return;
  if (!lsLyricsRenderer) {
    const host = document.getElementById("lsLyricsEngineHost");
    if (host) lsLyricsRenderer = new LyricsRenderer(host, { isPreview: false });
  }
  let lastTs = 0;
  const loop = (ts) => {
    lyricsAnimId = requestAnimationFrame(loop);
    if (state.stage !== "lyrics" || !lsLyricsRenderer) return;
    const mode = state.config.performance_mode || "best";
    if (mode === "light" && ts - lastTs < 32) return;
    lastTs = ts;
    const data = state.lyrics.data;
    const lines = data?.found && data.synced?.length
      ? data.synced
      : state.media.is_active
      ? [{ time_ms: 0, end_ms: 600000, text: state.media.title || "", words: [] }]
      : null;

    lsLyricsRenderer.render({
      config: state.config,
      lines,
      plain: data?.plain || null,
      positionMs: getEffectivePositionMs(),
      timeSec: ts / 1000,
      fft: state.media.is_active && state.media.is_playing ? state.fft : { bass: 0.1, mid: 0.1, high: 0.1 },
      thumbnailUrl: state.media.is_active ? state.media.thumbnail_base64 : null,
      trackTitle: state.media.is_active ? state.media.title || "" : "",
      trackArtist: state.media.is_active ? state.media.artist || "" : "",
      liveSceneId: state.config.ls_live_scene || state.config.desktop_live_scene || "light-wall",
    });
  };
  lyricsAnimId = requestAnimationFrame(loop);
}

function stopLockLyricsLoop() {
  if (lyricsAnimId) {
    cancelAnimationFrame(lyricsAnimId);
    lyricsAnimId = null;
  }
}

function renderProgressAndLyricsTick() {
  const pos = getEffectivePositionMs();
  const dur = state.media.duration_ms || 0;
  const rem = dur > pos ? dur - pos : 0;

  if (!state.isSeeking) {
    const seek = document.getElementById("lsCardSeek");
    const pct = dur > 0 ? Math.min(1000, Math.round((pos / dur) * 1000)) : 0;
    if (seek) {
      seek.value = String(pct);
      const fillPct = pct / 10;
      seek.style.background = `linear-gradient(to right, #ffffff 0%, #ffffff ${fillPct}%, rgba(255,255,255,0.24) ${fillPct}%, rgba(255,255,255,0.24) 100%)`;
    }
  }

  document.getElementById("lsCardElapsed").textContent = formatTime(pos);
  document.getElementById("lsCardRemaining").textContent = dur > 0 ? `-${formatTime(rem)}` : "0:00";
}

/* ==================== MOVE... INTERACTIVE POSITIONING ==================== */
function enterMode(mode) {
  const root = document.getElementById("lsRoot");
  state.editMode = mode === "move-clock" || mode === "move-player" ? mode : null;
  root.classList.toggle("edit-mode", Boolean(state.editMode));
  root.classList.toggle("edit-clock", state.editMode === "move-clock");
  root.classList.toggle("edit-player", state.editMode === "move-player");

  if (state.editMode) {
    setStage("default");
    if (state.editMode === "move-clock") {
      const [cx, cy] = getClockCoords();
      state.draftDrag = { x: cx, y: cy };
      document.getElementById("lsMoveTitle").textContent = "Drag the clock where you want it";
    } else {
      const [cx, cy] = getClockCoords();
      const [px, py] = getPlayerCoords(cx, cy);
      state.draftDrag = { x: px, y: py };
      document.getElementById("lsMoveTitle").textContent = "Drag the player where you want it";
    }
  } else {
    setStage(state.config.lyrics_open_when_locked ? "lyrics" : "default");
    if (state.config.ls_lock_sound) playLockSound();
  }

  if (isTauri && state.config.ls_clock_battery) {
    invoke("get_power_status")
      .then((p) => {
        if (p) state.power = p;
        renderClockAndPositions();
      })
      .catch(() => {});
  }

  root.classList.add("visible");
  renderBackground();
  renderClockAndPositions();
  renderPlayer();
  syncLockscreenFftDemand();
}

function setupDragging() {
  const makeDraggable = (boxEl, expectedMode) => {
    let dragging = false;
    let startMouseX = 0;
    let startMouseY = 0;
    let startPctX = 50;
    let startPctY = 50;

    boxEl.addEventListener("mousedown", (e) => {
      if (state.editMode !== expectedMode) return;
      e.preventDefault();
      dragging = true;
      startMouseX = e.clientX;
      startMouseY = e.clientY;
      startPctX = state.draftDrag.x;
      startPctY = state.draftDrag.y;
      boxEl.classList.add("is-dragging");
    });

    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const dxPct = ((e.clientX - startMouseX) / window.innerWidth) * 100;
      const dyPct = ((e.clientY - startMouseY) / window.innerHeight) * 100;
      let nx = Math.min(92, Math.max(8, startPctX + dxPct));
      let ny = Math.min(90, Math.max(8, startPctY + dyPct));

      const snapX = Math.abs(nx - 50) < 1.8;
      const snapY = Math.abs(ny - 50) < 1.8;
      if (snapX) nx = 50;
      if (snapY) ny = 50;

      document.getElementById("snapGuideX")?.classList.toggle("active", snapX);
      document.getElementById("snapGuideY")?.classList.toggle("active", snapY);

      state.draftDrag = { x: nx, y: ny };
      renderClockAndPositions();
    });

    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      boxEl.classList.remove("is-dragging");
      document.getElementById("snapGuideX")?.classList.remove("active");
      document.getElementById("snapGuideY")?.classList.remove("active");
    });
  };

  makeDraggable(document.getElementById("lsClockBox"), "move-clock");
  makeDraggable(document.getElementById("lsPlayerBox"), "move-player");
}

function commitDragAndClose() {
  if (state.editMode === "move-clock") {
    patchConfig({
      ls_clock_position: "custom",
      ls_clock_x: Number(state.draftDrag.x.toFixed(2)),
      ls_clock_y: Number(state.draftDrag.y.toFixed(2)),
    });
  } else if (state.editMode === "move-player") {
    patchConfig({
      ls_player_placement: "own-place",
      ls_player_x: Number(state.draftDrag.x.toFixed(2)),
      ls_player_y: Number(state.draftDrag.y.toFixed(2)),
    });
  }
  dismissLockScreen(false);
}

function resetDragPosition() {
  if (state.editMode === "move-clock") {
    state.draftDrag = { x: 50, y: 18 };
    patchConfig({ ls_clock_position: "top-center", ls_clock_x: 50, ls_clock_y: 20 });
  } else if (state.editMode === "move-player") {
    state.draftDrag = { x: 50, y: 64 };
    patchConfig({ ls_player_placement: "with-clock", ls_player_x: 50, ls_player_y: 64 });
  }
  renderClockAndPositions();
}

function dismissLockScreen(playSound = true) {
  const root = document.getElementById("lsRoot");
  if (playSound && !state.editMode && state.config.ls_unlock_sound) {
    playUnlockSound();
  }
  root.classList.remove("visible");
  stopLiveBgLoop();
  stopLockLyricsLoop();
  if (isTauri) {
    invoke("set_audio_fft_active", { active: false, source: "lockscreen" }).catch(() => {});
    setTimeout(() => {
      invoke("close_lockscreen").catch(console.error);
    }, 210);
  }
}

/* ==================== INTERACTIONS & BACKEND SYNC ==================== */
function setupInteractions() {
  setupDragging();

  // Corner Aa button cycles clock styles
  document.getElementById("lsAaBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const curIdx = CLOCK_STYLES.indexOf(state.config.ls_clock_style || "Mono");
    const nextStyle = CLOCK_STYLES[(curIdx + 1) % CLOCK_STYLES.length];
    patchConfig({ ls_clock_style: nextStyle });
    renderClockAndPositions();
  });

  // View cycling (cover / vinyl / lyrics)
  document.getElementById("lsCardCoverBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!state.editMode) cycleStage();
  });
  document.getElementById("lsVinylWrap")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!state.editMode) cycleStage();
  });
  document.getElementById("lsLyricsToggleBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!state.editMode) setStage(state.stage === "lyrics" ? "default" : "lyrics");
  });
  document.getElementById("lsFullCoverBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setStage("lyrics");
  });
  document.getElementById("lsLyricsBackCover")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setStage("default");
  });

  // Playback buttons
  document.getElementById("lsPrevBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isTauri) invoke("media_prev").catch(console.error);
  });
  document.getElementById("lsPlayBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isTauri) invoke("media_play_pause").catch(console.error);
  });
  document.getElementById("lsNextBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isTauri) invoke("media_next").catch(console.error);
  });

  const seek = document.getElementById("lsCardSeek");
  seek?.addEventListener("input", () => {
    state.isSeeking = true;
  });
  seek?.addEventListener("change", () => {
    state.isSeeking = false;
    const dur = state.media.duration_ms || 0;
    if (dur > 0 && isTauri) {
      const targetMs = Math.round((Number(seek.value) / 1000) * dur);
      invoke("media_seek_to", { positionMs: targetMs }).catch(console.error);
    }
  });

  // Double-click background to dismiss
  document.getElementById("lsRoot")?.addEventListener("dblclick", (e) => {
    if (state.editMode) return;
    if (e.target.closest("button, input, .ls-player-card, .ls-vinyl-wrap, .ls-lyrics-scroll")) return;
    dismissLockScreen(true);
  });

  // Move... toolbar buttons
  document.getElementById("lsMoveDoneBtn")?.addEventListener("click", commitDragAndClose);
  document.getElementById("lsMoveCancelBtn")?.addEventListener("click", () => dismissLockScreen(false));
  document.getElementById("lsMoveResetBtn")?.addEventListener("click", resetDragPosition);

  // Keyboard shortcuts (Esc, Space, Enter)
  window.addEventListener("keydown", (e) => {
    if (state.editMode) {
      if (e.key === "Enter") {
        e.preventDefault();
        commitDragAndClose();
      } else if (e.key === "Escape") {
        e.preventDefault();
        dismissLockScreen(false);
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      dismissLockScreen(true);
    } else if (e.key === " ") {
      e.preventDefault();
      const now = Date.now();
      if (now - lastSpaceTs < 340) {
        clearTimeout(spacePressTimer);
        lastSpaceTs = 0;
        dismissLockScreen(true);
      } else {
        lastSpaceTs = now;
        spacePressTimer = setTimeout(() => {
          cycleStage();
        }, 250);
      }
    }
  });
}

async function initBackendSync() {
  if (!isTauri) {
    enterMode("normal");
    return;
  }

  try {
    const cfg = await invoke("get_config");
    if (cfg) state.config = { ...state.config, ...cfg };
  } catch (err) {
    console.error(err);
  }

  try {
    const media = await invoke("get_media_state");
    if (media) {
      state.media = { ...state.media, ...media };
      state.lastSync = Date.now();
    }
  } catch (err) {
    console.error(err);
  }

  invoke("get_desktop_wallpaper")
    .then((url) => {
      if (url) {
        state.desktopWallpaperUrl = url;
        renderBackground();
      }
    })
    .catch(() => {});

  if (state.config.ls_picture_path) {
    invoke("load_wallpaper_file", { path: state.config.ls_picture_path })
      .then((url) => {
        if (url) {
          state.customPictureUrl = url;
          renderBackground();
        }
      })
      .catch(() => {});
  }

  renderClockAndPositions();
  renderPlayer();
  renderBackground();

  await listen("lockscreen-mode", (event) => {
    const mode = event.payload?.mode || "normal";
    enterMode(mode);
  });

  await listen("media-state-changed", (event) => {
    if (event.payload) {
      state.media = { ...state.media, ...event.payload };
      state.lastSync = Date.now();
      renderPlayer();
      if (state.config.ls_bg_source === "cover") renderBackground();
      if (state.stage === "lyrics") ensureLyricsLoaded();
    }
  });

  await listen("config-changed", async (event) => {
    if (event.payload) {
      const prevPic = state.config.ls_picture_path;
      state.config = { ...state.config, ...event.payload };
      if (prevPic !== state.config.ls_picture_path && state.config.ls_picture_path) {
        state.customPictureUrl = await invoke("load_wallpaper_file", {
          path: state.config.ls_picture_path,
        }).catch(() => null);
      }
      renderClockAndPositions();
      renderPlayer();
      renderBackground();
    }
  });

  await listen("audio-fft", (event) => {
    if (event.payload) {
      state.fft = event.payload;
    }
  });

  clockTickTimer = setInterval(() => {
    renderClockAndPositions();
    renderProgressAndLyricsTick();
  }, 450);
}

document.addEventListener("DOMContentLoaded", () => {
  setupInteractions();
  initBackendSync();
});
