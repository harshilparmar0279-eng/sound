import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

let cfg = {
  sound_desktop_max_apps: 5,
  sound_desktop_style: "liquid",
  sound_desktop_tone: "dark",
  sound_desktop_accent: "#0a84ff",
  sound_desktop_opacity: 26,
  sound_desktop_corners: 22,
  sound_desktop_font: "Inter",
  sound_desktop_text_color: "auto",
  sound_desktop_size: 100,
};

let mixerState = {
  devices: [],
  master_volume: 50,
  master_muted: false,
  sessions: [],
};

let moveMode = false;
let masterTimer = null;
const appTimers = new Map();

function speakerSvg(muted) {
  if (muted) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
}

function escapeHtml(s) {
  return String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function hexToRgb(hex) {
  const clean = String(hex || "#0a84ff").replace("#", "");
  if (clean.length !== 6) return { r: 10, g: 132, b: 255 };
  return {
    r: parseInt(clean.slice(0, 2), 16) || 10,
    g: parseInt(clean.slice(2, 4), 16) || 132,
    b: parseInt(clean.slice(4, 6), 16) || 255,
  };
}

function fontFamilyFor(name) {
  switch (name) {
    case "System":
      return '"Segoe UI", system-ui, sans-serif';
    case "Mono":
      return '"JetBrains Mono", "Cascadia Mono", Consolas, monospace';
    case "Rounded":
      return '"SF Pro Rounded", "Segoe UI", ui-rounded, sans-serif';
    case "Serif":
      return 'Georgia, "Times New Roman", serif';
    default:
      return '"Inter", "Segoe UI", sans-serif';
  }
}

function applyAppearance() {
  const root = document.getElementById("swRoot");
  const card = document.getElementById("swCard");
  if (!root || !card) return;

  const style = cfg.sound_desktop_style || "liquid";
  const tone = cfg.sound_desktop_tone || "dark";
  const isLight = tone === "light";
  const opacityFrac = Math.max(0.06, Math.min(1, (cfg.sound_desktop_opacity ?? 26) / 100));
  const corners = Number(cfg.sound_desktop_corners ?? 22);
  const accent = cfg.sound_desktop_accent || "#0a84ff";
  const rgb = hexToRgb(accent);

  let bg;
  if (style === "solid") {
    bg = isLight ? `rgba(244, 244, 246, ${Math.max(0.88, opacityFrac)})` : `rgba(20, 20, 25, ${Math.max(0.9, opacityFrac)})`;
  } else if (style === "tinted") {
    bg = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(opacityFrac * 0.65).toFixed(2)})`;
  } else if (style === "clear") {
    bg = isLight ? `rgba(255, 255, 255, ${(opacityFrac * 0.35).toFixed(2)})` : `rgba(12, 12, 16, ${(opacityFrac * 0.35).toFixed(2)})`;
  } else {
    bg = isLight ? `rgba(250, 250, 252, ${opacityFrac.toFixed(2)})` : `rgba(18, 18, 24, ${Math.max(0.18, opacityFrac).toFixed(2)})`;
  }

  let textCol = isLight ? "#111115" : "#f4f4f5";
  let mutedCol = isLight ? "rgba(17, 17, 21, 0.62)" : "rgba(244, 244, 245, 0.65)";
  if (cfg.sound_desktop_text_color === "white") {
    textCol = "#ffffff";
    mutedCol = "rgba(255, 255, 255, 0.68)";
  } else if (cfg.sound_desktop_text_color === "black") {
    textCol = "#09090b";
    mutedCol = "rgba(9, 9, 11, 0.66)";
  } else if (cfg.sound_desktop_text_color === "accent") {
    textCol = accent;
    mutedCol = accent;
  }

  root.style.setProperty("--sw-accent", accent);
  root.style.setProperty("--sw-bg", bg);
  root.style.setProperty("--sw-radius", `${corners}px`);
  root.style.setProperty("--sw-text", textCol);
  root.style.setProperty("--sw-muted", mutedCol);
  root.style.setProperty(
    "--sw-border",
    style === "tinted"
      ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.48)`
      : isLight
      ? "rgba(255, 255, 255, 0.45)"
      : "rgba(255, 255, 255, 0.22)"
  );
  root.style.fontFamily = fontFamilyFor(cfg.sound_desktop_font);

  const scale = Math.max(0.7, Math.min(1.4, (cfg.sound_desktop_size ?? 100) / 100));
  document.documentElement.style.fontSize = `${Math.round(14 * scale)}px`;

  card.className = `sw-card style-${style}`;
  root.classList.toggle("move-mode", moveMode);
  document.getElementById("swMoveBar")?.classList.toggle("is-hidden", !moveMode);
}

