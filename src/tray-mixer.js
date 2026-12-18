import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

let mixerState = {
  devices: [],
  master_volume: 50,
  master_muted: false,
  sessions: [],
};

let masterTimer = null;
const appTimers = new Map();

function muteIconSvg(muted) {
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

function renderTray() {
  const devSel = document.getElementById("trayDeviceSelect");
  if (devSel) {
    const devs = mixerState.devices || [];
    devSel.innerHTML = devs.length
      ? devs
          .map(
            (d) =>
              `<option value="${escapeHtml(d.id)}" ${d.is_default ? "selected" : ""}>${escapeHtml(d.name)}</option>`
          )
          .join("")
      : `<option value="">No output device</option>`;
  }

  const mSlider = document.getElementById("trayMasterSlider");
  const mPct = document.getElementById("trayMasterPct");
  if (mSlider && document.activeElement !== mSlider) {
    mSlider.value = String(mixerState.master_volume ?? 50);
  }
  if (mPct) mPct.textContent = `${mixerState.master_volume ?? 50}%`;

  const appsHost = document.getElementById("trayAppsList");
  if (!appsHost) return;
  const activeSlider = document.activeElement?.dataset?.trayAppVol;
  if (activeSlider && appsHost.querySelector(`[data-tray-app-vol="${CSS.escape(activeSlider)}"]`)) {
    return;
  }

  const sessions = mixerState.sessions || [];
  if (!sessions.length) {
    appsHost.innerHTML = `<div class="tray-empty">No apps with open sound sessions</div>`;
    return;
  }

  appsHost.innerHTML = sessions
    .map(
      (s) => `
      <div class="tray-app-item">
        <div class="tray-app-head">
          <span class="tray-row-name">${escapeHtml(s.name)}</span>
          <div class="tray-app-right">
            <span class="tray-row-pct" data-tray-pct="${escapeHtml(s.id)}">${s.volume}%</span>
            <button class="tray-mute-btn ${s.muted ? "muted" : ""}" data-tray-mute="${escapeHtml(s.id)}" type="button">
              ${muteIconSvg(s.muted)}
            </button>
          </div>
        </div>
        <input class="tray-slider" data-tray-app-vol="${escapeHtml(s.id)}" type="range" min="0" max="100" step="1" value="${s.volume}" />
        <div class="tray-peak-bar">
          <div class="tray-peak-fill" data-tray-peak="${escapeHtml(s.id)}" style="width:${Math.round((s.peak || 0) * 100)}%"></div>
        </div>
      </div>`
    )
    .join("");

  appsHost.querySelectorAll("[data-tray-app-vol]").forEach((slider) => {
    slider.addEventListener("input", () => {
      const appId = slider.dataset.trayAppVol;
      const val = Number(slider.value);
      const lbl = appsHost.querySelector(`[data-tray-pct="${CSS.escape(appId)}"]`);
      if (lbl) lbl.textContent = `${val}%`;
      const item = mixerState.sessions.find((x) => x.id === appId);
      if (item) item.volume = val;
      if (appTimers.has(appId)) clearTimeout(appTimers.get(appId));
      appTimers.set(
        appId,
        setTimeout(() => {
          invoke("set_app_session_volume", { appId, volume: val }).catch(console.error);
        }, 16)
      );
    });
  });

  appsHost.querySelectorAll("[data-tray-mute]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const appId = btn.dataset.trayMute;
      const item = mixerState.sessions.find((x) => x.id === appId);
      const next = item ? !item.muted : !btn.classList.contains("muted");
      if (item) item.muted = next;
      btn.classList.toggle("muted", next);
      btn.innerHTML = muteIconSvg(next);
      invoke("set_app_session_mute", { appId, muted: next }).catch(console.error);
    });
  });
}

async function refreshTrayState() {
  try {
    const snap = await invoke("get_audio_mixer_state");
    if (snap) {
      mixerState = snap;
      renderTray();
    }
  } catch (err) {
    console.error("Tray mixer refresh error:", err);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const win = getCurrentWindow();

  document.getElementById("trayDeviceSelect")?.addEventListener("change", (e) => {
    const deviceId = e.target.value;
    if (deviceId) {
      invoke("set_default_audio_device", { deviceId }).catch(console.error);
    }
  });

  const masterSlider = document.getElementById("trayMasterSlider");
  const masterPct = document.getElementById("trayMasterPct");
  masterSlider?.addEventListener("input", () => {
    const val = Number(masterSlider.value);
    mixerState.master_volume = val;
    if (masterPct) masterPct.textContent = `${val}%`;
    if (masterTimer) clearTimeout(masterTimer);
    masterTimer = setTimeout(() => {
      invoke("set_master_volume", { volume: val }).catch(console.error);
    }, 15);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      invoke("close_tray_mixer").catch(() => {});
    }
  });

  win.onFocusChanged(({ payload: focused }) => {
    if (!focused) {
      invoke("close_tray_mixer").catch(() => {});
    }
  });

  await listen("tray-mixer-opened", () => {
    refreshTrayState();
  });

  await listen("audio-state-changed", (event) => {
    if (event.payload) {
      mixerState = event.payload;
      renderTray();
    }
  });

  await listen("audio-peaks", (event) => {
    const peaks = event.payload?.peaks;
    if (!peaks) return;
    for (const [id, val] of Object.entries(peaks)) {
      const bar = document.querySelector(`[data-tray-peak="${CSS.escape(id)}"]`);
      if (bar) bar.style.width = `${Math.round(Math.max(0, Math.min(1, Number(val) || 0)) * 100)}%`;
    }
  });

  refreshTrayState();
});
