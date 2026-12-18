import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

const state = {
  config: {
    island: false,
    island_style: "macos",
    island_size: "compact",
    island_scale: 100,
    island_open_mode: "click",
    island_hover_instant: true,
    island_look: "black",
    island_glass_opacity: 35,
    island_shape: "classic",
    page_weather: true,
    weather_place: "Current Location",
    when_nothing_plays: true,
    page_timer: true,
    page_notes: true,
    notes_text: "",
    checklist_items: [],
    videos_in_browser: true,
    moment_volume_brightness: true,
    moment_charging: true,
    notifications_enabled: false,
  },
  media: {
    is_active: false,
    is_playing: false,
    title: "",
    artist: "",
    thumbnail_base64: null,
    position_ms: 0,
    duration_ms: 0,
    is_browser_video: false,
    browser_name: null,
    site_name: null,
  },
  weather: null,
  stats: {
    cpu_percent: 0,
    ram_percent: 0,
    battery_percent: 100,
    has_battery: true,
    is_charging: false,
  },
  timer: {
    hours: 0,
    minutes: 5,
    seconds: 0,
    remainingSec: 300,
    running: false,
  },
  lastSync: Date.now(),
  expanded: false,
  compactPageIndex: 0,
  bigTab: "player", // "player" | "tray"
  bigRail: "calendar", // "calendar" | "weather" | "notes" | "timer" | "checklist"
  moment: null,
  isSeeking: false,
};

let progressTimer = null;
let countdownTimer = null;
let hoverExpandTimer = null;
let hoverLeaveTimer = null;
let shrinkWindowTimer = null;
let momentHideTimer = null;
let wheelCooldown = 0;
let notesSaveTimer = null;

function formatTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function pad2(n) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function weatherSvg(icon) {
  switch (icon) {
    case "sun":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
    case "moon":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
    case "rain":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 13v2M12 15v2M8 13v2M17.5 18H7a4 4 0 0 1-.5-7.97 5.5 5.5 0 0 1 10.68 1.47A3.25 3.25 0 0 1 17.5 18Z"/></svg>`;
    case "snow":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.5 17H7a4 4 0 0 1-.5-7.97 5.5 5.5 0 0 1 10.68 1.47A3.25 3.25 0 0 1 17.5 17Z"/><path d="M8 20h.01M12 20h.01M16 20h.01"/></svg>`;
    case "thunder":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.5 16H7a4 4 0 0 1-.5-7.97 5.5 5.5 0 0 1 10.68 1.47A3.25 3.25 0 0 1 17.5 16Z"/><polyline points="13 13 10 18 14 18 11 22"/></svg>`;
    case "cloud":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.5 19H7a4 4 0 0 1-.5-7.97 5.5 5.5 0 0 1 10.68 1.47A3.25 3.25 0 0 1 17.5 19Z"/></svg>`;
    default:
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="10" r="3.5"/><path d="M17.5 20H7a4 4 0 0 1-.5-7.97 5.5 5.5 0 0 1 10.68 1.47A3.25 3.25 0 0 1 17.5 20Z"/></svg>`;
  }
}

function patchSettings(patch) {
  Object.assign(state.config, patch);
  if (isTauri) {
    invoke("save_island_settings", { patch }).catch(console.error);
  }
}

function getEffectiveMedia() {
  const m = state.media;
  // "A video playing in your browser shows in the island like a song... Paused, it steps away."
  if (m.is_browser_video && !m.is_playing) {
    return { ...m, is_active: false };
  }
  return m;
}

function applyShellAppearance() {
  const shell = document.getElementById("islandShell");
  if (!shell) return;

  const {
    island_shape,
    island_look,
    island_glass_opacity,
    island_style,
    island_size,
    island_scale,
  } = state.config;

  shell.classList.toggle("shape-classic", island_shape !== "floating");
  shell.classList.toggle("shape-floating", island_shape === "floating");

  shell.classList.toggle("look-black", island_look !== "glass");
  shell.classList.toggle("look-glass", island_look === "glass");

  const alpha = 0.25 + (Number(island_glass_opacity ?? 35) / 100) * 0.63;
  shell.style.setProperty("--glass-alpha", alpha.toFixed(2));

  shell.classList.toggle("style-macos", island_style !== "windows");
  shell.classList.toggle("style-windows", island_style === "windows");

  shell.classList.toggle("mode-compact", island_size !== "big");
  shell.classList.toggle("mode-big", island_size === "big");

  const scaleVal =
    island_size === "compact" && !state.expanded
      ? Math.min(1.35, Math.max(0.75, Number(island_scale ?? 100) / 100))
      : 1;
  shell.style.setProperty("--island-scale", scaleVal.toFixed(2));
}

function setArtImage(containerId, imgId, base64) {
  const container = document.getElementById(containerId);
  const img = document.getElementById(imgId);
  if (!container || !img) return;
  if (base64) {
    const src = base64.startsWith("data:") ? base64 : `data:image/png;base64,${base64}`;
    if (img.src !== src) img.src = src;
    container.classList.add("has-art");
  } else {
    container.classList.remove("has-art");
    img.removeAttribute("src");
  }
}

function renderControlButtons(prevId, playId, nextId, media) {
  const prevBtn = document.getElementById(prevId);
  const playBtn = document.getElementById(playId);
  const nextBtn = document.getElementById(nextId);

  if (prevBtn) {
    prevBtn.innerHTML = media.is_browser_video
      ? `<span>-15s</span>`
      : `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" /></svg>`;
  }

  if (nextBtn) {
    nextBtn.innerHTML = media.is_browser_video
      ? `<span>+15s</span>`
      : `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 6h2v12h-2zm-10 12 8.5-6L6 6z" /></svg>`;
  }

  if (playBtn) {
    playBtn.innerHTML = media.is_playing
      ? `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z" /></svg>`
      : `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>`;
  }
}

