import { invoke } from "@tauri-apps/api/core";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

export const BEAT_GLOW_SWATCHES = [
  { color: "#ffffff", label: "White" },
  { color: "#000000", label: "Black" },
  { color: "#facc15", label: "Yellow" },
  { color: "#fb923c", label: "Orange" },
  { color: "#f87171", label: "Red" },
  { color: "#f472b6", label: "Pink" },
  { color: "#a855f7", label: "Purple" },
  { color: "#3b82f6", label: "Blue" },
  { color: "#2dd4bf", label: "Teal" },
  { color: "#4ade80", label: "Green" },
];

let appStateRef = null;
let renderCallbackRef = null;

function saveBeatGlowPatch(patch) {
  if (!appStateRef) return;
  appStateRef.config = { ...appStateRef.config, ...patch };
  if (renderCallbackRef) renderCallbackRef();

  if (isTauri) {
    invoke("save_island_settings", { patch }).catch((err) => {
      console.error("Failed to save Beat Glow settings:", err);
    });
  }
}

export function renderBeatGlowSettings(cfg) {
  if (!cfg) return;

  const masterOn = Boolean(cfg.beat_glow);
  const masterIcon = document.getElementById("beatGlowMasterIcon");
  const masterSwitch = document.getElementById("beatGlowMasterSwitch");
  if (masterIcon) masterIcon.classList.toggle("on", masterOn);
  if (masterSwitch) {
    masterSwitch.classList.toggle("on", masterOn);
    masterSwitch.setAttribute("aria-checked", masterOn ? "true" : "false");
  }

  document.querySelectorAll("[data-bg-style]").forEach((card) => {
    card.classList.toggle("selected", card.dataset.bgStyle === (cfg.beat_glow_style || "rim"));
  });

  const thickEl = document.getElementById("bgThicknessSlider");
  const thickVal = document.getElementById("bgThicknessValue");
  if (thickEl && document.activeElement !== thickEl) {
    thickEl.value = String(cfg.beat_glow_thickness ?? 50);
  }
  if (thickVal) thickVal.textContent = `${cfg.beat_glow_thickness ?? 50}%`;

  const brightEl = document.getElementById("bgBrightnessSlider");
  const brightVal = document.getElementById("bgBrightnessValue");
  if (brightEl && document.activeElement !== brightEl) {
    brightEl.value = String(cfg.beat_glow_brightness ?? 75);
  }
  if (brightVal) brightVal.textContent = `${cfg.beat_glow_brightness ?? 75}%`;

  document.querySelectorAll("[data-bg-seg]").forEach((seg) => {
    const key = seg.dataset.bgSeg;
    const val = String(cfg[key]);
    seg.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.segVal === val);
    });
  });

  const isCustom = cfg.beat_glow_color_mode === "custom";
  document.getElementById("bgCustomColor1Row")?.classList.toggle("is-hidden", !isCustom);
  document.getElementById("bgCustomColor2Row")?.classList.toggle("is-hidden", !isCustom);

  document.querySelectorAll("#bgColor1Swatches .color-swatch").forEach((sw) => {
    sw.classList.toggle(
      "selected",
      sw.dataset.color?.toLowerCase() === (cfg.beat_glow_color1 || "#f472b6").toLowerCase()
    );
  });
  document.querySelectorAll("#bgColor2Swatches .color-swatch").forEach((sw) => {
    sw.classList.toggle(
      "selected",
      sw.dataset.color?.toLowerCase() === (cfg.beat_glow_color2 || "#60a5fa").toLowerCase()
    );
  });

  const lsSwitch = document.getElementById("bgLockScreenSwitch");
  if (lsSwitch) {
    const on = Boolean(cfg.beat_glow_on_lockscreen);
    lsSwitch.classList.toggle("on", on);
    lsSwitch.setAttribute("aria-checked", on ? "true" : "false");
  }

  const caption = document.getElementById("bgMotionCaption");
  if (caption) {
    caption.textContent =
      cfg.beat_glow_motion === "steady" ? "The light stays steady" : "The light reacts to every beat";
  }
}

export function setupBeatGlowSettings(appState, renderAllConfigUI) {
  appStateRef = appState;
  renderCallbackRef = renderAllConfigUI;

  document.getElementById("beatGlowMasterSwitch")?.addEventListener("click", () => {
    saveBeatGlowPatch({ beat_glow: !appState.config.beat_glow });
  });

  document.querySelectorAll("[data-bg-style]").forEach((card) => {
    card.addEventListener("click", () => {
      saveBeatGlowPatch({ beat_glow_style: card.dataset.bgStyle });
      if (isTauri) {
        invoke("flash_beat_glow").catch(console.error);
      }
    });
  });

  const bindSlider = (id, labelId, key) => {
    const el = document.getElementById(id);
    const lbl = document.getElementById(labelId);
    if (!el) return;
    el.addEventListener("input", () => {
      const val = Number(el.value);
      if (lbl) lbl.textContent = `${val}%`;
      saveBeatGlowPatch({ [key]: val });
    });
  };
  bindSlider("bgThicknessSlider", "bgThicknessValue", "beat_glow_thickness");
  bindSlider("bgBrightnessSlider", "bgBrightnessValue", "beat_glow_brightness");

  document.querySelectorAll("[data-bg-seg]").forEach((seg) => {
    const key = seg.dataset.bgSeg;
    seg.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        saveBeatGlowPatch({ [key]: btn.dataset.segVal });
      });
    });
  });

  const buildSwatches = (hostId, key) => {
    const host = document.getElementById(hostId);
    if (!host) return;
    host.innerHTML = BEAT_GLOW_SWATCHES.map(
      (s) => `
      <div class="color-swatch-item">
        <button class="color-swatch" data-color="${s.color}" title="${s.label}" style="background:${s.color}" type="button"></button>
      </div>`
    ).join("");
    host.querySelectorAll(".color-swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        saveBeatGlowPatch({ [key]: sw.dataset.color });
      });
    });
  };
  buildSwatches("bgColor1Swatches", "beat_glow_color1");
  buildSwatches("bgColor2Swatches", "beat_glow_color2");

  document.getElementById("bgLockScreenSwitch")?.addEventListener("click", () => {
    saveBeatGlowPatch({ beat_glow_on_lockscreen: !appState.config.beat_glow_on_lockscreen });
  });
}
