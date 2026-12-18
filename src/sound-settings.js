import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

export const SOUND_ACCENT_SWATCHES = [
  { color: "#ffffff", label: "White" },
  { color: "#0a84ff", label: "Blue" },
  { color: "#38bdf8", label: "Sky Blue" },
  { color: "#a78bfa", label: "Lavender" },
  { color: "#f472b6", label: "Pink" },
  { color: "#f87171", label: "Red" },
  { color: "#fb923c", label: "Orange" },
  { color: "#facc15", label: "Yellow" },
  { color: "#4ade80", label: "Green" },
  { color: "#2dd4bf", label: "Teal" },
];

let appStateRef = null;
let renderCallbackRef = null;

let mixerState = {
  devices: [],
  master_volume: 50,
  master_muted: false,
  sessions: [],
};

let brightnessState = {
  brightness: 100,
  supported: true,
};

let brightnessTimer = null;
let masterVolTimer = null;
let appVolTimers = new Map();

function saveSoundPatch(patch) {
  if (!appStateRef) return;
  appStateRef.config = { ...appStateRef.config, ...patch };
  if (renderCallbackRef) renderCallbackRef();

  if (isTauri) {
    invoke("save_island_settings", { patch }).catch((err) => {
      console.error("Failed to save sound settings:", err);
    });
  }
}

function getDeviceIconSvg(kind) {
  if (kind === "bluetooth") {
    return `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="6.5 6.5 17.5 17.5 12 22 12 2 17.5 6.5 6.5 17.5" />
      </svg>`;
  }
  if (kind === "headphones") {
    return `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
        <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z" />
        <path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3Z" />
      </svg>`;
  }
  return `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>`;
}

function getAppBadgeMeta(sess) {
  if (sess.is_system) {
    return {
      cls: "",
      svg: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>`,
    };
  }
  const lower = (sess.exe_name || sess.name || "").toLowerCase();
  if (lower.includes("spotify")) {
    return {
      cls: "spotify",
      svg: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M8 10c2.7-.8 5.8-.6 8.2.7" />
          <path d="M8.8 13c2.1-.6 4.6-.4 6.5.6" />
          <path d="M9.6 15.8c1.5-.4 3.3-.2 4.7.5" />
        </svg>`,
    };
  }
  if (lower.includes("chrome")) {
    return {
      cls: "chrome",
      svg: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 8.5h8.2M8.9 13.7 4.8 6.8M15 13.8l-4 7" />
        </svg>`,
    };
  }
  if (lower.includes("msedge") || lower.includes("edge")) {
    return {
      cls: "edge",
      svg: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
          <circle cx="12" cy="12" r="9" />
          <path d="M7 14c1.5-4 8-5 11-1.5" />
          <path d="M7 14c1 3 5.5 4.5 9 3" />
        </svg>`,
    };
  }
  if (lower.includes("firefox")) {
    return {
      cls: "firefox",
      svg: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
          <circle cx="12" cy="12" r="9" />
          <path d="M15 7c-3 0-5 2.5-5 5.5a3.5 3.5 0 0 0 7 0" />
        </svg>`,
    };
  }
  if (lower.includes("discord")) {
    return {
      cls: "discord",
      svg: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">
          <path d="M7 17c3 1.5 7 1.5 10 0l1.5-8.5c-1.8-1-3.6-1.3-5-.5h-3c-1.4-.8-3.2-.5-5 .5L7 17Z" />
          <circle cx="9.8" cy="12.2" r="1" fill="currentColor" />
          <circle cx="14.2" cy="12.2" r="1" fill="currentColor" />
        </svg>`,
    };
  }
  return {
    cls: "",
    svg: `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>`,
  };
}