function renderProgress() {
  if (state.isSeeking) return;
  const media = getEffectiveMedia();

  const ids = [
    ["compactElapsed", "compactDuration", "compactSeek"],
    ["bigElapsed", "bigDuration", "bigSeek"],
  ];

  let effectivePos = 0;
  let duration = 0;
  if (media.is_active) {
    duration = media.duration_ms || 0;
    effectivePos = media.position_ms || 0;
    if (media.is_playing) {
      effectivePos += Date.now() - state.lastSync;
    }
    if (duration > 0) effectivePos = Math.min(effectivePos, duration);
  }

  const sliderVal = duration > 0 ? Math.round((effectivePos / duration) * 1000) : 0;

  for (const [elId, durId, seekId] of ids) {
    const elEl = document.getElementById(elId);
    const durEl = document.getElementById(durId);
    const seekEl = document.getElementById(seekId);
    if (elEl) elEl.textContent = formatTime(effectivePos);
    if (durEl) durEl.textContent = formatTime(duration);
    if (seekEl) {
      seekEl.value = String(sliderVal);
      const pct = sliderVal / 10;
      seekEl.style.background = `linear-gradient(to right, #ffffff 0%, #ffffff ${pct}%, rgba(255,255,255,0.16) ${pct}%, rgba(255,255,255,0.16) 100%)`;
    }
  }
}

function updateProgressTimer() {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
  const media = getEffectiveMedia();
  if (media.is_active && media.is_playing) {
    progressTimer = setInterval(renderProgress, 500);
  }
}