function renderMixer() {
  const masterBtn = document.getElementById("swMasterMuteBtn");
  const masterSlider = document.getElementById("swMasterSlider");
  const masterPct = document.getElementById("swMasterPct");
  if (masterBtn) {
    masterBtn.classList.toggle("muted", Boolean(mixerState.master_muted));
    masterBtn.innerHTML = speakerSvg(mixerState.master_muted);
  }
  if (masterSlider && document.activeElement !== masterSlider) {
    masterSlider.value = String(mixerState.master_volume ?? 50);
  }
  if (masterPct) masterPct.textContent = `${mixerState.master_volume ?? 50}%`;

  const appsHost = document.getElementById("swAppsList");
  if (!appsHost) return;
  const activeId = document.activeElement?.dataset?.swAppVol;
  if (activeId && appsHost.querySelector(`[data-sw-app-vol="${CSS.escape(activeId)}"]`)) {
    return;
  }

  const maxApps = Number(cfg.sound_desktop_max_apps ?? 5);
  const sessions = (mixerState.sessions || []).slice(0, maxApps);
  if (!sessions.length) {
    appsHost.innerHTML = `<div class="sw-empty">No active app audio sessions</div>`;
    return;
  }

  appsHost.innerHTML = sessions
    .map(
      (s) => `
      <div class="sw-row" data-wheel-app="${escapeHtml(s.id)}">
        <button class="sw-spk-btn ${s.muted ? "muted" : ""}" data-sw-mute="${escapeHtml(s.id)}" title="${escapeHtml(s.name)}" type="button">
          ${speakerSvg(s.muted)}
        </button>
        <div class="sw-row-main">
          <div class="sw-row-head">
            <span class="sw-label">${escapeHtml(s.name)}</span>
            <span class="sw-val" data-sw-pct="${escapeHtml(s.id)}">${s.volume}%</span>
          </div>
          <input class="sw-slider" data-sw-app-vol="${escapeHtml(s.id)}" type="range" min="0" max="100" step="1" value="${s.volume}" />
        </div>
      </div>`
    )
    .join("");

  appsHost.querySelectorAll("[data-sw-app-vol]").forEach((slider) => {
    slider.addEventListener("input", () => {
      const appId = slider.dataset.swAppVol;
      const val = Number(slider.value);
      const item = mixerState.sessions.find((x) => x.id === appId);
      if (item) item.volume = val;
      const pctEl = appsHost.querySelector(`[data-sw-pct="${CSS.escape(appId)}"]`);
      if (pctEl) pctEl.textContent = `${val}%`;
      if (appTimers.has(appId)) clearTimeout(appTimers.get(appId));
      appTimers.set(
        appId,
        setTimeout(() => {
          invoke("set_app_session_volume", { appId, volume: val }).catch(console.error);
        }, 16)
      );
    });
  });

  appsHost.querySelectorAll("[data-sw-mute]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const appId = btn.dataset.swMute;
      const item = mixerState.sessions.find((x) => x.id === appId);
      const next = item ? !item.muted : !btn.classList.contains("muted");
      if (item) item.muted = next;
      btn.classList.toggle("muted", next);
      btn.innerHTML = speakerSvg(next);
      invoke("set_app_session_mute", { appId, muted: next }).catch(console.error);
    });
  });

  appsHost.querySelectorAll("[data-wheel-app]").forEach((row) => {
    row.addEventListener(
      "wheel",
      (e) => {
        if (moveMode) return;
        e.preventDefault();
        const appId = row.dataset.wheelApp;
        const item = mixerState.sessions.find((x) => x.id === appId);
        if (!item) return;
        const delta = e.deltaY < 0 ? 3 : -3;
        const next = Math.max(0, Math.min(100, item.volume + delta));
        item.volume = next;
        const slider = row.querySelector(`[data-sw-app-vol="${CSS.escape(appId)}"]`);
        const pctEl = row.querySelector(`[data-sw-pct="${CSS.escape(appId)}"]`);
        if (slider) slider.value = String(next);
        if (pctEl) pctEl.textContent = `${next}%`;
        invoke("set_app_session_volume", { appId, volume: next }).catch(console.error);
      },
      { passive: false }
    );
  });
}

