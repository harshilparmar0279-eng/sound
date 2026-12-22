import { invoke } from "@tauri-apps/api/core";
import { LyricsRenderer, SAMPLE_DURATION_MS, SAMPLE_SYNCED_LYRICS } from "./lyrics-engine.js";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

export const LYRICS_COLOR_SWATCHES = [
  { val: "album", label: "From the album", rainbow: true },
  { val: "#ffffff", hex: "#ffffff" },
  { val: "#000000", hex: "#000000" },
  { val: "#fcd34d", hex: "#fcd34d" },
  { val: "#fb923c", hex: "#fb923c" },
  { val: "#f87171", hex: "#f87171" },
  { val: "#f472b6", hex: "#f472b6" },
  { val: "#a78bfa", hex: "#a78bfa" },
  { val: "#60a5fa", hex: "#60a5fa" },
  { val: "#2dd4bf", hex: "#2dd4bf" },
  { val: "#4ade80", hex: "#4ade80" },
];

let previewRenderer = null;
let previewAnimId = null;
let previewTrackKey = "";
let previewLyricsData = null;

function updateBlueSliderFill(slider, min, max, value) {
  if (!slider) return;
  const pct = ((value - min) / (max - min)) * 100;
  slider.style.background = `linear-gradient(to right, #0a84ff 0%, #0a84ff ${pct}%, var(--range-track, #2c2c32) ${pct}%, var(--range-track, #2c2c32) 100%)`;
}

export function renderLyricsSettings(config) {
  const style = config.lyrics_style || "lines";
  let bg = config.lyrics_bg || "black";
  if (style === "terminal" && bg !== "black" && bg !== "white") {
    bg = "black";
  }

  // Style buttons
  document.querySelectorAll("[data-lyrics-style]").forEach((btn) => {
    btn.classList.toggle("selected", btn.dataset.lyricsStyle === style);
  });

  // Background pills (5 for normal, 2 for terminal)
  const bgGrid = document.getElementById("lyricsBgPills");
  const isTerminal = style === "terminal";
  if (bgGrid) {
    bgGrid.classList.toggle("two-col", isTerminal);
  }
  document.querySelectorAll("[data-lyrics-bg-col]").forEach((col) => {
    const val = col.dataset.lyricsBgCol;
    const hidden = isTerminal && val !== "black" && val !== "white";
    col.classList.toggle("is-hidden", hidden);
    const pill = col.querySelector(".lyrics-bg-pill");
    if (pill) {
      pill.classList.toggle("selected", val === bg);
    }
  });

  // Color swatches
  document.querySelectorAll("[data-lyrics-color]").forEach((btn) => {
    btn.classList.toggle("selected", btn.dataset.lyricsColor === (config.lyrics_color || "#ffffff"));
  });

  // Conditional MOVEMENT section
  const movementGroup = document.getElementById("lyricsMovementGroup");
  const hideMovement = style === "lines" || style === "terminal";
  movementGroup?.classList.toggle("is-hidden", hideMovement);

  document.getElementById("lyricsScatterRow")?.classList.toggle("is-hidden", hideMovement);
  document.getElementById("lyricsTiltRow")?.classList.toggle(
    "is-hidden",
    style !== "big-words" && style !== "lens"
  );
  document.getElementById("lyricsGlassRow")?.classList.toggle("is-hidden", style !== "lens");
  document.getElementById("lyricsPicturesRow")?.classList.toggle(
    "is-hidden",
    style !== "big-words" && style !== "lens"
  );
  const showCoverInside =
    (style === "big-words" || style === "lens" || style === "stars") &&
    (bg === "black" || bg === "white");
  document.getElementById("lyricsCoverInsideRow")?.classList.toggle("is-hidden", !showCoverInside);
  document.getElementById("lyricsStarsWidthRow")?.classList.toggle("is-hidden", style !== "stars");
  document.getElementById("lyricsStarsMotionRow")?.classList.toggle("is-hidden", style !== "stars");
  document.getElementById("lyricsResetWrap")?.classList.toggle("is-hidden", hideMovement);

  const starsMotion = config.lyrics_stars_motion === "breathing" ? "breathing" : "static";
  document.querySelectorAll("[data-stars-motion]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.starsMotion === starsMotion);
  });

  const widthVal = Math.min(3.0, Math.max(0.5, Number(config.stars_line_width ?? 1.0)));
  const widthSlider = document.getElementById("lyricsStarsWidthSlider");
  const widthLabel = document.getElementById("lyricsStarsWidthVal");
  if (widthSlider) {
    widthSlider.value = widthVal.toFixed(1);
    updateBlueSliderFill(widthSlider, 0.5, 3.0, widthVal);
  }
  if (widthLabel) {
    widthLabel.textContent = `${widthVal.toFixed(1)}x`;
  }

  // Sliders
  const scatterVal = Number(config.lyrics_scatter ?? 40);
  const scatterSlider = document.getElementById("lyricsScatterSlider");
  if (scatterSlider) {
    scatterSlider.value = String(scatterVal);
    updateBlueSliderFill(scatterSlider, 0, 100, scatterVal);
  }

  const tiltVal = Number(config.lyrics_tilt ?? 35);
  const tiltSlider = document.getElementById("lyricsTiltSlider");
  if (tiltSlider) {
    tiltSlider.value = String(tiltVal);
    updateBlueSliderFill(tiltSlider, 0, 100, tiltVal);
  }

  const glassVal = Number(config.lyrics_glass ?? 50);
  const glassSlider = document.getElementById("lyricsGlassSlider");
  if (glassSlider) {
    glassSlider.value = String(glassVal);
    updateBlueSliderFill(glassSlider, 0, 100, glassVal);
  }

  // Switches
  document.querySelectorAll("[data-lyrics-switch]").forEach((btn) => {
    const key = btn.dataset.lyricsSwitch;
    const isOn =
      key === "lyrics_on_desktop"
        ? Boolean((config.desktop || config.desktop_enabled) && config.desktop_style === "lyrics")
        : Boolean(config[key]);
    btn.classList.toggle("is-on", isOn);
    btn.setAttribute("aria-checked", String(isOn));
  });
}