function renderMedia() {
  const media = getEffectiveMedia();
  const shell = document.getElementById("islandShell");
  const closedLabel = document.getElementById("closedLabel");
  const closedWaveform = document.getElementById("closedWaveform");
  const closedTemp = document.getElementById("closedTemp");
  const fallbackIcon = document.getElementById("closedFallbackIcon");

  if (media.is_active) {
    shell.classList.remove("show-idle-weather");
    closedLabel.textContent = media.title || "Playing";
    closedWaveform.classList.toggle("is-playing", Boolean(media.is_playing));
    setArtImage("closedArt", "closedArtImg", media.thumbnail_base64);
    fallbackIcon.innerHTML = `<path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />`;
  } else if (state.config.when_nothing_plays && state.weather) {
    shell.classList.add("show-idle-weather");
    setArtImage("closedArt", "closedArtImg", null);
    fallbackIcon.innerHTML = weatherSvg(state.weather.icon);
    closedLabel.textContent = state.weather.condition || "Weather";
    closedTemp.textContent = `${state.weather.temp_c}°`;
  } else {
    shell.classList.remove("show-idle-weather");
    setArtImage("closedArt", "closedArtImg", null);
    fallbackIcon.innerHTML = `<path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />`;
    closedLabel.textContent = "Not Playing";
    closedWaveform.classList.remove("is-playing");
  }

  // Compact & Big Media Cards
  const titleText = media.is_active ? media.title || "Unknown Track" : "Not Playing";
  const subText = media.is_active
    ? media.is_browser_video
      ? media.site_name || media.artist || "Browser Video"
      : media.artist || "Unknown Artist"
    : "Play something in Spotify or any player";

  document.getElementById("compactTitle").textContent = titleText;
  document.getElementById("compactArtist").textContent = subText;
  setArtImage("compactArt", "compactArtImg", media.is_active ? media.thumbnail_base64 : null);
  document.getElementById("compactArt")?.classList.toggle("is-draggable", Boolean(media.is_active));
  renderControlButtons("compactPrevBtn", "compactPlayBtn", "compactNextBtn", media);

  document.getElementById("bigTitle").textContent = titleText;
  document.getElementById("bigArtist").textContent = subText;
  setArtImage("bigArt", "bigArtImg", media.is_active ? media.thumbnail_base64 : null);
  document.getElementById("bigArt")?.classList.toggle("is-draggable", Boolean(media.is_active));
  renderControlButtons("bigPrevBtn", "bigPlayBtn", "bigNextBtn", media);

  renderProgress();
  updateProgressTimer();
}

/* ==================== COMPACT PAGES & PAGINATION ==================== */
function getEnabledCompactPages() {
  const pages = ["media"];
  if (state.config.page_weather) pages.push("weather");
  if (state.config.page_timer) pages.push("timer");
  if (state.config.page_notes) pages.push("notes");
  return pages;
}

function renderCompactPagination() {
  const enabled = getEnabledCompactPages();
  const track = document.getElementById("compactTrack");
  const dots = document.getElementById("compactDots");
  if (!track || !dots) return;

  Array.from(track.children).forEach((pageEl) => {
    const isOn = enabled.includes(pageEl.dataset.page);
    pageEl.classList.toggle("is-hidden", !isOn);
  });

  if (state.compactPageIndex >= enabled.length) {
    state.compactPageIndex = 0;
  }

  track.style.transform = `translateX(-${state.compactPageIndex * 100}%)`;

  dots.innerHTML = enabled
    .map(
      (p, idx) =>
        `<button class="page-dot ${idx === state.compactPageIndex ? "active" : ""}" data-dot-idx="${idx}" title="${p}" type="button"></button>`
    )
    .join("");

  dots.querySelectorAll(".page-dot").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.compactPageIndex = Number(btn.dataset.dotIdx);
      renderCompactPagination();
    });
  });
}

/* ==================== WIDGET BUILDERS ==================== */
function buildWeatherHtml() {
  if (!state.weather) {
    return `<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:11.5px;color:#8e8e93;">Loading weather...</div>`;
  }
  const w = state.weather;
  const hoursHtml = (w.hourly || [])
    .slice(0, 6)
    .map(
      (h) => `
      <div class="weather-hour-col">
        <span class="wh-time">${escapeHtml(h.time_label)}</span>
        <span class="wh-icon">${weatherSvg(h.icon)}</span>
        <span class="wh-temp">${h.temp_c}°</span>
      </div>`
    )
    .join("");

  return `
    <div class="weather-widget">
      <div class="weather-head">
        <div class="weather-now">
          <span style="width:24px;height:24px;color:#facc15;display:flex;">${weatherSvg(w.icon)}</span>
          <div>
            <div style="display:flex;align-items:baseline;gap:6px;">
              <span class="weather-temp-big">${w.temp_c}°</span>
              <span class="weather-cond">${escapeHtml(w.condition)}</span>
            </div>
          </div>
        </div>
        <span class="weather-hl">↑${w.high_c}° ↓${w.low_c}°</span>
      </div>
      <div class="weather-hours">${hoursHtml}</div>
      <div class="weather-footer">
        <span>${escapeHtml(w.location_name)}</span>
        <span>Open-Meteo</span>
      </div>
    </div>
  `;
}

