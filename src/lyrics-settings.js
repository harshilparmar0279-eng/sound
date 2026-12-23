import { invoke } from "@tauri-apps/api/core";
import {
  buildInterpolatedLine,
  LyricsRenderer,
  SAMPLE_DURATION_MS,
  SAMPLE_SYNCED_LYRICS,
} from "./lyrics-engine.js";
import {
  SAMPLE_MESSAGES_DURATION_MS,
  SAMPLE_MESSAGES_RAW,
} from "./messages_lyrics.js";
import {
  SAMPLE_SPIDER_DURATION_MS,
  SAMPLE_SPIDER_RAW,
} from "./spider_lyrics.js";
import {
  SAMPLE_WALL_DURATION_MS,
  SAMPLE_WALL_RAW,
} from "./wall_lyrics.js";
import {
  SAMPLE_SHIP_DURATION_MS,
  SAMPLE_SHIP_RAW,
} from "./ship_lyrics.js";
import {
  SAMPLE_BRANCH_DURATION_MS,
  SAMPLE_BRANCH_RAW,
} from "./branch_lyrics.js";
import {
  SAMPLE_COLLAGE_DURATION_MS,
  SAMPLE_COLLAGE_RAW,
} from "./collage_lyrics.js";
import {
  SAMPLE_GLOBE_DURATION_MS,
  SAMPLE_GLOBE_RAW,
} from "./globe_lyrics.js";
import {
  SAMPLE_FLYTHROUGH_DURATION_MS,
  SAMPLE_FLYTHROUGH_RAW,
} from "./flythrough_lyrics.js";
import {
  SAMPLE_CODE_DURATION_MS,
  SAMPLE_CODE_RAW,
} from "./code_lyrics.js";
import {
  SAMPLE_BLOOM_DURATION_MS,
  SAMPLE_BLOOM_RAW,
} from "./bloom_lyrics.js";
import {
  SAMPLE_FLASH_DURATION_MS,
  SAMPLE_FLASH_RAW,
} from "./flash_lyrics.js";
import {
  SAMPLE_VELVET_DURATION_MS,
  SAMPLE_VELVET_RAW,
} from "./velvet_lyrics.js";
import {
  SAMPLE_PILLAR_DURATION_MS,
  SAMPLE_PILLAR_RAW,
} from "./pillar_lyrics.js";
import {
  SAMPLE_EMBER_DURATION_MS,
  SAMPLE_EMBER_RAW,
} from "./ember_lyrics.js";
import {
  SAMPLE_ECHO_DURATION_MS,
  SAMPLE_ECHO_RAW,
} from "./echo_lyrics.js";
import {
  SAMPLE_KINETIC_DURATION_MS,
  SAMPLE_KINETIC_RAW,
} from "./kinetic_lyrics.js";