async function refreshWidgetData() {
  try {
    const [loadedCfg, snap] = await Promise.all([
      invoke("get_config"),
      invoke("get_audio_mixer_state"),
    ]);
    if (loadedCfg) cfg = { ...cfg, ...loadedCfg };
    if (snap) mixerState = snap;
    applyAppearance();
    renderMixer();
  } catch (err) {
    console.error("Sound widget init error:", err);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const win = getCurrentWindow();

  const mSlider = document.getElementById("swMasterSlider");
  const mPct = document.getElementById("swMasterPct");
  mSlider?.addEventListener("input", () => {
    const val = Number(mSlider.value);
    mixerState.master_volume = val;
    if (mPct) mPct.textContent = `${val}%`;
    if (masterTimer) clearTimeout(masterTimer);
    masterTimer = setTimeout(() => {
      invoke("set_master_volume", { volume: val }).catch(console.error);
    }, 16);
  });

  document.getElementById("swMasterRow")?.addEventListener(
    "wheel",
    (e) => {
      if (moveMode) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 3 : -3;
      const next = Math.max(0, Math.min(100, (mixerState.master_volume ?? 50) + delta));
      mixerState.master_volume = next;
      if (mSlider) mSlider.value = String(next);
      if (mPct) mPct.textContent = `${next}%`;
      invoke("set_master_volume", { volume: next }).catch(console.error);
    },
    { passive: false }
  );

  document.getElementById("swMasterMuteBtn")?.addEventListener("click", () => {
    const nextMuted = !mixerState.master_muted;
    mixerState.master_muted = nextMuted;
    const nextVol = nextMuted ? 0 : Math.max(15, mixerState.master_volume || 50);
    mixerState.master_volume = nextVol;
    if (mSlider) mSlider.value = String(nextVol);
    if (mPct) mPct.textContent = `${nextVol}%`;
    document.getElementById("swMasterMuteBtn").classList.toggle("muted", nextMuted);
    document.getElementById("swMasterMuteBtn").innerHTML = speakerSvg(nextMuted);
    invoke("set_master_volume", { volume: nextVol }).catch(console.error);
  });

  // Interactive Move mode dragging
  document.getElementById("swCard")?.addEventListener("mousedown", (e) => {
    if (!moveMode) return;
    if (e.target.closest("input, button")) return;
    win.startDragging().catch(() => {});
  });

  document.getElementById("swDoneBtn")?.addEventListener("click", async () => {
    try {
      const pos = await win.outerPosition();
      const scrW = (window.screen.width || 1920) * (window.devicePixelRatio || 1);
      const scrH = (window.screen.height || 1080) * (window.devicePixelRatio || 1);
      const xPct = Math.max(0, Math.min(96, (pos.x / scrW) * 100));
      const yPct = Math.max(0, Math.min(92, (pos.y / scrH) * 100));
      await invoke("update_sound_widget_position", { xPct, yPct });
    } catch (err) {
      console.error("Failed saving widget position:", err);
    }
    await invoke("close_sound_widget_move").catch(console.error);
  });

  await listen("config-changed", (event) => {
    if (event.payload) {
      cfg = { ...cfg, ...event.payload };
      applyAppearance();
      renderMixer();
    }
  });

  await listen("audio-state-changed", (event) => {
    if (event.payload) {
      mixerState = event.payload;
      renderMixer();
    }
  });

  await listen("sound-widget-mode", (event) => {
    if (event.payload) {
      moveMode = Boolean(event.payload.move_mode);
      applyAppearance();
    }
  });

  refreshWidgetData();
});