function renderTimerInto(container) {
  if (!container) return;
  const t = state.timer;
  const displaySec = t.running
    ? t.remainingSec
    : t.hours * 3600 + t.minutes * 60 + t.seconds;
  const h = Math.floor(displaySec / 3600);
  const m = Math.floor((displaySec % 3600) / 60);
  const s = displaySec % 60;

  container.innerHTML = `
    <div class="timer-widget">
      <div class="timer-wheels">
        <div class="timer-wheel" data-wheel="hours">
          <button class="wheel-step" data-delta="1" type="button">▲</button>
          <span class="wheel-val">${pad2(h)}</span>
          <button class="wheel-step" data-delta="-1" type="button">▼</button>
        </div>
        <span class="wheel-colon">:</span>
        <div class="timer-wheel" data-wheel="minutes">
          <button class="wheel-step" data-delta="1" type="button">▲</button>
          <span class="wheel-val">${pad2(m)}</span>
          <button class="wheel-step" data-delta="-1" type="button">▼</button>
        </div>
        <span class="wheel-colon">:</span>
        <div class="timer-wheel" data-wheel="seconds">
          <button class="wheel-step" data-delta="1" type="button">▲</button>
          <span class="wheel-val">${pad2(s)}</span>
          <button class="wheel-step" data-delta="-1" type="button">▼</button>
        </div>
      </div>
      <div class="timer-actions">
        <button class="timer-btn" id="timerStartPause" type="button">${t.running ? "Pause" : "Start"}</button>
        <button class="timer-btn secondary" id="timerReset" type="button">Reset</button>
      </div>
    </div>
  `;

  const stepWheel = (unit, delta) => {
    if (state.timer.running) return;
    const max = unit === "hours" ? 23 : 59;
    state.timer[unit] = (state.timer[unit] + delta + (max + 1)) % (max + 1);
    state.timer.remainingSec =
      state.timer.hours * 3600 + state.timer.minutes * 60 + state.timer.seconds;
    renderWidgets();
  };

  container.querySelectorAll(".timer-wheel").forEach((wheel) => {
    const unit = wheel.dataset.wheel;
    wheel.querySelectorAll(".wheel-step").forEach((btn) => {
      btn.addEventListener("click", () => stepWheel(unit, Number(btn.dataset.delta)));
    });
    wheel.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        stepWheel(unit, e.deltaY < 0 ? 1 : -1);
      },
      { passive: false }
    );
  });

  container.querySelector("#timerStartPause")?.addEventListener("click", () => {
    if (state.timer.running) {
      state.timer.running = false;
      clearInterval(countdownTimer);
      countdownTimer = null;
      renderWidgets();
    } else {
      if (state.timer.remainingSec <= 0) {
        state.timer.remainingSec =
          state.timer.hours * 3600 + state.timer.minutes * 60 + state.timer.seconds;
      }
      if (state.timer.remainingSec <= 0) return;
      state.timer.running = true;
      clearInterval(countdownTimer);
      countdownTimer = setInterval(() => {
        if (state.timer.remainingSec > 0) {
          state.timer.remainingSec -= 1;
        }
        if (state.timer.remainingSec <= 0) {
          state.timer.running = false;
          clearInterval(countdownTimer);
          countdownTimer = null;
        }
        renderWidgets();
      }, 1000);
      renderWidgets();
    }
  });

  container.querySelector("#timerReset")?.addEventListener("click", () => {
    state.timer.running = false;
    clearInterval(countdownTimer);
    countdownTimer = null;
    state.timer.remainingSec =
      state.timer.hours * 3600 + state.timer.minutes * 60 + state.timer.seconds;
    renderWidgets();
  });
}