function buildSwatches(patchConfig) {
  const row = document.getElementById("lyricsColorsRow");
  if (!row) return;
  row.innerHTML = LYRICS_COLOR_SWATCHES.map(
    (s) => `
    <div class="swatch-slot">
      <button
        class="color-swatch ${s.rainbow ? "rainbow" : ""}"
        data-lyrics-color="${s.val}"
        ${s.hex ? `style="background:${s.hex};"` : ""}
        aria-label="${s.label || s.val}"
        type="button"
      ></button>
      ${s.label ? `<span class="swatch-sub">${s.label}</span>` : ""}
    </div>
  `
  ).join("");

  row.querySelectorAll("[data-lyrics-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      patchConfig({ lyrics_color: btn.dataset.lyricsColor });
    });
  });
}

export async function refreshLyricsPreviewTrack(media) {
  if (!media?.is_active || !media.title) {
    previewTrackKey = "";
    previewLyricsData = null;
    return;
  }
  const key = `${media.title}||${media.artist || ""}`;
  if (key === previewTrackKey) return;
  previewTrackKey = key;
  previewLyricsData = null;

  if (!isTauri) return;
  try {
    const res = await invoke("fetch_lyrics", {
      trackName: media.title,
      artistName: media.artist || "",
    });
    if (previewTrackKey === key && res?.found) {
      previewLyricsData = res;
    }
  } catch {
    // Fallback to sample lyrics cleanly
  }
}

