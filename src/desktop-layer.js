import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { renderLiveSceneFrame } from "./live-scenes.js";
import { LyricsRenderer } from "./lyrics-engine.js";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

const state = {
  config: {
    desktop: false,
    desktop_enabled: false,
    desktop_style: "turntable",
    desktop_live_scene: "light-wall",
    desktop_live_keep_when_idle: true,
    ls_live_scene: "light-wall",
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
  fft: { bass: 0.08, mid: 0.08, high: 0.08 },
  pausedByFullscreen: false,
  lastSync: Date.now(),
  lyrics: { trackKey: "", data: null },
};

let liveAnimId = null;
let lyricsAnimId = null;
let progressTimer = null;
let lyricsRenderer = null;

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

function shouldBeVisible() {
  const enabled = Boolean(state.config.desktop || state.config.desktop_enabled);
  if (!enabled || state.pausedByFullscreen) return false;
  if (state.media.is_active) return true;
  return state.config.desktop_style === "live" && Boolean(state.config.desktop_live_keep_when_idle);
}

function syncFftDemand() {
  if (!isTauri) return;
  const needFft =
    shouldBeVisible() &&
    !state.pausedByFullscreen &&
    (state.config.desktop_style === "live" ||
      (state.config.desktop_style === "lyrics" &&
        (state.config.lyrics_bg === "live" || state.config.lyrics_bg === "cover")));
  invoke("set_audio_fft_active", { active: needFft, source: "desktop" }).catch(() => {});
}

function updateBackdropAndAura() {
  const bgBlur = document.getElementById("dlBgBlur");
  const bgAura = document.getElementById("dlBgAura");
  const art = state.media.is_active && state.media.thumbnail_base64 ? state.media.thumbnail_base64 : null;

  if (art) {
    bgBlur.style.backgroundImage = `url("${art}")`;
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
        bgAura.style.background = `radial-gradient(circle at 50% 44%, rgba(${r}, ${g}, ${b}, 0.85) 0%, rgba(${Math.floor(
          r * 0.28
        )}, ${Math.floor(g * 0.28)}, ${Math.floor(b * 0.28)}, 0.96) 70%, #050609 100%)`;
      } catch {
        bgAura.style.background = `radial-gradient(circle at 50% 44%, #312e81 0%, #06070c 80%)`;
      }
    };
    img.src = art;
  } else {
    bgBlur.style.backgroundImage = `radial-gradient(circle at 40% 35%, #1e293b 0%, #090b10 70%)`;
    bgAura.style.background = `radial-gradient(circle at 50% 44%, #1e1b4b 0%, #06070c 80%)`;
  }
}

function renderMediaContent() {
  const m = state.media;
  const art = m.is_active && m.thumbnail_base64 ? m.thumbnail_base64 : "";

  ["ttSleeveImg", "ttLabelImg", "slCoverImg", "slLabelImg", "auCoverImg"].forEach((id) => {
    const img = document.getElementById(id);
    if (!img) return;
    if (art) {
      if (img.src !== art) img.src = art;
      img.style.visibility = "visible";
    } else {
      img.removeAttribute("src");
      img.style.visibility = "hidden";
    }
  });

  const playing = Boolean(m.is_active && m.is_playing);
  document.getElementById("ttVinyl")?.classList.toggle("spinning", playing);
  document.getElementById("ttTonearm")?.classList.toggle("playing", playing);
  document.getElementById("ttPowerRing")?.classList.toggle("on", Boolean(m.is_active));
  document.getElementById("slVinyl")?.classList.toggle("is-playing", playing);

  const titleText = m.is_active ? m.title || "Unknown Track" : "";
  const artistText = m.is_active ? m.artist || "Unknown Artist" : "";
  document.getElementById("slTitle").textContent = titleText;
  document.getElementById("slArtist").textContent = artistText;
  document.getElementById("auTitle").textContent = titleText;
  document.getElementById("auArtist").textContent = artistText;

  updateBackdropAndAura();
  renderProgressOnly();

  if (state.config.desktop_style === "lyrics") {
    ensureLyricsLoaded();
  }
}

function renderProgressOnly() {
  const pos = getEffectivePositionMs();
  const dur = state.media.duration_ms || 0;
  const rem = dur > pos ? dur - pos : 0;
  const pct = dur > 0 ? Math.min(100, Math.max(0, (pos / dur) * 100)) : 0;

  ["sl", "au"].forEach((p) => {
    const fill = document.getElementById(`${p}ProgressFill`);
    const el = document.getElementById(`${p}Elapsed`);
    const rm = document.getElementById(`${p}Remaining`);
    if (fill) fill.style.width = `${pct.toFixed(2)}%`;
    if (el) el.textContent = formatTime(pos);
    if (rm) rm.textContent = dur > 0 ? `-${formatTime(rem)}` : "0:00";
  });
}