function renderCalendarInto(container) {
  const now = new Date();
  const monthName = now.toLocaleString("en-US", { month: "short" });
  const dayNames = ["M", "T", "W", "T", "F", "S", "S"];
  const jsDow = now.getDay(); // 0=Sun..6=Sat
  const mondayOffset = (jsDow + 6) % 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - mondayOffset);

  const daysHtml = dayNames
    .map((label, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const isToday = d.toDateString() === now.toDateString();
      return `
        <div class="cal-day-col">
          <span class="cal-dow">${label}</span>
          <span class="cal-dom ${isToday ? "today" : ""}">${d.getDate()}</span>
        </div>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="cal-widget">
      <div class="cal-month">${monthName}</div>
      <div class="cal-week">${daysHtml}</div>
      <button class="cal-link" id="btnOpenWinCal" type="button">Show my calendar</button>
    </div>
  `;

  container.querySelector("#btnOpenWinCal")?.addEventListener("click", () => {
    if (isTauri) invoke("open_windows_calendar").catch(console.error);
  });
}

function renderChecklistInto(container) {
  if (!container) return;
  const items = state.config.checklist_items || [];
  const itemsHtml = items
    .map(
      (it) => `
      <div class="checklist-item ${it.done ? "done" : ""}">
        <label class="checklist-item-left">
          <input type="checkbox" data-chk-id="${escapeHtml(it.id)}" ${it.done ? "checked" : ""} />
          <span class="checklist-item-text">${escapeHtml(it.text)}</span>
        </label>
        <button class="checklist-del" data-del-id="${escapeHtml(it.id)}" type="button">×</button>
      </div>`
    )
    .join("");

  container.innerHTML = `
    <div class="checklist-widget">
      <div class="checklist-input-row">
        <input class="checklist-input" id="chkAddInput" type="text" placeholder="Add task..." />
        <button class="checklist-add-btn" id="chkAddBtn" type="button">+</button>
      </div>
      <div class="checklist-items">${itemsHtml || `<span style="font-size:11px;color:#71717a;">No tasks yet</span>`}</div>
    </div>
  `;

  const addItem = () => {
    const input = container.querySelector("#chkAddInput");
    const text = input?.value.trim();
    if (!text) return;
    const next = [
      ...(state.config.checklist_items || []),
      { id: String(Date.now()), text, done: false },
    ];
    patchSettings({ checklist_items: next });
    renderWidgets();
  };

  container.querySelector("#chkAddBtn")?.addEventListener("click", addItem);
  container.querySelector("#chkAddInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addItem();
  });

  container.querySelectorAll("[data-chk-id]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const id = cb.dataset.chkId;
      const next = (state.config.checklist_items || []).map((it) =>
        it.id === id ? { ...it, done: cb.checked } : it
      );
      patchSettings({ checklist_items: next });
      renderWidgets();
    });
  });

  container.querySelectorAll("[data-del-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.delId;
      const next = (state.config.checklist_items || []).filter((it) => it.id !== id);
      patchSettings({ checklist_items: next });
      renderWidgets();
    });
  });
}

function renderSystemRings() {
  const { cpu_percent, ram_percent, battery_percent } = state.stats;
  const setRing = (id, radius, pct) => {
    const el = document.getElementById(id);
    if (!el) return;
    const circ = 2 * Math.PI * radius;
    const offset = circ * (1 - Math.min(100, Math.max(0, pct)) / 100);
    el.style.strokeDasharray = circ.toFixed(2);
    el.style.strokeDashoffset = offset.toFixed(2);
  };

  setRing("ringCpu", 26, cpu_percent);
  setRing("ringRam", 36, ram_percent);
  setRing("ringBattery", 46, battery_percent);

  const pctEl = document.getElementById("ringCpuPct");
  if (pctEl) pctEl.textContent = `${cpu_percent}%`;
  const cpuMini = document.getElementById("statCpuMini");
  const ramMini = document.getElementById("statRamMini");
  const batMini = document.getElementById("statBatMini");
  if (cpuMini) cpuMini.textContent = `${cpu_percent}%`;
  if (ramMini) ramMini.textContent = `${ram_percent}%`;
  if (batMini) batMini.textContent = `${battery_percent}%`;
}

