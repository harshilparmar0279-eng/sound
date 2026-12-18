import { invoke } from "@tauri-apps/api/core";
import { LIVE_SCENES, renderLiveSceneFrame } from "./live-scenes.js";
import { playLockSound, playUnlockSound } from "./lock-sounds.js";
import { GALLERY_WALLPAPERS, getGalleryWallpaperUrl } from "./wallpaper-gallery.js";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

const CLOCK_FONT_CSS = {
  Mono: `"Cascadia Mono", "Consolas", monospace`,
  Light: `"Segoe UI Light", "Segoe UI Variable", sans-serif`,
  Classic: `"Georgia", "Times New Roman", serif`,
  Rounded: `"Segoe UI Variable Display", "Segoe UI", sans-serif`,
  Bold: `"Segoe UI Black", "Impact", sans-serif`,
  Editorial: `"Palatino Linotype", "Georgia", serif`,
};

let desktopWallpaperUrl = null;
let customPictureUrl = null;
let liveSceneThumbAnimId = null;
let recordingShortcut = false;

function updateBlueSliderFill(slider, min, max, value) {
  if (!slider) return;
  const pct = ((value - min) / (max - min)) * 100;
  slider.style.background = `linear-gradient(to right, #0a84ff 0%, #0a84ff ${pct}%, #2c2c32 ${pct}%, #2c2c32 100%)`;
}

function getPreviewBackgroundUrl(config, media) {
  if (config.ls_bg_source === "cover" && media?.thumbnail_base64) {
    return media.thumbnail_base64;
  }
  if (config.ls_bg_source === "picture") {
    if (config.ls_gallery_id) {
      return getGalleryWallpaperUrl(config.ls_gallery_id);
    }
    if (customPictureUrl) {
      return customPictureUrl;
    }
  }
  return desktopWallpaperUrl || null;
}

function formatPreviewClock(config) {
  const now = new Date();
  let hours = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, "0");
  const showAmPm = config.ls_clock_ampm === "on";
  let suffix = "";
  if (showAmPm) {
    suffix = hours >= 12 ? " PM" : " AM";
    hours = hours % 12 || 12;
  } else if (config.ls_clock_ampm === "auto") {
    hours = hours % 12 || 12;
  }
  const dayStr = now.toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  return {
    time: `${hours}:${mins}${suffix}`,
    date: dayStr,
  };
}

function applyClockPositionToMini(el, pos) {
  if (!el) return;
  const map = {
    "top-left": ["22%", "24%"],
    "top-center": ["50%", "24%"],
    "top-right": ["78%", "24%"],
    "middle-left": ["22%", "48%"],
    center: ["50%", "48%"],
    "middle-right": ["78%", "48%"],
    "bottom-left": ["22%", "72%"],
    "bottom-center": ["50%", "72%"],
    "bottom-right": ["78%", "72%"],
  };
  const [lx, ty] = map[pos] || ["50%", "24%"];
  el.style.left = lx;
  el.style.top = ty;
}