async function ensureLyricsLoaded() {
  if (!state.media.is_active || !state.media.title) {
    state.lyrics = { trackKey: "", data: null };
    return;
  }

  const key = `${state.media.title}||${state.media.artist}`;
  if (state.lyrics.trackKey === key && state.lyrics.data) {
    return;
  }

  state.lyrics = { trackKey: key, data: null };
  if (!isTauri) return;
  try {
    const res = await invoke("fetch_lyrics", {
      trackName: state.media.title,
      artistName: state.media.artist || "",
    });
    if (state.lyrics.trackKey === key) {
      state.lyrics.data = res;
    }
  } catch {
    // Fallback handled gracefully by LyricsRenderer
  }
}

function startLyricsLoop() {
  if (lyricsAnimId) return;
  if (!lyricsRenderer) {
    const host = document.getElementById("dlLyricsEngineHost");
    if (host) lyricsRenderer = new LyricsRenderer(host, { isPreview: false });
  }
  let lastTs = 0;
  const loop = (ts) => {
    lyricsAnimId = requestAnimationFrame(loop);
    if (!shouldBeVisible() || state.config.desktop_style !== "lyrics" || !lyricsRenderer) return;
    const mode = state.config.performance_mode || "best";
    if (mode === "light" && ts - lastTs < 32) return;
    lastTs = ts;
    const data = state.lyrics.data;
    const lines = data?.found && data.synced?.length
      ? data.synced
      : !data?.plain && state.media.is_active
      ? [{ time_ms: 0, end_ms: 600000, text: state.media.title || "", words: [] }]
      : null;

    lyricsRenderer.render({
      config: state.config,
      lines,
      plain: data?.plain || null,
      positionMs: getEffectivePositionMs(),
      timeSec: ts / 1000,
      fft: state.media.is_active && state.media.is_playing ? state.fft : { bass: 0.08, mid: 0.08, high: 0.08 },
      thumbnailUrl: state.media.is_active ? state.media.thumbnail_base64 : null,
      trackTitle: state.media.is_active ? state.media.title || "" : "",
      trackArtist: state.media.is_active ? state.media.artist || "" : "",
      liveSceneId: state.config.desktop_live_scene || state.config.ls_live_scene || "light-wall",
    });
  };
  lyricsAnimId = requestAnimationFrame(loop);
}

function stopLyricsLoop() {
  if (lyricsAnimId) {
    cancelAnimationFrame(lyricsAnimId);
    lyricsAnimId = null;
  }
}

function startLiveLoop() {
  if (liveAnimId) return;
  const canvas = document.getElementById("dlLiveCanvas");
  let lastTs = 0;
  const loop = (ts) => {
    liveAnimId = requestAnimationFrame(loop);
    if (!shouldBeVisible() || state.config.desktop_style !== "live") return;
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
      const fft = state.media.is_active && state.media.is_playing
        ? state.fft
        : { bass: 0.08, mid: 0.08, high: 0.08 };
      renderLiveSceneFrame(
        ctx,
        canvas.width,
        canvas.height,
        state.config.desktop_live_scene || "light-wall",
        ts / 1000,
        fft
      );
    }
  };
  liveAnimId = requestAnimationFrame(loop);
}

function stopLiveLoop() {
  if (liveAnimId) {
    cancelAnimationFrame(liveAnimId);
    liveAnimId = null;
  }
}

function applyAllState() {
  const root = document.getElementById("dlRoot");
  const visible = shouldBeVisible();
  const style = state.config.desktop_style || "turntable";

  root.classList.toggle("is-visible", visible);
  root.classList.remove("mode-turntable", "mode-sleeve", "mode-aura", "mode-lyrics", "mode-live");
  root.classList.add(`mode-${style}`);

  if (visible && style === "live") {
    startLiveLoop();
  } else {
    stopLiveLoop();
  }

  if (visible && style === "lyrics") {
    ensureLyricsLoaded();
    startLyricsLoop();
  } else {
    stopLyricsLoop();
  }

  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
  if (visible && state.media.is_active && state.media.is_playing) {
    progressTimer = setInterval(renderProgressOnly, 350);
  }

  syncFftDemand();
}

async function initBackendSync() {
  if (!isTauri) {
    applyAllState();
    renderMediaContent();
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

  renderMediaContent();
  applyAllState();

  await listen("media-state-changed", (event) => {
    if (event.payload) {
      state.media = { ...state.media, ...event.payload };
      state.lastSync = Date.now();
      renderMediaContent();
      applyAllState();
    }
  });

  await listen("config-changed", (event) => {
    if (event.payload) {
      state.config = { ...state.config, ...event.payload };
      renderMediaContent();
      applyAllState();
    }
  });

  await listen("desktop-render-paused", (event) => {
    state.pausedByFullscreen = Boolean(event.payload?.paused);
    applyAllState();
  });

  await listen("audio-fft", (event) => {
    if (event.payload) {
      state.fft = event.payload;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initBackendSync();
});