function renderWidgets() {
  // Compact weather & timer
  const compactWeather = document.getElementById("compactWeatherBody");
  if (compactWeather) compactWeather.innerHTML = buildWeatherHtml();

  const compactTimer = document.getElementById("compactTimerBody");
  renderTimerInto(compactTimer);

  // Sync notes textareas without stomping active typing
  const notesText = state.config.notes_text || "";
  ["compactNotesInput", "trayNotesInput"].forEach((id) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) {
      el.value = notesText;
    }
  });

  // Big right column widget
  const bigPane = document.getElementById("bigWidgetPane");
  if (bigPane) {
    if (state.bigRail === "calendar") {
      renderCalendarInto(bigPane);
    } else if (state.bigRail === "weather") {
      bigPane.innerHTML = buildWeatherHtml();
    } else if (state.bigRail === "notes") {
      bigPane.innerHTML = `<textarea class="notes-textarea" id="bigNotesInput" placeholder="Write a quick note..."></textarea>`;
      const area = bigPane.querySelector("#bigNotesInput");
      if (area) {
        area.value = notesText;
        area.addEventListener("input", () => {
          state.config.notes_text = area.value;
          clearTimeout(notesSaveTimer);
          notesSaveTimer = setTimeout(() => {
            patchSettings({ notes_text: area.value });
          }, 260);
        });
      }
    } else if (state.bigRail === "timer") {
      renderTimerInto(bigPane);
    } else if (state.bigRail === "checklist") {
      renderChecklistInto(bigPane);
    }
  }

  // Big tray checklist
  renderChecklistInto(document.getElementById("trayChecklistHost"));
}

