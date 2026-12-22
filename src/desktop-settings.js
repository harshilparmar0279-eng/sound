import { invoke } from "@tauri-apps/api/core";
import { LIVE_SCENES, renderLiveSceneFrame } from "./live-scenes.js";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

export const DESKTOP_STYLE_LABELS = {
  turntable: "Turntable",
  sleeve: "Sleeve",
  aura: "Aura",
  lyrics: "Lyrics",
  live: "Live",
};

let desktopLiveAnimId = null;

export function renderDesktopSettings(config) {
  const isOn = Boolean(config.desktop || config.desktop_enabled);
  const style = config.desktop_style || "turntable";

  // Top master toggle card
  const masterSwitch = document.getElementById("desktopMasterSwitch");
  const masterIcon = document.getElementById("desktopMasterIcon");
  if (masterSwitch) {
    masterSwitch.classList.toggle("is-on", isOn);
    masterSwitch.setAttribute("aria-checked", String(isOn));
  }
  if (masterIcon) {
    masterIcon.classList.toggle("is-on", isOn);
  }

  // Sync Now Playing "Desktop" card subtitle dynamically
  const npSubtitle = document.getElementById("npDesktopSubtitle");
  if (npSubtitle) {
    npSubtitle.textContent = DESKTOP_STYLE_LABELS[style] || "Turntable";
  }

  // 5 Style buttons
  document.querySelectorAll("[data-desktop-style]").forEach((btn) => {
    btn.classList.toggle("selected", btn.dataset.desktopStyle === style);
  });

  // Conditional groups
  const isLive = style === "live";
  document.getElementById("desktopMoreGroup")?.classList.toggle("is-hidden", isLive);
  document.getElementById("desktopLiveGroup")?.classList.toggle("is-hidden", !isLive);

  // Use as Wallpaper switch
  const keepIdleSwitch = document.getElementById("desktopKeepIdleSwitch");
  if (keepIdleSwitch) {
    const keep = Boolean(config.desktop_live_keep_when_idle);
    keepIdleSwitch.classList.toggle("is-on", keep);
    keepIdleSwitch.setAttribute("aria-checked", String(keep));
  }

  // Show on All Displays switch
  const mirrorSwitch = document.getElementById("desktopMirrorDisplaysSwitch");
  if (mirrorSwitch) {
    const mirror = config.mirror_all_displays !== false;
    mirrorSwitch.classList.toggle("is-on", mirror);
    mirrorSwitch.setAttribute("aria-checked", String(mirror));
  }

  // Live scenes selection
  document.querySelectorAll("[data-desktop-scene-id]").forEach((card) => {
    card.classList.toggle("selected", card.dataset.desktopSceneId === config.desktop_live_scene);
  });
}

function buildDesktopLiveScenesGrid(patchConfig) {
  const grid = document.getElementById("desktopLiveScenesGrid");
  if (!grid) return;

  grid.innerHTML = LIVE_SCENES.map(
    (s) => `
    <button class="live-scene-card" data-desktop-scene-id="${s.id}" ${
      s.tooltip ? `title="${s.tooltip}"` : ""
    } type="button">
      <div class="live-scene-thumb">
        <canvas width="180" height="112" data-desktop-scene-canvas="${s.id}"></canvas>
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

  grid.querySelectorAll("[data-desktop-scene-id]").forEach((card) => {
    card.addEventListener("click", () => {
      patchConfig({ desktop_live_scene: card.dataset.desktopSceneId });
    });
  });
}

function startDesktopLivePreviewLoop(state) {
  if (desktopLiveAnimId) return;
  let lastDraw = 0;

  const tick = (ts) => {
    desktopLiveAnimId = requestAnimationFrame(tick);
    const desktopPage = document.getElementById("page-desktop");
    if (!desktopPage || !desktopPage.classList.contains("active")) return;
    if (state.config.desktop_style !== "live") return;
    if (ts - lastDraw < 50) return;
    lastDraw = ts;

    const t = ts / 1000;
    const fft = state.fft || { bass: 0.15, mid: 0.15, high: 0.15 };

    document.querySelectorAll("[data-desktop-scene-canvas]").forEach((c) => {
      const ctx = c.getContext("2d");
      if (ctx) {
        renderLiveSceneFrame(ctx, c.width, c.height, c.dataset.desktopSceneCanvas, t, fft);
      }
    });
  };

  desktopLiveAnimId = requestAnimationFrame(tick);
}

export function setupDesktopSettings(state, onLocalConfigUpdated, navigateToTab) {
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
        console.error("Failed to save desktop setting:", err);
      }
    }
  };

  buildDesktopLiveScenesGrid(patchConfig);

  // Master toggle
  document.getElementById("desktopMasterSwitch")?.addEventListener("click", () => {
    const next = !(state.config.desktop || state.config.desktop_enabled);
    patchConfig({ desktop: next, desktop_enabled: next });
  });

  // 5 Style buttons
  document.querySelectorAll("[data-desktop-style]").forEach((btn) => {
    btn.addEventListener("click", () => {
      patchConfig({ desktop_style: btn.dataset.desktopStyle });
    });
  });

  // Use as Wallpaper toggle
  document.getElementById("desktopKeepIdleSwitch")?.addEventListener("click", () => {
    patchConfig({
      desktop_live_keep_when_idle: !state.config.desktop_live_keep_when_idle,
    });
  });

  // Show on All Displays toggle
  document.getElementById("desktopMirrorDisplaysSwitch")?.addEventListener("click", () => {
    const cur = state.config.mirror_all_displays !== false;
    patchConfig({ mirror_all_displays: !cur });
  });

  // Navigation rows under MORE ON THE DESKTOP
  document.getElementById("desktopNavWidgets")?.addEventListener("click", () => {
    navigateToTab("widgets");
  });
  document.getElementById("desktopNavWinCustom")?.addEventListener("click", () => {
    navigateToTab("windows-customization");
  });

  startDesktopLivePreviewLoop(state);
}