function startLyricsPreviewLoop(state) {
  if (previewAnimId) return;
  const host = document.getElementById("lyricsPreviewCard");
  if (!host) return;
  previewRenderer = new LyricsRenderer(host, { isPreview: true });

  const loop = (ts) => {
    previewAnimId = requestAnimationFrame(loop);
    const page = document.getElementById("page-lyrics");
    if (!page || !page.classList.contains("active")) return;

    const m = state.media;
    const useLive = Boolean(m?.is_active && previewLyricsData?.found);
    let posMs;
    if (useLive) {
      posMs = m.position_ms || 0;
      if (m.is_playing) posMs += Date.now() - state.lastMediaSyncTime;
      if (m.duration_ms > 0) posMs = Math.min(posMs, m.duration_ms);
    } else {
      posMs = ts % SAMPLE_DURATION_MS;
    }

    previewRenderer.render({
      config: state.config,
      lines: useLive ? previewLyricsData.synced : SAMPLE_SYNCED_LYRICS,
      plain: useLive ? previewLyricsData.plain : null,
      positionMs: posMs,
      timeSec: ts / 1000,
      fft: state.fft || { bass: 0.14, mid: 0.14, high: 0.14 },
      thumbnailUrl: m?.is_active ? m.thumbnail_base64 : null,
      trackTitle: m?.is_active ? m.title || "" : "",
      trackArtist: m?.is_active ? m.artist || "" : "",
      liveSceneId: state.config.desktop_live_scene || state.config.ls_live_scene || "light-wall",
    });
  };

  previewAnimId = requestAnimationFrame(loop);
}

export function setupLyricsSettings(state, onLocalConfigUpdated) {
  const patchConfig = async (patch) => {
    Object.assign(state.config, patch);
    if ("lyrics_on_desktop" in patch) {
      if (patch.lyrics_on_desktop) {
        state.config.desktop = true;
        state.config.desktop_enabled = true;
        state.config.desktop_style = "lyrics";
      } else {
        state.config.desktop = false;
        state.config.desktop_enabled = false;
      }
    }
    onLocalConfigUpdated();

    if (isTauri) {
      try {
        const updated = await invoke("save_island_settings", { patch });
        if (updated && typeof updated === "object") {
          state.config = { ...state.config, ...updated };
          onLocalConfigUpdated();
        }
      } catch (err) {
        console.error("Failed to save lyrics setting:", err);
      }
    }
  };

  buildSwatches(patchConfig);

  // 5 Style buttons
  document.querySelectorAll("[data-lyrics-style]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextStyle = btn.dataset.lyricsStyle;
      const patch = { lyrics_style: nextStyle };
      if (
        nextStyle === "terminal" &&
        state.config.lyrics_bg !== "black" &&
        state.config.lyrics_bg !== "white"
      ) {
        patch.lyrics_bg = "black";
      }
      patchConfig(patch);
    });
  });

  // Background pills
  document.querySelectorAll("[data-lyrics-bg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      patchConfig({ lyrics_bg: btn.dataset.lyricsBg });
    });
  });

  // Movement sliders
  const bindSlider = (id, key, min = 0, max = 100) => {
    const el = document.getElementById(id);
    el?.addEventListener("input", () => {
      const val = Number(el.value);
      state.config[key] = val;
      updateBlueSliderFill(el, min, max, val);
      patchConfig({ [key]: val });
    });
  };
  bindSlider("lyricsScatterSlider", "lyrics_scatter");
  bindSlider("lyricsTiltSlider", "lyrics_tilt");
  bindSlider("lyricsGlassSlider", "lyrics_glass");
  bindSlider("lyricsStarsWidthSlider", "stars_line_width", 0.5, 3.0);

  // Reset to Default
  document.getElementById("lyricsMovementReset")?.addEventListener("click", () => {
    patchConfig({
      lyrics_scatter: 40,
      lyrics_tilt: 35,
      lyrics_glass: 50,
      lyrics_pictures: true,
      lyrics_stars_motion: "static",
      stars_line_width: 1.0,
    });
  });

  // Stars pattern motion toggle (Static | Breathing)
  document.querySelectorAll("[data-stars-motion]").forEach((btn) => {
    btn.addEventListener("click", () => {
      patchConfig({ lyrics_stars_motion: btn.dataset.starsMotion });
    });
  });

  // Switches
  document.querySelectorAll("[data-lyrics-switch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.lyricsSwitch;
      if (key === "lyrics_on_desktop") {
        const cur = Boolean(
          (state.config.desktop || state.config.desktop_enabled) &&
            state.config.desktop_style === "lyrics"
        );
        patchConfig({ lyrics_on_desktop: !cur });
      } else {
        patchConfig({ [key]: !state.config[key] });
      }
    });
  });

  startLyricsPreviewLoop(state);
}