export function renderLockScreenSettings(config, media) {
  // Master Card
  const masterSwitch = document.getElementById("lsMasterSwitch");
  const masterIcon = document.getElementById("lsMasterIcon");
  const previewBtn = document.getElementById("lsPreviewBtn");
  if (masterSwitch) {
    masterSwitch.classList.toggle("is-on", Boolean(config.lock_screen));
    masterSwitch.setAttribute("aria-checked", String(Boolean(config.lock_screen)));
  }
  if (masterIcon) {
    masterIcon.classList.toggle("is-on", Boolean(config.lock_screen));
  }
  if (previewBtn) {
    previewBtn.disabled = !config.lock_screen;
    previewBtn.style.opacity = config.lock_screen ? "1" : "0.45";
  }

  // Option cards (Source & Player Glass)
  document.querySelectorAll("[data-ls-card]").forEach((card) => {
    const key = card.dataset.lsCard;
    const val = card.dataset.lsVal;
    card.classList.toggle("selected", config[key] === val);
  });

  // Conditional Picture vs Live panels
  document.getElementById("lsPictureRow")?.classList.toggle("is-hidden", config.ls_bg_source !== "picture");
  document.getElementById("lsLiveRow")?.classList.toggle("is-hidden", config.ls_bg_source !== "live");

  const picSubtitle = document.getElementById("lsPictureSubtitle");
  if (picSubtitle) {
    if (config.ls_gallery_id) {
      const found = GALLERY_WALLPAPERS.find((g) => g.id === config.ls_gallery_id);
      picSubtitle.textContent = found ? `Gallery: ${found.name}` : "Gallery wallpaper selected";
    } else if (config.ls_picture_name) {
      picSubtitle.textContent = config.ls_picture_name;
    } else {
      picSubtitle.textContent = "None chosen yet: your desktop wallpaper meanwhile";
    }
  }

  // Live scene selection
  document.querySelectorAll(".live-scene-card").forEach((card) => {
    card.classList.toggle("selected", card.dataset.sceneId === config.ls_live_scene);
  });

  // Sliders
  const blurSlider = document.getElementById("lsBlurSlider");
  const blurText = document.getElementById("lsBlurText");
  const blurVal = Number(config.ls_bg_blur ?? 100);
  if (blurSlider) {
    blurSlider.value = String(blurVal);
    updateBlueSliderFill(blurSlider, 0, 100, blurVal);
  }
  if (blurText) blurText.textContent = `${blurVal}%`;

  const clockSizeSlider = document.getElementById("lsClockSizeSlider");
  const clockSizeText = document.getElementById("lsClockSizeText");
  const clockSizeVal = Number(config.ls_clock_size ?? 100);
  if (clockSizeSlider) {
    clockSizeSlider.value = String(clockSizeVal);
    updateBlueSliderFill(clockSizeSlider, 50, 160, clockSizeVal);
  }
  if (clockSizeText) clockSizeText.textContent = `${clockSizeVal}%`;

  const opacitySlider = document.getElementById("lsPlayerOpacitySlider");
  const opacityText = document.getElementById("lsPlayerOpacityText");
  const opacityVal = Number(config.ls_player_opacity ?? 100);
  if (opacitySlider) {
    opacitySlider.value = String(opacityVal);
    updateBlueSliderFill(opacitySlider, 0, 100, opacityVal);
  }
  if (opacityText) opacityText.textContent = `${opacityVal}%`;

  const playerSizeSlider = document.getElementById("lsPlayerSizeSlider");
  const playerSizeText = document.getElementById("lsPlayerSizeText");
  const playerSizeVal = Number(config.ls_player_size ?? 100);
  if (playerSizeSlider) {
    playerSizeSlider.value = String(playerSizeVal);
    updateBlueSliderFill(playerSizeSlider, 60, 150, playerSizeVal);
  }
  if (playerSizeText) playerSizeText.textContent = `${playerSizeVal}%`;

  // Selects
  const styleSelect = document.getElementById("lsClockStyleSelect");
  if (styleSelect) styleSelect.value = config.ls_clock_style || "Mono";

  const posSelect = document.getElementById("lsClockPosSelect");
  if (posSelect) {
    posSelect.value = config.ls_clock_position === "custom" ? "top-center" : config.ls_clock_position || "top-center";
  }

  // Switches
  document.querySelectorAll("[data-ls-switch]").forEach((btn) => {
    const key = btn.dataset.lsSwitch;
    const isOn = Boolean(config[key]);
    btn.classList.toggle("is-on", isOn);
    btn.setAttribute("aria-checked", String(isOn));
  });

  // Segmented controls
  document.querySelectorAll("[data-ls-seg]").forEach((group) => {
    const key = group.dataset.lsSeg;
    const val = String(config[key] ?? "");
    group.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lsSegVal === val);
    });
  });

  // Shortcut pill
  const shortcutPill = document.getElementById("lsShortcutPill");
  if (shortcutPill && !recordingShortcut) {
    shortcutPill.textContent = config.ls_shortcut || "Ctrl+Alt+L";
  }

  // Update all 3 live miniature previews (Background, Clock, Player)
  renderMiniaturePreviews(config, media);
}