function getMuteSvg(muted) {
  if (muted) {
    return `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <line x1="22" y1="9" x2="16" y2="15" />
        <line x1="16" y1="9" x2="22" y2="15" />
      </svg>`;
  }
  return `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>`;
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderDevicesList() {
  const host = document.getElementById("soundDevicesList");
  if (!host) return;
  const devices = mixerState.devices || [];
  if (devices.length === 0) {
    host.innerHTML = `<div class="sound-empty-apps">No audio output devices found</div>`;
    return;
  }

  host.innerHTML = devices
    .map(
      (dev) => `
      <button class="sound-device-row ${dev.is_default ? "active" : ""}" data-device-id="${escapeHtml(dev.id)}" type="button">
        <span class="sound-device-left">
          <span class="sound-device-badge ${dev.is_default ? "active" : ""}">
            ${getDeviceIconSvg(dev.kind)}
          </span>
          <span class="sound-device-name">${escapeHtml(dev.name)}</span>
        </span>
        <span class="sound-device-check">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
      </button>
    `
    )
    .join("");

  host.querySelectorAll(".sound-device-row").forEach((btn) => {
    btn.addEventListener("click", () => {
      const deviceId = btn.dataset.deviceId;
      if (!deviceId) return;
      mixerState.devices = mixerState.devices.map((d) => ({
        ...d,
        is_default: d.id === deviceId,
      }));
      renderDevicesList();
      if (isTauri) {
        invoke("set_default_audio_device", { deviceId }).catch((err) => {
          console.error("Failed to switch default audio device:", err);
        });
      }
    });
  });
}

function renderMasterAndBrightness() {
  const volSlider = document.getElementById("soundMasterVolSlider");
  const volVal = document.getElementById("soundMasterVolValue");
  if (volSlider && document.activeElement !== volSlider) {
    const mv = mixerState.master_volume ?? 50;
    volSlider.value = String(mv);
    volSlider.style.setProperty("--range-pct", `${mv}%`);
  }
  if (volVal) {
    volVal.textContent = `${mixerState.master_volume ?? 50}%`;
  }

  const bSlider = document.getElementById("soundBrightnessSlider");
  const bVal = document.getElementById("soundBrightnessValue");
  const bNote = document.getElementById("soundBrightnessNote");
  if (bSlider) {
    if (document.activeElement !== bSlider) {
      const bv = brightnessState.brightness ?? 100;
      bSlider.value = String(bv);
      bSlider.style.setProperty("--range-pct", `${bv}%`);
    }
    bSlider.disabled = !brightnessState.supported;
  }
  if (bVal) {
    bVal.textContent = brightnessState.supported ? `${brightnessState.brightness ?? 100}%` : "N/A";
  }
  if (bNote) {
    bNote.classList.toggle("is-hidden", Boolean(brightnessState.supported));
  }
}

function renderAppsList() {
  const host = document.getElementById("soundAppsList");
  if (!host || !appStateRef) return;

  const sessions = mixerState.sessions || [];
  if (sessions.length === 0) {
    host.innerHTML = `<div class="sound-empty-apps">No active app audio sessions right now</div>`;
    return;
  }

  const activeSlider = document.activeElement?.dataset?.appVol;
  if (activeSlider && host.querySelector(`[data-app-id="${CSS.escape(activeSlider)}"]`)) {
    // Avoid rebuilding DOM mid-drag so slider interaction stays silky smooth
    return;
  }

  const routes = appStateRef.config.app_output_routes || {};
  const devices = mixerState.devices || [];

  host.innerHTML = sessions
    .map((sess) => {
      const iconMeta = getAppBadgeMeta(sess);
      const selectedRoute = routes[sess.id] || "default";
      const opts = [
        `<option value="default" ${selectedRoute === "default" ? "selected" : ""}>Default</option>`,
        ...devices.map(
          (d) =>
            `<option value="${escapeHtml(d.id)}" ${selectedRoute === d.id ? "selected" : ""}>${escapeHtml(d.name)}</option>`
        ),
      ].join("");
      const peakPct = Math.round((sess.peak || 0) * 100);
      return `
        <div class="sound-app-row" data-app-id="${escapeHtml(sess.id)}">
          <span class="sound-app-icon ${iconMeta.cls}">${iconMeta.svg}</span>
          <div class="sound-app-body">
            <div class="sound-app-top">
              <span class="sound-app-name">${escapeHtml(sess.name)}</span>
              <div class="sound-app-actions">
                <select class="sound-route-select" data-app-route="${escapeHtml(sess.id)}" aria-label="${escapeHtml(sess.name)} Output Device">
                  ${opts}
                </select>
                <button class="sound-mute-btn ${sess.muted ? "muted" : ""}" data-app-mute="${escapeHtml(sess.id)}" title="${sess.muted ? "Unmute" : "Mute"}" type="button">
                  ${getMuteSvg(sess.muted)}
                </button>
              </div>
            </div>
            <div class="sound-slider-inline">
              <div class="slider-wrap">
                <input class="blue-range" data-app-vol="${escapeHtml(sess.id)}" type="range" min="0" max="100" step="1" value="${sess.volume}" style="--range-pct:${sess.volume}%" aria-label="${escapeHtml(sess.name)} Volume" />
              </div>
              <span class="settings-value-badge" data-app-vol-label="${escapeHtml(sess.id)}">${sess.volume}%</span>
            </div>
            <div class="sound-peak-track">
              <div class="sound-peak-fill" data-app-peak="${escapeHtml(sess.id)}" style="width: ${peakPct}%"></div>
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  host.querySelectorAll("[data-app-vol]").forEach((slider) => {
    slider.addEventListener("input", () => {
      const appId = slider.dataset.appVol;
      const val = Number(slider.value);
      const label = host.querySelector(`[data-app-vol-label="${CSS.escape(appId)}"]`);
      if (label) label.textContent = `${val}%`;
      const target = mixerState.sessions.find((s) => s.id === appId);
      if (target) {
        target.volume = val;
        if (val > 0) target.muted = false;
      }
      if (appVolTimers.has(appId)) clearTimeout(appVolTimers.get(appId));
      appVolTimers.set(
        appId,
        setTimeout(() => {
          if (isTauri) {
            invoke("set_app_session_volume", { appId, volume: val }).catch(console.error);
          }
        }, 16)
      );
    });
  });

  host.querySelectorAll("[data-app-mute]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const appId = btn.dataset.appMute;
      const target = mixerState.sessions.find((s) => s.id === appId);
      const nextMuted = target ? !target.muted : !btn.classList.contains("muted");
      if (target) target.muted = nextMuted;
      btn.classList.toggle("muted", nextMuted);
      btn.innerHTML = getMuteSvg(nextMuted);
      if (isTauri) {
        invoke("set_app_session_mute", { appId, muted: nextMuted }).catch(console.error);
      }
    });
  });

  host.querySelectorAll("[data-app-route]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const appId = sel.dataset.appRoute;
      const deviceId = sel.value;
      const nextRoutes = { ...(appStateRef.config.app_output_routes || {}), [appId]: deviceId };
      if (deviceId === "default") delete nextRoutes[appId];
      saveSoundPatch({ app_output_routes: nextRoutes });
      if (isTauri && deviceId !== "default") {
        invoke("set_default_audio_device", { deviceId }).catch(console.error);
      }
    });
  });
}

function updateAppPeaks(peaksMap) {
  if (!peaksMap) return;
  const host = document.getElementById("soundAppsList");
  if (!host) return;
  for (const [appId, val] of Object.entries(peaksMap)) {
    const bar = host.querySelector(`[data-app-peak="${CSS.escape(appId)}"]`);
    if (bar) {
      bar.style.width = `${Math.round(Math.max(0, Math.min(1, Number(val) || 0)) * 100)}%`;
    }
  }
}

export async function refreshSoundHardware() {
  if (!isTauri) return;
  try {
    const [mix, bright] = await Promise.all([
      invoke("get_audio_mixer_state"),
      invoke("get_display_brightness"),
    ]);
    if (mix && typeof mix === "object") {
      mixerState = mix;
      renderDevicesList();
      renderMasterAndBrightness();
      renderAppsList();
    }
    if (bright && typeof bright === "object") {
      brightnessState = bright;
      renderMasterAndBrightness();
    }
  } catch (err) {
    console.error("Failed to refresh sound hardware:", err);
  }
}

export function setSoundPageActiveDemand(active) {
  if (!isTauri) return;
  invoke("set_audio_mixer_demand", { source: "main_sound", active }).catch(() => {});
  if (active) {
    refreshSoundHardware();
  }
}

export function renderSoundSettings(cfg) {
  if (!cfg) return;

  document.querySelectorAll("[data-sound-switch]").forEach((btn) => {
    const key = btn.dataset.soundSwitch;
    const on = Boolean(cfg[key]);
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-checked", on ? "true" : "false");
  });

  const desktopOpts = document.getElementById("soundDesktopOptions");
  if (desktopOpts) {
    desktopOpts.classList.toggle("is-hidden", !cfg.sound_desktop_show);
  }

  document.querySelectorAll("[data-sound-seg]").forEach((seg) => {
    const key = seg.dataset.soundSeg;
    const val = String(cfg[key]);
    seg.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.segVal === val);
    });
  });

  const styleSel = document.getElementById("soundDesktopStyleSelect");
  if (styleSel) styleSel.value = cfg.sound_desktop_style || "liquid";

  const fontSel = document.getElementById("soundDesktopFontSelect");
  if (fontSel) fontSel.value = cfg.sound_desktop_font || "Inter";

  document.querySelectorAll("#soundAccentSwatches .color-swatch").forEach((sw) => {
    sw.classList.toggle(
      "selected-blue",
      sw.dataset.color?.toLowerCase() === (cfg.sound_desktop_accent || "#0a84ff").toLowerCase()
    );
  });

  const opSlider = document.getElementById("soundOpacitySlider");
  const opVal = document.getElementById("soundOpacityValue");
  if (opSlider && document.activeElement !== opSlider) {
    opSlider.value = String(cfg.sound_desktop_opacity ?? 26);
  }
  if (opVal) opVal.textContent = `${cfg.sound_desktop_opacity ?? 26}%`;

  const crSlider = document.getElementById("soundCornersSlider");
  const crVal = document.getElementById("soundCornersValue");
  if (crSlider && document.activeElement !== crSlider) {
    crSlider.value = String(cfg.sound_desktop_corners ?? 22);
  }
  if (crVal) crVal.textContent = String(cfg.sound_desktop_corners ?? 22);

  const szSlider = document.getElementById("soundSizeSlider");
  const szVal = document.getElementById("soundSizeValue");
  if (szSlider && document.activeElement !== szSlider) {
    szSlider.value = String(cfg.sound_desktop_size ?? 100);
  }
  if (szVal) szVal.textContent = `${cfg.sound_desktop_size ?? 100}%`;

  renderDevicesList();
  renderMasterAndBrightness();
  renderAppsList();
}

export function setupSoundSettings(appState, renderAllConfigUI) {
  appStateRef = appState;
  renderCallbackRef = renderAllConfigUI;

  // Render Accent color swatches
  const accentHost = document.getElementById("soundAccentSwatches");
  if (accentHost) {
    accentHost.innerHTML = SOUND_ACCENT_SWATCHES.map(
      (s) => `
      <div class="color-swatch-item">
        <button class="color-swatch" data-color="${s.color}" title="${s.label}" style="background:${s.color}" type="button"></button>
      </div>`
    ).join("");

    accentHost.querySelectorAll(".color-swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        saveSoundPatch({ sound_desktop_accent: sw.dataset.color });
      });
    });
  }

  // Master Volume slider
  const masterVolSlider = document.getElementById("soundMasterVolSlider");
  const masterVolValue = document.getElementById("soundMasterVolValue");
  if (masterVolSlider) {
    masterVolSlider.addEventListener("input", () => {
      const val = Number(masterVolSlider.value);
      mixerState.master_volume = val;
      if (masterVolValue) masterVolValue.textContent = `${val}%`;
      if (masterVolTimer) clearTimeout(masterVolTimer);
      masterVolTimer = setTimeout(() => {
        if (isTauri) {
          invoke("set_master_volume", { volume: val }).catch(console.error);
        }
      }, 15);
    });
  }

  // Display Brightness slider
  const brightnessSlider = document.getElementById("soundBrightnessSlider");
  const brightnessValue = document.getElementById("soundBrightnessValue");
  if (brightnessSlider) {
    brightnessSlider.addEventListener("input", () => {
      const val = Number(brightnessSlider.value);
      brightnessState.brightness = val;
      if (brightnessValue) brightnessValue.textContent = `${val}%`;
      if (brightnessTimer) clearTimeout(brightnessTimer);
      brightnessTimer = setTimeout(() => {
        if (isTauri) {
          invoke("set_display_brightness", { level: val }).catch(console.error);
        }
      }, 28);
    });
  }

  // Switches
  document.querySelectorAll("[data-sound-switch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.soundSwitch;
      saveSoundPatch({ [key]: !appState.config[key] });
    });
  });

  // Segmented controls
  document.querySelectorAll("[data-sound-seg]").forEach((seg) => {
    const key = seg.dataset.soundSeg;
    const isNum = seg.dataset.segType === "number";
    seg.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = isNum ? Number(btn.dataset.segVal) : btn.dataset.segVal;
        saveSoundPatch({ [key]: val });
      });
    });
  });

  // Style & Font dropdowns
  document.getElementById("soundDesktopStyleSelect")?.addEventListener("change", (e) => {
    saveSoundPatch({ sound_desktop_style: e.target.value });
  });
  document.getElementById("soundDesktopFontSelect")?.addEventListener("change", (e) => {
    saveSoundPatch({ sound_desktop_font: e.target.value });
  });

  // Sliders (Opacity, Corners, Size)
  const bindSlider = (id, labelId, key, suffix) => {
    const el = document.getElementById(id);
    const lbl = document.getElementById(labelId);
    if (!el) return;
    el.addEventListener("input", () => {
      const v = Number(el.value);
      if (lbl) lbl.textContent = `${v}${suffix}`;
      saveSoundPatch({ [key]: v });
    });
  };
  bindSlider("soundOpacitySlider", "soundOpacityValue", "sound_desktop_opacity", "%");
  bindSlider("soundCornersSlider", "soundCornersValue", "sound_desktop_corners", "");
  bindSlider("soundSizeSlider", "soundSizeValue", "sound_desktop_size", "%");

  // Move... button for Sound Card position
  document.getElementById("soundDesktopMoveBtn")?.addEventListener("click", () => {
    if (isTauri) {
      invoke("open_sound_widget_move").catch(console.error);
    }
  });

  if (isTauri) {
    listen("audio-state-changed", (event) => {
      if (event.payload && typeof event.payload === "object") {
        mixerState = event.payload;
        renderDevicesList();
        renderMasterAndBrightness();
        renderAppsList();
      }
    });

    listen("audio-peaks", (event) => {
      if (appStateRef?.activeTab === "sound" && event.payload?.peaks) {
        updateAppPeaks(event.payload.peaks);
      }
    });

    refreshSoundHardware();
  }
}