const SAMPLE_MESSAGES_LYRICS = SAMPLE_MESSAGES_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_SPIDER_LYRICS = SAMPLE_SPIDER_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_WALL_LYRICS = SAMPLE_WALL_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_SHIP_LYRICS = SAMPLE_SHIP_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_BRANCH_LYRICS = SAMPLE_BRANCH_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_COLLAGE_LYRICS = SAMPLE_COLLAGE_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_GLOBE_LYRICS = SAMPLE_GLOBE_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_FLYTHROUGH_LYRICS = SAMPLE_FLYTHROUGH_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_CODE_LYRICS = SAMPLE_CODE_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_BLOOM_LYRICS = SAMPLE_BLOOM_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_FLASH_LYRICS = SAMPLE_FLASH_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_VELVET_LYRICS = SAMPLE_VELVET_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_PILLAR_LYRICS = SAMPLE_PILLAR_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_EMBER_LYRICS = SAMPLE_EMBER_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_ECHO_LYRICS = SAMPLE_ECHO_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);
const SAMPLE_KINETIC_LYRICS = SAMPLE_KINETIC_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);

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

  // Text Size & Font
  const textSizeVal = Math.min(160, Math.max(60, Number(config.lyrics_text_size ?? 100)));
  const textSizeSlider = document.getElementById("lyricsTextSizeSlider");
  const textSizeLabel = document.getElementById("lyricsTextSizeVal");
  if (textSizeSlider) {
    textSizeSlider.value = String(textSizeVal);
    updateBlueSliderFill(textSizeSlider, 60, 160, textSizeVal);
  }
  if (textSizeLabel) {
    textSizeLabel.textContent = `${textSizeVal}%`;
  }
  const fontSelect = document.getElementById("lyricsFontSelect");
  if (fontSelect) {
    fontSelect.value = config.lyrics_font || "Inter";
  }

  // Conditional MOVEMENT section
  const movementGroup = document.getElementById("lyricsMovementGroup");
  const hideMovement =
    style === "lines" || style === "terminal" || style === "messages" || style === "wall";
  movementGroup?.classList.toggle("is-hidden", hideMovement);

  const scatterRow = document.getElementById("lyricsScatterRow");
  scatterRow?.classList.toggle("is-hidden", hideMovement || style === "collage" || style === "code" || style === "bloom" || style === "flash" || style === "velvet" || style === "pillar" || style === "ember" || style === "echo" || style === "kinetic");
  const scatterTitle = scatterRow?.querySelector(".settings-title");
  const scatterHint = scatterRow?.querySelector(".slider-hint-text");
  if (scatterTitle) {
    scatterTitle.textContent =
      style === "spider" || style === "branch"
        ? "Spread"
        : style === "globe"
        ? "Size"
        : "Scatter";
  }
  if (scatterHint) {
    scatterHint.textContent =
      style === "spider"
        ? "How wide the web reaches"
        : style === "branch"
        ? "How far branches reach from the line"
        : style === "globe"
        ? "How large the globe fills the screen"
        : style === "fly-through"
        ? "How far words stray from the flight path"
        : "How far words stray from the middle";
  }
  const tiltRow = document.getElementById("lyricsTiltRow");
  tiltRow?.classList.toggle(
    "is-hidden",
    style !== "big-words" &&
      style !== "lens" &&
      style !== "ship" &&
      style !== "collage" &&
      style !== "fly-through" &&
      style !== "code"
  );
  const tiltHint = tiltRow?.querySelector(".slider-hint-text");
  if (tiltHint) {
    tiltHint.textContent =
      style === "ship"
        ? "How much the wall drifts in 3D"
        : style === "collage"
        ? "How much the cutouts lean"
        : style === "fly-through"
        ? "How much words lean as you fly past"
        : style === "code"
        ? "How much the 3D editor camera angles"
        : "How much they lean";
  }
  document.getElementById("lyricsGlassRow")?.classList.toggle("is-hidden", style !== "lens");
  document.getElementById("lyricsBloomGlowRow")?.classList.toggle("is-hidden", style !== "bloom");
  document.getElementById("lyricsFlashIntensityRow")?.classList.toggle("is-hidden", style !== "flash");
  document.getElementById("lyricsFlashBeatInvertRow")?.classList.toggle("is-hidden", style !== "flash");
  document.getElementById("lyricsVelvetGlitchRow")?.classList.toggle("is-hidden", style !== "velvet");
  document.getElementById("lyricsVelvetHeartWipeRow")?.classList.toggle("is-hidden", style !== "velvet");
  document.getElementById("lyricsPillarOrbitRow")?.classList.toggle("is-hidden", style !== "pillar");
  document.getElementById("lyricsEmberGrainRow")?.classList.toggle("is-hidden", style !== "ember");
  document.getElementById("lyricsEmberColorFlashRow")?.classList.toggle("is-hidden", style !== "ember");
  document.getElementById("lyricsEchoSheenRow")?.classList.toggle("is-hidden", style !== "echo");
  document.getElementById("lyricsEchoLightLeaksRow")?.classList.toggle("is-hidden", style !== "echo");
  document.getElementById("lyricsKineticEnergyRow")?.classList.toggle("is-hidden", style !== "kinetic");
  document.getElementById("lyricsKineticLightFlashesRow")?.classList.toggle("is-hidden", style !== "kinetic");
  document.getElementById("lyricsPicturesRow")?.classList.toggle(
    "is-hidden",
    style !== "big-words" &&
      style !== "lens" &&
      style !== "branch" &&
      style !== "globe" &&
      style !== "fly-through"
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

  const glowVal = Number(config.lyrics_glow ?? 65);
  const glowSlider = document.getElementById("lyricsBloomGlowSlider");
  if (glowSlider) {
    glowSlider.value = String(glowVal);
    updateBlueSliderFill(glowSlider, 0, 100, glowVal);
  }

  const intVal = Number(config.lyrics_intensity ?? 70);
  const intSlider = document.getElementById("lyricsFlashIntensitySlider");
  if (intSlider) {
    intSlider.value = String(intVal);
    updateBlueSliderFill(intSlider, 0, 100, intVal);
  }

  const glitchVal = Number(config.lyrics_glitch ?? 55);
  const glitchSlider = document.getElementById("lyricsVelvetGlitchSlider");
  if (glitchSlider) {
    glitchSlider.value = String(glitchVal);
    updateBlueSliderFill(glitchSlider, 0, 100, glitchVal);
  }

  const orbitVal = Number(config.lyrics_orbit ?? 70);
  const orbitSlider = document.getElementById("lyricsPillarOrbitSlider");
  if (orbitSlider) {
    orbitSlider.value = String(orbitVal);
    updateBlueSliderFill(orbitSlider, 0, 100, orbitVal);
  }

  const grainVal = Number(config.lyrics_grain ?? 65);
  const grainSlider = document.getElementById("lyricsEmberGrainSlider");
  if (grainSlider) {
    grainSlider.value = String(grainVal);
    updateBlueSliderFill(grainSlider, 0, 100, grainVal);
  }

  const sheenVal = Number(config.lyrics_sheen ?? 75);
  const sheenSlider = document.getElementById("lyricsEchoSheenSlider");
  if (sheenSlider) {
    sheenSlider.value = String(sheenVal);
    updateBlueSliderFill(sheenSlider, 0, 100, sheenVal);
  }

  const energyVal = Number(config.lyrics_energy ?? 75);
  const energySlider = document.getElementById("lyricsKineticEnergySlider");
  if (energySlider) {
    energySlider.value = String(energyVal);
    updateBlueSliderFill(energySlider, 0, 100, energyVal);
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
    const activeStyle = state.config.lyrics_style || "lines";
    const isMessagesPreview = !useLive && activeStyle === "messages";
    const isSpiderPreview = !useLive && activeStyle === "spider";
    const isWallPreview = !useLive && activeStyle === "wall";
    const isShipPreview = !useLive && activeStyle === "ship";
    const isBranchPreview = !useLive && activeStyle === "branch";
    const isCollagePreview = !useLive && activeStyle === "collage";
    const isGlobePreview = !useLive && activeStyle === "globe";
    const isFlyPreview = !useLive && activeStyle === "fly-through";
    const isCodePreview = !useLive && activeStyle === "code";
    const isBloomPreview = !useLive && activeStyle === "bloom";
    const isFlashPreview = !useLive && activeStyle === "flash";
    const isVelvetPreview = !useLive && activeStyle === "velvet";
    const isPillarPreview = !useLive && activeStyle === "pillar";
    const isEmberPreview = !useLive && activeStyle === "ember";
    const isEchoPreview = !useLive && activeStyle === "echo";
    const isKineticPreview = !useLive && activeStyle === "kinetic";
    let posMs;
    if (useLive) {
      posMs = m.position_ms || 0;
      if (m.is_playing) posMs += Date.now() - state.lastMediaSyncTime;
      if (m.duration_ms > 0) posMs = Math.min(posMs, m.duration_ms);
    } else if (isMessagesPreview) {
      posMs = ts % SAMPLE_MESSAGES_DURATION_MS;
    } else if (isSpiderPreview) {
      posMs = ts % SAMPLE_SPIDER_DURATION_MS;
    } else if (isWallPreview) {
      posMs = ts % SAMPLE_WALL_DURATION_MS;
    } else if (isShipPreview) {
      posMs = ts % SAMPLE_SHIP_DURATION_MS;
    } else if (isBranchPreview) {
      posMs = ts % SAMPLE_BRANCH_DURATION_MS;
    } else if (isCollagePreview) {
      posMs = ts % SAMPLE_COLLAGE_DURATION_MS;
    } else if (isGlobePreview) {
      posMs = ts % SAMPLE_GLOBE_DURATION_MS;
    } else if (isFlyPreview) {
      posMs = ts % SAMPLE_FLYTHROUGH_DURATION_MS;
    } else if (isCodePreview) {
      posMs = ts % SAMPLE_CODE_DURATION_MS;
    } else if (isBloomPreview) {
      posMs = ts % SAMPLE_BLOOM_DURATION_MS;
    } else if (isFlashPreview) {
      posMs = ts % SAMPLE_FLASH_DURATION_MS;
    } else if (isVelvetPreview) {
      posMs = ts % SAMPLE_VELVET_DURATION_MS;
    } else if (isPillarPreview) {
      posMs = ts % SAMPLE_PILLAR_DURATION_MS;
    } else if (isEmberPreview) {
      posMs = ts % SAMPLE_EMBER_DURATION_MS;
    } else if (isEchoPreview) {
      posMs = ts % SAMPLE_ECHO_DURATION_MS;
    } else if (isKineticPreview) {
      posMs = ts % SAMPLE_KINETIC_DURATION_MS;
    } else {
      posMs = ts % SAMPLE_DURATION_MS;
    }

    previewRenderer.render({
      config: state.config,
      lines: useLive
        ? previewLyricsData.synced
        : isMessagesPreview
        ? SAMPLE_MESSAGES_LYRICS
        : isSpiderPreview
        ? SAMPLE_SPIDER_LYRICS
        : isWallPreview
        ? SAMPLE_WALL_LYRICS
        : isShipPreview
        ? SAMPLE_SHIP_LYRICS
        : isBranchPreview
        ? SAMPLE_BRANCH_LYRICS
        : isCollagePreview
        ? SAMPLE_COLLAGE_LYRICS
        : isGlobePreview
        ? SAMPLE_GLOBE_LYRICS
        : isFlyPreview
        ? SAMPLE_FLYTHROUGH_LYRICS
        : isCodePreview
        ? SAMPLE_CODE_LYRICS
        : isBloomPreview
        ? SAMPLE_BLOOM_LYRICS
        : isFlashPreview
        ? SAMPLE_FLASH_LYRICS
        : isVelvetPreview
        ? SAMPLE_VELVET_LYRICS
        : isPillarPreview
        ? SAMPLE_PILLAR_LYRICS
        : isEmberPreview
        ? SAMPLE_EMBER_LYRICS
        : isEchoPreview
        ? SAMPLE_ECHO_LYRICS
        : isKineticPreview
        ? SAMPLE_KINETIC_LYRICS
        : SAMPLE_SYNCED_LYRICS,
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
  bindSlider("lyricsTextSizeSlider", "lyrics_text_size", 60, 160);
  document.getElementById("lyricsFontSelect")?.addEventListener("change", (e) => {
    patchConfig({ lyrics_font: e.target.value || "Inter" });
  });

  bindSlider("lyricsScatterSlider", "lyrics_scatter");
  bindSlider("lyricsTiltSlider", "lyrics_tilt");
  bindSlider("lyricsGlassSlider", "lyrics_glass");
  bindSlider("lyricsBloomGlowSlider", "lyrics_glow");
  bindSlider("lyricsFlashIntensitySlider", "lyrics_intensity");
  bindSlider("lyricsVelvetGlitchSlider", "lyrics_glitch");
  bindSlider("lyricsPillarOrbitSlider", "lyrics_orbit");
  bindSlider("lyricsEmberGrainSlider", "lyrics_grain");
  bindSlider("lyricsEchoSheenSlider", "lyrics_sheen");
  bindSlider("lyricsKineticEnergySlider", "lyrics_energy");
  bindSlider("lyricsStarsWidthSlider", "stars_line_width", 0.5, 3.0);

  // Reset to Default
  document.getElementById("lyricsMovementReset")?.addEventListener("click", () => {
    patchConfig({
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