/* ==================== MOMENTS & NOTIFICATIONS ==================== */
function showMoment(momentObj) {
  if (state.expanded) return;
  clearTimeout(momentHideTimer);
  state.moment = momentObj;

  const shell = document.getElementById("islandShell");
  const momentRow = document.getElementById("closedMoment");
  const iconEl = document.getElementById("momentIcon");
  const labelEl = document.getElementById("momentLabel");
  const fillEl = document.getElementById("momentBarFill");
  const pctEl = document.getElementById("momentPct");
  const notifApp = document.getElementById("momentNotifApp");
  const notifText = document.getElementById("momentNotifText");

  const isNotif = momentObj.kind === "notification";
  momentRow.classList.toggle("is-notif", isNotif);
  iconEl.classList.toggle("charging", momentObj.kind === "charging");
  fillEl.classList.toggle("charging", momentObj.kind === "charging");

  if (isNotif) {
    iconEl.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
    notifApp.textContent = momentObj.app_name || "Notification";
    notifText.textContent = momentObj.title
      ? `${momentObj.title}${momentObj.body ? ` — ${momentObj.body}` : ""}`
      : momentObj.body || "";
  } else {
    if (momentObj.kind === "charging") {
      iconEl.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`;
    } else if (momentObj.kind === "brightness") {
      iconEl.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
    } else {
      iconEl.innerHTML = momentObj.muted
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
    }
    labelEl.textContent = momentObj.label || "Level";
    const pct = Math.min(100, Math.max(0, Number(momentObj.level ?? 0)));
    fillEl.style.width = `${pct}%`;
    pctEl.textContent = momentObj.muted ? "Muted" : `${pct}%`;
  }

  if (isTauri) {
    invoke("set_island_moment_active", { active: true }).catch(console.error);
  }
  shell.classList.add("has-moment");

  const duration = isNotif ? 3400 : 2100;
  momentHideTimer = setTimeout(() => {
    state.moment = null;
    shell.classList.remove("has-moment");
    if (isTauri) {
      invoke("set_island_moment_active", { active: false }).catch(console.error);
    }
  }, duration);
}

/* ==================== EXPAND / COLLAPSE ==================== */
async function setExpanded(expanded) {
  clearTimeout(hoverExpandTimer);
  clearTimeout(hoverLeaveTimer);
  clearTimeout(shrinkWindowTimer);

  const shell = document.getElementById("islandShell");
  if (!shell || state.expanded === expanded) return;
  state.expanded = expanded;

  if (expanded) {
    state.moment = null;
    clearTimeout(momentHideTimer);
    shell.classList.remove("has-moment");

    if (isTauri) {
      try {
        await invoke("set_island_moment_active", { active: false });
        await invoke("set_island_expanded", { expanded: true });
      } catch (err) {
        console.error(err);
      }
    }

    applyShellAppearance();
    renderCompactPagination();
    renderWidgets();
    renderSystemRings();
    requestAnimationFrame(() => {
      shell.classList.add("expanded");
    });
  } else {
    shell.classList.remove("expanded");
    applyShellAppearance();
    shrinkWindowTimer = setTimeout(() => {
      if (!state.expanded && isTauri) {
        invoke("set_island_expanded", { expanded: false }).catch(console.error);
      }
    }, 280);
  }
}

function setupDragCoverToDesktop() {
  const hintEl = document.getElementById("islandDropHint");

  ["compactArt", "bigArt"].forEach((id) => {
    const artEl = document.getElementById(id);
    if (!artEl) return;

    let dragging = false;
    let startY = 0;
    let readyToPin = false;

    artEl.addEventListener("mousedown", (e) => {
      if (!state.expanded || !getEffectiveMedia().is_active) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      startY = e.screenY;
      readyToPin = false;
      artEl.classList.add("is-dragging");
    });

    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const dy = e.screenY - startY;
      readyToPin = dy > 44 || e.clientY >= window.innerHeight - 12;
      hintEl?.classList.toggle("visible", readyToPin);
    });

    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      artEl.classList.remove("is-dragging");
      hintEl?.classList.remove("visible");

      if (readyToPin) {
        patchSettings({ desktop: true, desktop_enabled: true });
        setExpanded(false);
      }
      readyToPin = false;
    });
  });
}

function setupInteractions() {
  const shell = document.getElementById("islandShell");
  setupDragCoverToDesktop();

  // Hover & click handling based on island_open_mode
  shell.addEventListener("mouseenter", () => {
    clearTimeout(hoverLeaveTimer);
    if (!state.expanded && state.config.island_open_mode === "hover") {
      const delay = state.config.island_hover_instant ? 0 : 220;
      hoverExpandTimer = setTimeout(() => setExpanded(true), delay);
    }
  });

  shell.addEventListener("mouseleave", () => {
    clearTimeout(hoverExpandTimer);
    if (state.expanded && state.config.island_open_mode === "hover") {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "TEXTAREA" || activeTag === "INPUT") return;
      hoverLeaveTimer = setTimeout(() => setExpanded(false), 320);
    }
  });

  shell.addEventListener("click", (e) => {
    if (e.target.closest("button, input, textarea, label")) return;

    // Clicking a notification moment opens its app
    if (!state.expanded && state.moment?.kind === "notification") {
      const appId = state.moment.app_id || "";
      if (isTauri) invoke("open_notification_app", { appId }).catch(console.error);
      return;
    }

    if (!state.expanded && state.config.island_open_mode === "click") {
      setExpanded(true);
    }
  });

  // Collapse buttons
  document.getElementById("compactCollapseBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setExpanded(false);
  });
  document.getElementById("bigCollapseBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setExpanded(false);
  });

  // Collapse on window blur (clicking outside island)
  if (isTauri) {
    getCurrentWindow().onFocusChanged(({ payload: focused }) => {
      if (!focused && state.expanded) {
        setExpanded(false);
      }
    });
  }

  // Horizontal scroll on Compact pages (two-finger swipe OR Shift + Wheel)
  const viewport = document.getElementById("compactViewport");
  viewport?.addEventListener(
    "wheel",
    (e) => {
      const isHoriz = Math.abs(e.deltaX) > 10 || (e.shiftKey && Math.abs(e.deltaY) > 10);
      if (!isHoriz) return;
      e.preventDefault();
      const now = Date.now();
      if (now - wheelCooldown < 240) return;
      wheelCooldown = now;

      const delta = Math.abs(e.deltaX) > 10 ? e.deltaX : e.deltaY;
      const enabled = getEnabledCompactPages();
      if (delta > 0 && state.compactPageIndex < enabled.length - 1) {
        state.compactPageIndex += 1;
      } else if (delta < 0 && state.compactPageIndex > 0) {
        state.compactPageIndex -= 1;
      }
      renderCompactPagination();
    },
    { passive: false }
  );

  // Media buttons (Compact & Big)
  const bindMediaBtns = (prevId, playId, nextId, seekId) => {
    document.getElementById(prevId)?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!isTauri) return;
      if (getEffectiveMedia().is_browser_video) {
        invoke("media_seek_relative", { deltaMs: -15000 }).catch(console.error);
      } else {
        invoke("media_prev").catch(console.error);
      }
    });

    document.getElementById(playId)?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isTauri) invoke("media_play_pause").catch(console.error);
    });

    document.getElementById(nextId)?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!isTauri) return;
      if (getEffectiveMedia().is_browser_video) {
        invoke("media_seek_relative", { deltaMs: 15000 }).catch(console.error);
      } else {
        invoke("media_next").catch(console.error);
      }
    });

    const seekEl = document.getElementById(seekId);
    seekEl?.addEventListener("input", () => {
      state.isSeeking = true;
    });
    seekEl?.addEventListener("change", () => {
      state.isSeeking = false;
      const dur = getEffectiveMedia().duration_ms || 0;
      if (dur > 0 && isTauri) {
        const targetMs = Math.round((Number(seekEl.value) / 1000) * dur);
        invoke("media_seek_to", { positionMs: targetMs }).catch(console.error);
      }
    });
  };

  bindMediaBtns("compactPrevBtn", "compactPlayBtn", "compactNextBtn", "compactSeek");
  bindMediaBtns("bigPrevBtn", "bigPlayBtn", "bigNextBtn", "bigSeek");

  // Big top pill switcher
  document.querySelectorAll("[data-big-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.bigTab = btn.dataset.bigTab;
      document.querySelectorAll("[data-big-tab]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      document.getElementById("bigColumnsView")?.classList.toggle("is-hidden", state.bigTab !== "player");
      document.getElementById("bigTrayView")?.classList.toggle("active", state.bigTab === "tray");
    });
  });

  // Big right vertical rail
  document.querySelectorAll("[data-rail]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.bigRail = btn.dataset.rail;
      document.querySelectorAll("[data-rail]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      renderWidgets();
    });
  });

  // Notes auto-save (Compact & Tray)
  ["compactNotesInput", "trayNotesInput"].forEach((id) => {
    const area = document.getElementById(id);
    area?.addEventListener("input", () => {
      state.config.notes_text = area.value;
      clearTimeout(notesSaveTimer);
      notesSaveTimer = setTimeout(() => {
        patchSettings({ notes_text: area.value });
      }, 260);
    });
  });
}

async function initBackendSync() {
  if (!isTauri) {
    applyShellAppearance();
    renderMedia();
    renderCompactPagination();
    renderWidgets();
    return;
  }

  try {
    const cfg = await invoke("get_config");
    if (cfg && typeof cfg === "object") {
      state.config = { ...state.config, ...cfg };
    }
  } catch (err) {
    console.error("Failed to fetch config:", err);
  }
  applyShellAppearance();
  renderCompactPagination();
  renderWidgets();

  try {
    const media = await invoke("get_media_state");
    if (media && typeof media === "object") {
      state.media = { ...state.media, ...media };
      state.lastSync = Date.now();
    }
  } catch (err) {
    console.error("Failed to fetch media:", err);
  }
  renderMedia();

  try {
    const w = await invoke("get_weather", { force: false });
    if (w) {
      state.weather = w;
      renderMedia();
      renderWidgets();
    }
  } catch {
    // Weather updates asynchronously via event when available
  }

  await listen("media-state-changed", (event) => {
    if (event.payload && typeof event.payload === "object") {
      state.media = { ...state.media, ...event.payload };
      state.lastSync = Date.now();
      renderMedia();
    }
  });

  await listen("config-changed", (event) => {
    if (event.payload && typeof event.payload === "object") {
      const prevSize = state.config.island_size;
      state.config = { ...state.config, ...event.payload };
      if (!state.config.island) {
        state.expanded = false;
        document.getElementById("islandShell")?.classList.remove("expanded");
      } else if (prevSize !== state.config.island_size && state.expanded) {
        invoke("set_island_expanded", { expanded: true }).catch(console.error);
      }
      applyShellAppearance();
      renderCompactPagination();
      renderMedia();
      renderWidgets();
    }
  });

  await listen("weather-updated", (event) => {
    if (event.payload) {
      state.weather = event.payload;
      renderMedia();
      renderWidgets();
    }
  });

  await listen("system-stats-updated", (event) => {
    if (event.payload) {
      state.stats = { ...state.stats, ...event.payload };
      renderSystemRings();
    }
  });

  await listen("moment-triggered", (event) => {
    if (event.payload) {
      showMoment(event.payload);
    }
  });

  await listen("notification-moment", (event) => {
    if (event.payload) {
      showMoment({ ...event.payload, kind: "notification" });
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupInteractions();
  initBackendSync();
});