function renderMiniaturePreviews(config, media) {
  const bgUrl = getPreviewBackgroundUrl(config, media);
  const blurPx = ((Number(config.ls_bg_blur ?? 100) / 100) * 16).toFixed(1);
  const isLive = config.ls_bg_source === "live";
  const { time, date } = formatPreviewClock(config);
  const fontFamily = CLOCK_FONT_CSS[config.ls_clock_style] || CLOCK_FONT_CSS.Mono;

  ["lsBgMiniStage", "lsClockMiniStage", "lsPlayerMiniStage"].forEach((id) => {
    const stage = document.getElementById(id);
    if (!stage) return;
    stage.classList.toggle("is-live", isLive);
    const bgEl = stage.querySelector(".ls-mini-bg");
    if (bgEl) {
      bgEl.style.filter = `blur(${blurPx}px)`;
      if (bgUrl) {
        bgEl.style.backgroundImage = `url("${bgUrl}")`;
      } else {
        bgEl.style.backgroundImage = `radial-gradient(circle at 35% 35%, #1d4ed8 0%, #09132c 55%, #040710 100%)`;
      }
    }
  });

  // Bg & Clock mini clocks
  [
    ["lsBgMiniClock", "lsBgMiniDate", "lsBgMiniTime", true],
    ["lsClockMiniClock", "lsClockMiniDate", "lsClockMiniTime", false],
  ].forEach(([wrapId, dateId, timeId, fixedTop]) => {
    const wrap = document.getElementById(wrapId);
    const dateEl = document.getElementById(dateId);
    const timeEl = document.getElementById(timeId);
    if (wrap) {
      if (fixedTop) {
        wrap.style.left = "50%";
        wrap.style.top = "36%";
      } else if (config.ls_clock_position === "custom") {
        wrap.style.left = `${config.ls_clock_x ?? 50}%`;
        wrap.style.top = `${config.ls_clock_y ?? 24}%`;
      } else {
        applyClockPositionToMini(wrap, config.ls_clock_position);
      }
      const scale = Number(config.ls_clock_size ?? 100) / 100;
      wrap.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(2)})`;
    }
    if (dateEl) {
      dateEl.style.display = config.ls_clock_date ? "block" : "none";
      dateEl.textContent = config.ls_clock_battery ? `${date} · 86%` : date;
    }
    if (timeEl) {
      timeEl.textContent = time;
      timeEl.style.fontFamily = fontFamily;
      timeEl.classList.toggle("is-glass", Boolean(config.ls_clock_glass));
    }
  });

  // Player miniature preview
  const playerStack = document.getElementById("lsMiniPlayerStack");
  const disc = document.getElementById("lsMiniDisc");
  const card = document.getElementById("lsMiniCard");
  const miniTitle = document.getElementById("lsMiniTitle");
  const miniSub = document.getElementById("lsMiniSub");
  const miniCover = document.getElementById("lsMiniCover");

  if (playerStack) {
    const pScale = Number(config.ls_player_size ?? 100) / 100;
    playerStack.style.transform = `translate(-50%, -50%) scale(${pScale.toFixed(2)})`;
  }
  if (disc) {
    disc.style.display = config.ls_player_record ? "flex" : "none";
  }
  if (card) {
    const op = Number(config.ls_player_opacity ?? 100) / 100;
    card.className = `ls-mini-card glass-${config.ls_player_glass || "liquid"}`;
    card.style.background =
      op <= 0.02
        ? "transparent"
        : config.ls_player_glass === "dark"
        ? `rgba(10, 10, 13, ${(0.74 * op).toFixed(2)})`
        : config.ls_player_glass === "frosted"
        ? `rgba(140, 145, 160, ${(0.28 * op).toFixed(2)})`
        : `rgba(255, 255, 255, ${(0.16 * op).toFixed(2)})`;
    card.style.borderColor = op <= 0.02 ? "transparent" : "";
    card.style.backdropFilter = op <= 0.02 ? "none" : "";
  }
  if (miniTitle) miniTitle.textContent = media?.is_active ? media.title : "Midnight City";
  if (miniSub) miniSub.textContent = media?.is_active ? media.artist : "M83";
  if (miniCover) {
    if (media?.is_active && media.thumbnail_base64) {
      miniCover.style.backgroundImage = `url("${media.thumbnail_base64}")`;
      miniCover.style.backgroundSize = "cover";
    } else {
      miniCover.style.backgroundImage = "";
    }
  }
}

function buildLiveScenesGrid(patchConfig) {
  const grid = document.getElementById("lsLiveScenesGrid");
  if (!grid) return;

  grid.innerHTML = LIVE_SCENES.map(
    (s) => `
    <button class="live-scene-card" data-scene-id="${s.id}" ${
      s.tooltip ? `title="${s.tooltip}"` : ""
    } type="button">
      <div class="live-scene-thumb">
        <canvas width="180" height="112" data-scene-canvas="${s.id}"></canvas>
        <span class="live-scene-check">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
      </div>
      <span class="live-scene-name">${s.name}</span>
    </button>
  `
  ).join("");

  grid.querySelectorAll(".live-scene-card").forEach((card) => {
    card.addEventListener("click", () => {
      patchConfig({ ls_live_scene: card.dataset.sceneId });
    });
  });
}

function buildGalleryModal(patchConfig) {
  const grid = document.getElementById("lsGalleryGrid");
  const modal = document.getElementById("lsGalleryModal");
  if (!grid || !modal) return;

  grid.innerHTML = GALLERY_WALLPAPERS.map(
    (w) => `
    <button class="gallery-item" data-gal-id="${w.id}" type="button">
      <div class="gallery-thumb" style="background-image:url('${w.url}')"></div>
      <span class="gallery-name">${w.name}</span>
    </button>
  `
  ).join("");

  grid.querySelectorAll(".gallery-item").forEach((item) => {
    item.addEventListener("click", () => {
      const id = item.dataset.galId;
      modal.classList.remove("open");
      patchConfig({ ls_bg_source: "picture", ls_gallery_id: id, ls_picture_path: "", ls_picture_name: "" });
    });
  });

  document.getElementById("lsGalleryCloseBtn")?.addEventListener("click", () => {
    modal.classList.remove("open");
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.remove("open");
  });
}

export function startLockScreenPreviewLoop(state) {
  if (liveSceneThumbAnimId) return;
  let lastDraw = 0;

  const tick = (ts) => {
    liveSceneThumbAnimId = requestAnimationFrame(tick);
    const lockPage = document.getElementById("page-lock-screen");
    if (!lockPage || !lockPage.classList.contains("active")) return;
    if (ts - lastDraw < 50) return; // ~20fps lightweight thumbnails
    lastDraw = ts;

    const t = ts / 1000;
    const fft = state.fft || { bass: 0.15, mid: 0.15, high: 0.15 };

    // Miniature previews if Live is selected
    if (state.config.ls_bg_source === "live") {
      ["lsBgMiniCanvas", "lsClockMiniCanvas", "lsPlayerMiniCanvas"].forEach((id) => {
        const c = document.getElementById(id);
        if (c) {
          const ctx = c.getContext("2d");
          if (ctx) renderLiveSceneFrame(ctx, c.width, c.height, state.config.ls_live_scene, t, fft);
        }
      });

      document.querySelectorAll("[data-scene-canvas]").forEach((c) => {
        const ctx = c.getContext("2d");
        if (ctx) renderLiveSceneFrame(ctx, c.width, c.height, c.dataset.sceneCanvas, t, fft);
      });
    }
  };

  liveSceneThumbAnimId = requestAnimationFrame(tick);
}

export function setupLockScreenSettings(state, onLocalConfigUpdated) {
  const patchConfig = async (patch) => {
    Object.assign(state.config, patch);
    onLocalConfigUpdated();

    if (isTauri) {
      try {
        const updated = await invoke("save_island_settings", { patch });
        if (updated && typeof updated === "object") {
          state.config = { ...state.config, ...updated };
          onLocalConfigUpdated();
        }
      } catch (err) {
        console.error("Failed to save lock screen setting:", err);
      }
    }
  };

  buildLiveScenesGrid(patchConfig);
  buildGalleryModal(patchConfig);

  // Master toggle
  document.getElementById("lsMasterSwitch")?.addEventListener("click", () => {
    patchConfig({ lock_screen: !state.config.lock_screen });
  });

  // Preview Lock Screen button
  document.getElementById("lsPreviewBtn")?.addEventListener("click", () => {
    if (!state.config.lock_screen) return;
    if (isTauri) invoke("open_lockscreen", { mode: "normal" }).catch(console.error);
  });

  // Selectable cards (Background Source & Player Glass)
  document.querySelectorAll("[data-ls-card]").forEach((card) => {
    card.addEventListener("click", () => {
      patchConfig({ [card.dataset.lsCard]: card.dataset.lsVal });
    });
  });

  // Range sliders
  const bindSlider = (id, key, min, max, textId) => {
    const el = document.getElementById(id);
    const txt = document.getElementById(textId);
    el?.addEventListener("input", () => {
      const val = Number(el.value);
      state.config[key] = val;
      if (txt) txt.textContent = `${val}%`;
      updateBlueSliderFill(el, min, max, val);
      patchConfig({ [key]: val });
    });
  };
  bindSlider("lsBlurSlider", "ls_bg_blur", 0, 100, "lsBlurText");
  bindSlider("lsClockSizeSlider", "ls_clock_size", 50, 160, "lsClockSizeText");
  bindSlider("lsPlayerOpacitySlider", "ls_player_opacity", 0, 100, "lsPlayerOpacityText");
  bindSlider("lsPlayerSizeSlider", "ls_player_size", 60, 150, "lsPlayerSizeText");

  // Dropdowns
  document.getElementById("lsClockStyleSelect")?.addEventListener("change", (e) => {
    patchConfig({ ls_clock_style: e.target.value });
  });
  document.getElementById("lsClockPosSelect")?.addEventListener("change", (e) => {
    patchConfig({ ls_clock_position: e.target.value });
  });

  // Switches
  document.querySelectorAll("[data-ls-switch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.lsSwitch;
      patchConfig({ [key]: !state.config[key] });
    });
  });

  // Segmented controls
  document.querySelectorAll("[data-ls-seg]").forEach((group) => {
    const key = group.dataset.lsSeg;
    group.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        let val = btn.dataset.lsSegVal;
        if (key === "ls_idle_minutes") val = Number(val);
        patchConfig({ [key]: val });
      });
    });
  });

  // Sounds preview
  document.getElementById("lsPlayLockSound")?.addEventListener("click", playLockSound);
  document.getElementById("lsPlayUnlockSound")?.addEventListener("click", playUnlockSound);

  // Wallpaper file dialog & gallery modal
  document.getElementById("lsPickWallpaperBtn")?.addEventListener("click", async () => {
    if (!isTauri) return;
    try {
      const picked = await invoke("pick_wallpaper_file");
      if (picked) {
        if (picked.data_url && !picked.is_video) {
          customPictureUrl = picked.data_url;
        }
        patchConfig({
          ls_bg_source: "picture",
          ls_picture_path: picked.path,
          ls_picture_name: picked.name,
          ls_gallery_id: "",
        });
      }
    } catch (err) {
      console.error("Pick wallpaper failed:", err);
    }
  });

  document.getElementById("lsOpenGalleryBtn")?.addEventListener("click", () => {
    document.getElementById("lsGalleryModal")?.classList.add("open");
  });

  // Move... positioning buttons
  document.getElementById("lsClockMoveBtn")?.addEventListener("click", () => {
    if (isTauri) invoke("open_lockscreen", { mode: "move-clock" }).catch(console.error);
  });
  document.getElementById("lsPlayerMoveBtn")?.addEventListener("click", () => {
    if (isTauri) invoke("open_lockscreen", { mode: "move-player" }).catch(console.error);
  });

  // Shortcut Recorder Pill
  const hotkeyPill = document.getElementById("lsShortcutPill");
  hotkeyPill?.addEventListener("click", () => {
    recordingShortcut = true;
    hotkeyPill.classList.add("recording");
    hotkeyPill.textContent = "Press keys...";

    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        cleanup();
        hotkeyPill.textContent = state.config.ls_shortcut || "Ctrl+Alt+L";
        return;
      }

      if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;

      const parts = [];
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");

      let keyName = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      if (keyName === " ") keyName = "Space";
      if (parts.length === 0) return; // Require at least one modifier

      parts.push(keyName);
      const combo = parts.join("+");
      cleanup();
      hotkeyPill.textContent = combo;
      patchConfig({ ls_shortcut: combo });
    };

    const cleanup = () => {
      recordingShortcut = false;
      hotkeyPill.classList.remove("recording");
      window.removeEventListener("keydown", onKey, true);
    };

    window.addEventListener("keydown", onKey, true);
  });

  // Load initial desktop wallpaper & custom picture for miniature previews
  if (isTauri) {
    invoke("get_desktop_wallpaper")
      .then((url) => {
        if (url) {
          desktopWallpaperUrl = url;
          renderMiniaturePreviews(state.config, state.media);
        }
      })
      .catch(() => {});
  }

  startLockScreenPreviewLoop(state);
}

export async function refreshCustomPicturePreview(config) {
  if (!isTauri || !config.ls_picture_path) return;
  try {
    const url = await invoke("load_wallpaper_file", { path: config.ls_picture_path });
    if (url) customPictureUrl = url;
  } catch {
    // Ignore
  }
}
