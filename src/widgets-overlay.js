import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getWidgetConfig } from "./widgets-settings.js";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

const state = {
  config: { widgets: {}, widgets_snap_to_grid: true, performance_mode: "best" },
  media: { is_active: false, is_playing: false, title: "", artist: "", thumbnail_base64: null, position_ms: 0, duration_ms: 0 },
  fft: { bass: 0.15, mid: 0.15, high: 0.15 },
  sysStats: { cpu_percent: 0, ram_percent: 0, ram_used_gb: 0, ram_total_gb: 16, uptime_mins: 0, network_rx_bps: 0, network_tx_bps: 0, gpu_percent: 0, gpu_temp_c: null, battery_percent: 100, has_battery: false, is_charging: false },
  cpuHistory: new Array(30).fill(0),
  gpuHistory: new Array(30).fill(0),
  listeningStats: { total_seconds: 0, total_plays: 0, daily_bars: [], top_artist: "—", top_artist_plays: 0, top_song: "—", top_song_plays: 0, recent_records: [] },
  wireless: { has_pc_battery: false, pc_percent: 100, pc_charging: false, devices: [] },
  weatherData: null,
  notes: { text: "", checklist: [] },
  lyrics: null,
  lyricsTrackKey: "",
  movingWidgetId: null,
  timer: { remainingSec: 300, totalSec: 300, running: false, intervalId: null },
  shelfTip: "",
  power: { battery_percent: 100, has_battery: false, is_charging: true },
  peaks: new Array(18).fill(0),
  desktopWallData: null,
  launcherExpanded: false,
};

const cardEls = new Map();
let weatherDrops = [];

function applyCardStyle(el, wc, isMoving) {
  const opacity = (Number(wc.opacity ?? 26) / 100).toFixed(2);
  const corners = Number(wc.corners ?? 22);
  const size = (Number(wc.size ?? 100) / 100).toFixed(2);
  const accent = wc.accent && wc.accent !== "auto" ? wc.accent : "#0a84ff";
  const isLight = wc.tone === "light";

  let bg = `rgba(18, 18, 22, ${opacity})`;
  if (isLight) bg = `rgba(248, 249, 252, ${opacity})`;
  if (wc.style === "solid") bg = isLight ? "#f4f4f6" : "#151519";

  let fg = isLight ? "#111113" : "#f4f4f5";
  if (wc.text_color === "white") fg = "#ffffff";
  else if (wc.text_color === "black") fg = "#111113";
  else if (wc.text_color === "accent") fg = accent;

  if (el.dataset.widgetId === "clock") {
    const bgMode = wc.background || "none";
    el.className = `wo-card ${bgMode === "glass" ? "style-frosted" : bgMode === "black" ? "style-solid" : "style-clear"} ${isMoving ? "is-moving" : ""}`;
    el.style.borderRadius = "18px";
    el.style.background = bgMode === "black" ? "rgba(10,10,12,0.9)" : bgMode === "glass" ? "rgba(18,20,28,0.52)" : "transparent";
    el.style.borderColor = bgMode === "none" ? "transparent" : "rgba(255,255,255,0.16)";
    el.style.boxShadow = bgMode === "none" ? "none" : "";
    el.style.left = `${Number(wc.x ?? 34)}%`;
    el.style.top = `${Number(wc.y ?? 8)}%`;
    el.style.transform = `scale(${size})`;
    return;
  }

  if (el.dataset.widgetId === "player") {
    const look = wc.look || "glass";
    el.className = `wo-card ${look === "glass" ? "style-liquid" : look === "black" ? "style-solid" : "style-clear"} ${isMoving ? "is-moving" : ""}`;
    el.style.borderRadius = "18px";
    el.style.background = look === "black" ? "#0a0a0c" : look === "clear" ? "rgba(255,255,255,0.08)" : "rgba(18,18,22,0.72)";
    if (wc.under_clock && getWidgetConfig(state.config, "clock").enabled) {
      const clockWc = getWidgetConfig(state.config, "clock");
      el.style.left = `${Number(clockWc.x ?? 34)}%`;
      el.style.top = `${Math.min(82, Number(clockWc.y ?? 8) + 18)}%`;
    } else {
      el.style.left = `${Number(wc.x ?? 6)}%`;
      el.style.top = `${Number(wc.y ?? 22)}%`;
    }
    el.style.transform = `scale(${size})`;
    return;
  }

  el.className = `wo-card style-${wc.style || "liquid"} ${isMoving ? "is-moving" : ""}`;
  el.style.borderRadius = `${corners}px`;
  el.style.background = bg;
  el.style.fontFamily = wc.font || "Inter";
  el.style.setProperty("--w-accent", accent);
  el.style.setProperty("--w-fg", fg);
  el.style.setProperty("--w-muted", isLight ? "rgba(17,17,19,0.62)" : "rgba(244,244,245,0.66)");
  el.style.left = `${Number(wc.x ?? 10)}%`;
  el.style.top = `${Number(wc.y ?? 10)}%`;
  el.style.transform = `scale(${size})`;
}

function getOrCreateCard(id) {
  let el = cardEls.get(id);
  const stage = document.getElementById("woStage");
  if (!el && stage) {
    el = document.createElement("div");
    el.dataset.widgetId = id;
    setupDragForCard(el, id);
    stage.appendChild(el);
    cardEls.set(id, el);
  }
  return el;
}

function removeCard(id) {
  const el = cardEls.get(id);
  if (el && el.parentNode) el.parentNode.removeChild(el);
  cardEls.delete(id);
}

function setupDragForCard(el, id) {
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origPxX = 0;
  let origPxY = 0;

  el.addEventListener("mousedown", (e) => {
    if (state.movingWidgetId !== id) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const wc = getWidgetConfig(state.config, id);
    origPxX = (Number(wc.x ?? 10) / 100) * Math.max(1, window.innerWidth);
    origPxY = (Number(wc.y ?? 10) / 100) * Math.max(1, window.innerHeight);
    e.preventDefault();
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    let pxX = origPxX + (e.clientX - startX);
    let pxY = origPxY + (e.clientY - startY);
    if (state.config.widgets_snap_to_grid !== false) {
      pxX = Math.round(pxX / 24) * 24;
      pxY = Math.round(pxY / 24) * 24;
    }
    const nx = Math.max(0, Math.min(92, (pxX / Math.max(1, window.innerWidth)) * 100));
    const ny = Math.max(0, Math.min(92, (pxY / Math.max(1, window.innerHeight)) * 100));
    el.style.left = `${nx.toFixed(2)}%`;
    el.style.top = `${ny.toFixed(2)}%`;
    if (!state.config.widgets[id]) state.config.widgets[id] = {};
    state.config.widgets[id].x = nx;
    state.config.widgets[id].y = ny;
  });

  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    const wc = getWidgetConfig(state.config, id);
    if (isTauri) {
      invoke("save_island_settings", {
        patch: { widgets: { [id]: { x: wc.x, y: wc.y } } },
      }).catch(() => {});
    }
  });
}

function formatDurationHm(secs) {
  const m = Math.floor(secs / 60);
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return h > 0 ? `${h}h ${remM}min` : `${remM}min`;
}

function formatBytesSpeed(bps) {
  if (!bps || bps < 1024) return `${bps || 0} B/s`;
  if (bps < 1048576) return `${(bps / 1024).toFixed(0)} KB/s`;
  return `${(bps / 1048576).toFixed(1)} MB/s`;
}

function svgRing(pct, color = "var(--w-accent)", label = "", size = 54) {
  const r = 21;
  const c = 2 * Math.PI * r;
  const dash = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
  return `
    <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
      <svg width="${size}" height="${size}" viewBox="0 0 54 54" style="transform:rotate(-90deg);">
        <circle cx="27" cy="27" r="${r}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="5"/>
        <circle cx="27" cy="27" r="${r}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${dash.toFixed(1)}"/>
      </svg>
      <span style="position:absolute;font-size:11px;font-weight:700;">${label || `${pct}%`}</span>
    </div>`;
}

function sparklineSvg(values, color = "#38bdf8") {
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * 180;
    const y = 28 - (Math.max(0, Math.min(100, v)) / 100) * 24;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<svg width="180" height="30" viewBox="0 0 180 30" style="display:block;width:100%;height:26px;"><polyline fill="none" stroke="${color}" stroke-width="1.8" points="${pts.join(" ")}"/></svg>`;
}

function renderLiveTextTemplate(template) {
  const now = new Date();
  const s = state.sysStats;
  const w = state.weatherData;
  const m = state.media;
  const map = {
    time: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    date: now.toLocaleDateString([], { month: "short", day: "numeric" }),
    weekday: now.toLocaleDateString([], { weekday: "long" }),
    cpu: `${s.cpu_percent}%`,
    gpu: `${s.gpu_percent}%`,
    gputemp: s.gpu_temp_c ? `${s.gpu_temp_c}°C` : "",
    ram: `${s.ram_percent}%`,
    down: formatBytesSpeed(s.network_rx_bps),
    up: formatBytesSpeed(s.network_tx_bps),
    weather: w?.condition || "",
    temp: w ? `${Math.round(w.temperature_c)}°C` : "",
    city: w?.city || "",
    song: m.is_active ? m.title || "" : "",
    artist: m.is_active ? m.artist || "" : "",
    album: m.is_active ? m.title || "" : "",
  };

  const lines = String(template || "").split("\n");
  const outLines = [];
  for (const rawLine of lines) {
    let line = rawLine.replace(/\{\{/g, "\u0001").replace(/\}\}/g, "\u0002");
    let hadToken = false;
    let anyNonEmptyToken = false;
    line = line.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
      hadToken = true;
      const val = map[key.toLowerCase()] ?? "";
      if (val !== "") anyNonEmptyToken = true;
      return val;
    });
    if (hadToken && !anyNonEmptyToken) continue;
    line = line.replace(/\u0001/g, "{").replace(/\u0002/g, "}").trim();
    if (line) outLines.push(line);
  }
  return outLines;
}

function renderWidgetContent(id, el, wc) {
  const now = new Date();
  switch (id) {
    case "player": {
      const fullDesktopTaken =
        (state.config.desktop || state.config.desktop_enabled) &&
        (state.config.desktop_style === "album" || state.config.desktop_style === "lyrics");
      if ((!state.media.is_active || fullDesktopTaken) && state.movingWidgetId !== id) {
        el.classList.add("is-hidden");
        return;
      }
      el.classList.remove("is-hidden");
      const art = state.media.thumbnail_base64
        ? state.media.thumbnail_base64.startsWith("data:")
          ? state.media.thumbnail_base64
          : `data:image/png;base64,${state.media.thumbnail_base64}`
        : "";
      const pct = state.media.duration_ms > 0
        ? Math.min(100, Math.round((state.media.position_ms / state.media.duration_ms) * 100))
        : 35;
      el.innerHTML = `
        <div class="wo-player">
          <div class="wo-p-top">
            ${art ? `<img class="wo-p-art" src="${art}" alt=""/>` : `<div class="wo-p-art"></div>`}
            <div class="wo-p-meta">
              <div class="wo-p-title">${state.media.title || "Golden Hour"}</div>
              <div class="wo-p-artist">${state.media.artist || "Nova Lane"}</div>
            </div>
          </div>
          <div class="wo-p-bar"><div class="wo-p-fill" style="width:${pct}%"></div></div>
          <div class="wo-p-ctrls">
            <button data-act="prev" type="button">⏮</button>
            <button data-act="play" type="button">${state.media.is_playing ? "⏸" : "▶"}</button>
            <button data-act="next" type="button">⏭</button>
          </div>
        </div>`;
      el.querySelector('[data-act="prev"]')?.addEventListener("click", () => isTauri && invoke("media_prev"));
      el.querySelector('[data-act="play"]')?.addEventListener("click", () => isTauri && invoke("media_play_pause"));
      el.querySelector('[data-act="next"]')?.addEventListener("click", () => isTauri && invoke("media_next"));
      break;
    }

    case "lyrics": {
      if (!state.media.is_active && state.movingWidgetId !== id) {
        el.classList.add("is-hidden");
        return;
      }
      el.classList.remove("is-hidden");
      const synced = state.lyrics?.synced;
      let currHtml = state.media.is_active ? "Listening..." : "Play a track to see live lyrics";
      let next = "";
      if (synced && synced.length) {
        let idx = 0;
        for (let i = 0; i < synced.length; i++) {
          if (synced[i].time_ms <= state.media.position_ms + 120) idx = i;
          else break;
        }
        const line = synced[idx];
        if (line?.words && line.words.length > 0) {
          currHtml = line.words
            .map((w) => `<span class="wo-lyr-word ${w.start_ms <= state.media.position_ms + 50 ? "sung" : ""}">${w.word}</span>`)
            .join(" ");
        } else {
          currHtml = `<span class="wo-lyr-word sung">${line?.text || ""}</span>`;
        }
        next = synced[idx + 1]?.text || "";
      }
      el.innerHTML = `<div class="wo-lyrics"><div class="wo-lyr-curr">${currHtml}</div>${next ? `<div class="wo-lyr-next">${next}</div>` : ""}</div>`;
      break;
    }

    case "visualizer": {
      const barsOnly = wc.design === "bars_only";
      el.classList.toggle("bars-only", barsOnly);
      if (!el.querySelector(".wo-vis-canvas")) {
        el.innerHTML = `
          <div class="wo-vis ${barsOnly ? "bars-only" : ""}">
            ${!barsOnly ? `<div class="wo-vis-head"><span>${state.media.title || "Audio Spectrum"}</span></div>` : ""}
            <canvas class="wo-vis-canvas" width="220" height="46"></canvas>
          </div>`;
      }
      const c = el.querySelector(".wo-vis-canvas");
      const ctx = c?.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, c.width, c.height);
        const col = wc.vis_color === "album" ? getComputedStyle(el).getPropertyValue("--w-accent") : "#ffffff";
        ctx.fillStyle = col || "#ffffff";
        const n = 18;
        const bw = (c.width - (n - 1) * 4) / n;
        for (let i = 0; i < n; i++) {
          const energy = i < 6 ? state.fft.bass : i < 12 ? state.fft.mid : state.fft.high;
          const amp = state.media.is_playing
            ? Math.max(4, Math.min(42, (0.2 + energy * 0.9 + Math.sin(Date.now() * 0.006 + i) * 0.15) * 38))
            : 4;
          state.peaks[i] = amp > state.peaks[i] ? amp : Math.max(amp, state.peaks[i] - 0.8);
          const x = i * (bw + 4);
          if (wc.vis_style === "mirror") {
            ctx.fillRect(x, 23 - amp * 0.5, bw, amp);
          } else {
            ctx.fillRect(x, 44 - amp, bw, amp);
            if (wc.vis_style === "peaks") ctx.fillRect(x, 41 - state.peaks[i], bw, 2.5);
          }
        }
      }
      break;
    }

    case "listening_stats": {
      const st = state.listeningStats;
      const isCompact = wc.design === "compact";
      const maxS = Math.max(60, ...(st.daily_bars || []).map((b) => b.seconds));
      el.innerHTML = `
        <div class="wo-stats ${isCompact ? "compact" : ""}">
          <div class="wo-stats-sub">🎧 ${wc.period === "month" ? "This Month" : "This Week"}</div>
          <div class="wo-stats-big">${formatDurationHm(st.total_seconds || 0)}</div>
          <div class="wo-stats-sub">${st.total_plays || 0} plays</div>
          ${!isCompact ? `
            <div class="wo-stats-bars">
              ${(st.daily_bars || []).map((b) => `
                <div class="wo-sb-col">
                  <div class="wo-sb-fill" style="height:${Math.max(10, Math.round((b.seconds / maxS) * 100))}%"></div>
                  <span>${b.label}</span>
                </div>`).join("")}
            </div>
            <div class="wo-stats-sub">Top Artist: ${st.top_artist || "—"} (${st.top_artist_plays || 0})</div>
            <div class="wo-stats-sub">Top Song: ${st.top_song || "—"} (${st.top_song_plays || 0})</div>
          ` : ""}
        </div>`;
      break;
    }

    case "record_shelf": {
      const recs = (state.listeningStats.recent_records || []).slice(0, Number(wc.count || 6));
      el.innerHTML = `
        <div class="wo-shelf">
          <div class="wo-shelf-row">
            ${recs.length ? recs.map((r, i) => `
              <div class="wo-sleeve" data-rec="${i}">
                ${r.thumbnail_base64 ? `<img src="${r.thumbnail_base64.startsWith("data:") ? r.thumbnail_base64 : `data:image/png;base64,${r.thumbnail_base64}`}" alt=""/>` : ""}
              </div>`).join("") : `<div class="wo-stats-sub">Play tracks for 30s to fill your shelf</div>`}
          </div>
          <div class="wo-shelf-tip">${state.shelfTip || (recs[0] ? `${recs[0].title} — ${recs[0].artist}` : "")}</div>
        </div>`;
      el.querySelectorAll("[data-rec]").forEach((s) => {
        s.addEventListener("click", () => {
          const r = recs[Number(s.dataset.rec)];
          if (r) {
            state.shelfTip = `${r.title} — ${r.artist}`;
            renderWidgetContent(id, el, wc);
          }
        });
      });
      break;
    }

    case "clock": {
      const fullDesktopTaken =
        (state.config.desktop || state.config.desktop_enabled) &&
        (state.config.desktop_style === "album" || state.config.desktop_style === "lyrics");
      if (fullDesktopTaken && state.movingWidgetId !== id) {
        el.classList.add("is-hidden");
        return;
      }
      el.classList.remove("is-hidden");

      const styleName = wc.style || "Signature";
      const isSecAutoFace = ["Retro LED", "Sci-Fi HUD", "Wide"].includes(styleName);
      const showSec = wc.seconds === "always" || (wc.seconds === "auto" && isSecAutoFace && state.power.is_charging);
      const h24 = now.getHours();
      const h12 = h24 % 12 || 12;
      const ampm = h24 >= 12 ? "PM" : "AM";
      const showAmpm = wc.ampm === "on" || (wc.ampm === "auto" && styleName === "Signature");
      const hh = String(h12).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const ss = showSec ? `:${String(now.getSeconds()).padStart(2, "0")}` : "";
      const dayText = now.toLocaleDateString(undefined, { weekday: "long" }).toUpperCase().split("").join(" ");
      const dateRaw = now.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }).toUpperCase();
      const dateWithBat = wc.battery && state.power.has_battery ? `${dateRaw} • ${state.power.battery_percent}%` : dateRaw;
      const colorHex = wc.color === "custom" ? wc.custom_color || "#ffffff" : wc.color === "#111113" ? "#111113" : wc.color === "#fda4af" ? "#fda4af" : "#ffffff";

      const faceMap = {
        "Retro LED": "face-retro", "Sci-Fi HUD": "face-scifi", Wide: "face-wide",
        "Editorial Serif": "face-editorial", Outline: "face-outline", Typewriter: "face-typewriter",
        "Thin Glass": "face-thin", Rounded: "face-rounded", "Bold Heavy": "face-bold",
      };
      const faceCls = faceMap[styleName] || "";
      const linesMap = wc.lines || {};
      const lCss = (k) => {
        const l = linesMap[k];
        if (!l) return "";
        const sh = l.shadow === "strong" ? "0 4px 18px rgba(0,0,0,0.85)" : l.shadow === "soft" ? "0 2px 10px rgba(0,0,0,0.5)" : "";
        return `font-family:${l.font || "inherit"};font-weight:${l.weight || "inherit"};font-style:${l.italic ? "italic" : "normal"};letter-spacing:${l.spacing ?? 0}em;${sh ? `text-shadow:${sh};` : ""}${l.color && l.color !== "inherit" ? `color:${l.color};` : ""}transform:translateX(${l.offset_x || 0}px) scale(${(l.size || 100) / 100});`;
      };

      let timeHtml = `<div class="wo-clock-time ${faceCls}" style="${lCss("time")}">${hh}:${mm}${ss}${showAmpm ? ` <span style="font-size:15px">${ampm}</span>` : ""}</div>`;
      if (styleName === "Stacked Vertical") timeHtml = `<div class="wo-clock-stacked" style="${lCss("time")}"><span>${hh}</span><span>${mm}</span></div>`;
      else if (styleName === "Flip Clock") timeHtml = `<div class="wo-clock-flip" style="${lCss("time")}"><span>${hh}</span><span>${mm}</span></div>`;
      else if (styleName === "Analog Minimal") {
        const minA = now.getMinutes() * 6;
        const hrA = (h12 + now.getMinutes() / 60) * 30;
        timeHtml = `<svg width="68" height="68" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="2"/><line x1="32" y1="32" x2="${32 + 14 * Math.sin((hrA * Math.PI) / 180)}" y2="${32 - 14 * Math.cos((hrA * Math.PI) / 180)}" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="32" y1="32" x2="${32 + 21 * Math.sin((minA * Math.PI) / 180)}" y2="${32 - 21 * Math.cos((minA * Math.PI) / 180)}" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
      }

      const dayEl = `<div class="wo-clock-day" style="${lCss("day")}">${dayText}</div>`;
      const dateEl = wc.show_date && wc.date_capsule === "off" ? `<div class="wo-clock-date" style="${lCss("date")}">${dateWithBat}</div>` : "";
      const timeEl = wc.show_time ? timeHtml : "";
      const parts = wc.line_order === "main_last" ? [dateEl, timeEl, dayEl] : wc.line_order === "main_middle" ? [dateEl, dayEl, timeEl] : [dayEl, dateEl, timeEl];

      el.innerHTML = `
        <div class="wo-clock-wrap align-${wc.alignment || "center"} ${wc.glow ? "has-glow" : ""} ${wc.clock_opacity === "transparent" ? "is-trans" : ""}" style="color:${colorHex};">
          ${wc.show_date && wc.date_capsule === "above" ? `<div class="wo-clock-capsule">${dateWithBat}</div>` : ""}
          ${parts.join("")}
          ${wc.show_date && wc.date_capsule === "below" ? `<div class="wo-clock-capsule">${dateWithBat}</div>` : ""}
        </div>`;
      break;
    }

    case "system": {
      const s = state.sysStats;
      const d = wc.design || "graphs";
      if (d === "one_ring") {
        el.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;"><span style="font-size:11px;color:var(--w-muted);">CPU</span>${svgRing(s.cpu_percent, "#38bdf8")}</div>`;
      } else if (d === "rings") {
        el.innerHTML = `<div style="display:flex;gap:10px;"><div style="text-align:center;">${svgRing(s.cpu_percent, "#38bdf8")}<small>CPU</small></div><div style="text-align:center;">${svgRing(s.gpu_percent, "#a78bfa")}<small>GPU</small></div><div style="text-align:center;">${svgRing(s.ram_percent, "#4ade80")}<small>RAM</small></div></div>`;
      } else if (d === "bars") {
        el.innerHTML = `
          <div class="wo-sys" style="width:215px;">
            <div class="wo-sys-row"><strong>System</strong><span style="font-size:10px;color:var(--w-muted);">Up ${s.uptime_mins} min</span></div>
            <div class="wo-sys-row"><span>CPU</span><span>${s.cpu_percent}%</span></div>
            <div class="wo-p-bar"><div class="wo-p-fill" style="width:${s.cpu_percent}%"></div></div>
            <div class="wo-sys-row"><span>RAM</span><span>${s.ram_used_gb.toFixed(1)} / ${s.ram_total_gb.toFixed(0)} GB</span></div>
            <div class="wo-p-bar"><div class="wo-p-fill" style="width:${s.ram_percent}%"></div></div>
            <div class="wo-sys-row" style="font-size:10.5px;"><span>↓ ${formatBytesSpeed(s.network_rx_bps)}</span><span>↑ ${formatBytesSpeed(s.network_tx_bps)}</span></div>
          </div>`;
      } else {
        el.innerHTML = `
          <div class="wo-sys" style="width:225px;">
            <div class="wo-sys-row"><strong>System</strong><span style="font-size:10px;color:var(--w-muted);">Up ${s.uptime_mins} min</span></div>
            <div class="wo-sys-row"><span>CPU</span><strong>${s.cpu_percent}%</strong></div>
            ${sparklineSvg(state.cpuHistory, "#38bdf8")}
            <div class="wo-sys-row"><span>GPU</span><strong>${s.gpu_percent}%</strong></div>
            ${sparklineSvg(state.gpuHistory, "#a78bfa")}
            <div class="wo-sys-row" style="font-size:11px;"><span>RAM ${s.ram_used_gb.toFixed(1)}/${s.ram_total_gb.toFixed(0)} GB</span><span>${s.ram_percent}%</span></div>
            <div class="wo-sys-row" style="font-size:10.5px;color:var(--w-muted);"><span>↓ ${formatBytesSpeed(s.network_rx_bps)}</span><span>↑ ${formatBytesSpeed(s.network_tx_bps)}</span></div>
          </div>`;
      }
      break;
    }

    case "forecast": {
      const w = state.weatherData;
      if (!w) {
        el.innerHTML = `<div class="wo-sys"><strong>Forecast</strong><div class="wo-stats-sub">No weather yet</div></div>`;
        break;
      }
      const d = wc.design || "hours";
      if (d === "now") {
        el.innerHTML = `<div style="text-align:center;min-width:95px;"><div style="font-size:28px;font-weight:800;">${Math.round(w.temperature_c)}°</div><div style="font-size:11px;color:var(--w-muted);">${w.condition}</div></div>`;
      } else if (d === "days") {
        el.innerHTML = `<div class="wo-sys" style="width:215px;"><div class="wo-sys-row"><strong>${w.city}</strong><strong>${Math.round(w.temperature_c)}°</strong></div>${(w.hourly || []).slice(0, 5).map((h) => `<div class="wo-sys-row" style="font-size:11px;"><span>${h.time_label}</span><span>${Math.round(h.temp_c)}°</span></div>`).join("")}</div>`;
      } else {
        el.innerHTML = `<div class="wo-sys" style="width:225px;"><div class="wo-sys-row"><strong>${w.city}</strong><strong>${Math.round(w.temperature_c)}° • ${w.condition}</strong></div><div style="display:flex;justify-content:space-between;gap:6px;margin-top:4px;">${(w.hourly || []).slice(0, 5).map((h) => `<div style="text-align:center;font-size:10.5px;"><div style="color:var(--w-muted);">${h.time_label}</div><strong>${Math.round(h.temp_c)}°</strong></div>`).join("")}</div></div>`;
      }
      break;
    }

    case "calendar": {
      const year = now.getFullYear();
      const month = now.getMonth();
      const today = now.getDate();
      const monthName = now.toLocaleDateString(undefined, { month: "long", year: "numeric" });
      const weekdayName = now.toLocaleDateString(undefined, { weekday: "long" });
      const monFirst = wc.week_starts === "monday";
      const headers = monFirst ? ["M", "T", "W", "T", "F", "S", "S"] : ["S", "M", "T", "W", "T", "F", "S"];

      if (wc.design === "today") {
        el.innerHTML = `<div style="text-align:center;min-width:110px;"><div style="font-size:11px;color:var(--w-muted);">${weekdayName}</div><div style="font-size:36px;font-weight:800;line-height:1.1;">${today}</div><div style="font-size:11px;color:var(--w-muted);">${monthName}</div></div>`;
      } else if (wc.design === "week") {
        const dow = monFirst ? (now.getDay() + 6) % 7 : now.getDay();
        const cells = Array.from({ length: 7 }, (_, i) => {
          const dt = new Date(year, month, today - dow + i);
          const isT = dt.getDate() === today && dt.getMonth() === month;
          return `<span class="wo-cal-day ${isT ? "today" : ""}">${dt.getDate()}</span>`;
        });
        el.innerHTML = `<div class="wo-cal" style="width:230px;"><div class="wo-sys-row" style="margin-bottom:6px;"><strong>${monthName}</strong><small>${weekdayName}</small></div><div class="wo-cal-grid">${headers.map((h) => `<span style="color:var(--w-muted);">${h}</span>`).join("")}${cells.join("")}</div></div>`;
      } else {
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const rawFirst = new Date(year, month, 1).getDay();
        const firstOffset = monFirst ? (rawFirst + 6) % 7 : rawFirst;
        const cells = Array(firstOffset).fill("<span></span>");
        for (let d = 1; d <= daysInMonth; d++) {
          cells.push(`<span class="wo-cal-day ${d === today ? "today" : ""}">${d}</span>`);
        }
        el.innerHTML = `<div class="wo-cal"><div class="wo-sys-row" style="margin-bottom:6px;"><strong>${monthName}</strong><small>${weekdayName}</small></div><div class="wo-cal-grid">${headers.map((h) => `<span style="color:var(--w-muted);">${h}</span>`).join("")}${cells.join("")}</div></div>`;
      }
      break;
    }

    case "notes": {
      const d = wc.design || "note_tasks";
      const tasks = Array.isArray(state.notes.checklist) ? state.notes.checklist : [];
      if (d === "sticky") {
        if (!el.querySelector("textarea")) {
          el.innerHTML = `<div class="wo-notes"><div class="wo-stats-sub">📝 Notes</div><textarea placeholder="Write a note...">${state.notes.text || ""}</textarea></div>`;
          el.querySelector("textarea")?.addEventListener("input", (e) => {
            state.notes.text = e.target.value;
            if (isTauri) invoke("save_widget_notes", { data: state.notes }).catch(() => {});
          });
        }
      } else {
        el.innerHTML = `
          <div class="wo-notes">
            <div class="wo-stats-sub">📝 Notes</div>
            ${d === "note_tasks" && state.notes.text ? `<div style="font-size:12px;margin-bottom:6px;">${state.notes.text}</div>` : ""}
            ${tasks.length ? tasks.map((t, i) => `<label style="display:flex;gap:6px;align-items:center;font-size:12px;margin:3px 0;cursor:pointer;"><input type="checkbox" data-nt="${i}" ${t.done ? "checked" : ""}/><span style="${t.done ? "text-decoration:line-through;opacity:0.6;" : ""}">${t.text}</span></label>`).join("") : `<div class="wo-stats-sub">No notes yet</div>`}
          </div>`;
        el.querySelectorAll("[data-nt]").forEach((cb) => {
          cb.addEventListener("change", () => {
            const idx = Number(cb.dataset.nt);
            if (tasks[idx]) {
              tasks[idx].done = cb.checked;
              if (isTauri) invoke("save_widget_notes", { data: state.notes }).catch(() => {});
              renderWidgetContent(id, el, wc);
            }
          });
        });
      }
      break;
    }

    case "timer": {
      const mm = String(Math.floor(state.timer.remainingSec / 60)).padStart(2, "0");
      const ss = String(state.timer.remainingSec % 60).padStart(2, "0");
      const pct = state.timer.totalSec > 0 ? Math.round((state.timer.remainingSec / state.timer.totalSec) * 100) : 0;
      if (wc.design === "ring") {
        el.innerHTML = `<div class="wo-timer" style="display:flex;flex-direction:column;align-items:center;gap:6px;">${svgRing(pct, "var(--w-accent)", `${mm}:${ss}`, 68)}<div class="wo-timer-btns"><button class="primary" data-t="toggle" type="button">${state.timer.running ? "Pause" : "Start"}</button><button data-t="reset" type="button">Reset</button></div></div>`;
      } else {
        el.innerHTML = `<div class="wo-timer"><div class="wo-sys-row"><span>⏱ Timer</span><span style="font-size:10.5px;color:var(--w-muted);">${wc.minutes || 5} min</span></div><div class="wo-timer-disp">${mm}:${ss}</div><div class="wo-p-bar" style="margin:6px 0;"><div class="wo-p-fill" style="width:${pct}%"></div></div><div class="wo-timer-btns"><button class="primary" data-t="toggle" type="button">${state.timer.running ? "Pause" : "Start"}</button><button data-t="reset" type="button">Reset</button></div></div>`;
      }
      el.querySelector('[data-t="toggle"]')?.addEventListener("click", () => toggleTimer(wc));
      el.querySelector('[data-t="reset"]')?.addEventListener("click", () => resetTimer(wc));
      break;
    }

    case "wireless_battery": {
      const wb = state.wireless;
      const list = [...(wb.devices || [])];
      if (wb.has_pc_battery) list.unshift({ name: "This PC", percent: wb.pc_percent, kind: "pc" });
      const batCol = (p) => (p <= 15 ? "#f87171" : p <= 30 ? "#fbbf24" : "#4ade80");
      if (wc.design === "rings") {
        el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">${list.length ? list.slice(0, 4).map((d) => `<div style="text-align:center;">${svgRing(d.percent, batCol(d.percent), `${d.percent}%`, 46)}<div style="font-size:10px;max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${d.name}</div></div>`).join("") : `<div class="wo-stats-sub" style="grid-column:span 2;">No wireless devices connected</div>`}</div>`;
      } else {
        el.innerHTML = `<div class="wo-sys" style="width:220px;"><div class="wo-sys-row"><strong>⚡ Batteries</strong><span style="font-size:10.5px;color:var(--w-muted);">${list.length} devices</span></div>${list.length ? list.map((d) => `<div class="wo-sys-row" style="font-size:11.5px;"><span style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${d.name}</span><strong style="color:${batCol(d.percent)};">${d.percent}%</strong></div>`).join("") : `<div class="wo-stats-sub">No wireless devices connected</div>`}</div>`;
      }
      break;
    }

    case "live_text": {
      const lines = renderLiveTextTemplate(wc.text);
      const fw = wc.weight === "bold" ? 800 : wc.weight === "regular" ? 400 : 600;
      const sh = wc.shadow ? "text-shadow:0 2px 12px rgba(0,0,0,0.6);" : "";
      el.innerHTML = `<div style="text-align:${wc.align || "left"};font-weight:${fw};font-size:15px;line-height:1.35;max-width:300px;${sh}">${lines.map((l) => `<div>${l}</div>`).join("")}</div>`;
      break;
    }

    case "app_launcher": {
      const apps = Array.isArray(wc.apps) ? wc.apps : [];
      const limit = Number(wc.design || 4);
      const cols = Number(wc.columns || 4);
      const visible = state.launcherExpanded ? apps : apps.slice(0, apps.length > limit ? limit - 1 : limit);
      const hasMore = !state.launcherExpanded && apps.length > limit;
      el.innerHTML = `
        <div style="min-width:160px;">
          ${wc.title ? `<div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">${wc.title}</div>` : ""}
          <div style="display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:6px;">
            ${visible.map((a, i) => `<button class="wo-app-btn" data-app="${i}" type="button" style="text-align:center;">${wc.names !== false ? a.name : a.name.slice(0, 2).toUpperCase()}</button>`).join("")}
            ${hasMore ? `<button class="wo-app-btn" id="woLauncherMore" type="button">+${apps.length - visible.length} More</button>` : ""}
          </div>
        </div>`;
      el.querySelectorAll("[data-app]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const app = apps[Number(btn.dataset.app)];
          if (app && isTauri) invoke("launch_desktop_app", { path: app.path }).catch(() => {});
        });
      });
      el.querySelector("#woLauncherMore")?.addEventListener("click", () => {
        state.launcherExpanded = true;
        renderWidgetContent(id, el, wc);
      });
      break;
    }
  }
}

function toggleTimer() {
  state.timer.running = !state.timer.running;
  if (state.timer.running && !state.timer.intervalId) {
    state.timer.intervalId = setInterval(() => {
      if (!state.timer.running) return;
      if (state.timer.remainingSec > 0) state.timer.remainingSec -= 1;
      else state.timer.running = false;
      renderAllWidgets();
    }, 1000);
  }
  renderAllWidgets();
}

function resetTimer(wc) {
  state.timer.running = false;
  const secs = Number(wc.minutes || 5) * 60;
  state.timer.totalSec = secs;
  state.timer.remainingSec = secs;
  renderAllWidgets();
}

function renderAllWidgets() {
  const visualIds = [
    "player", "lyrics", "visualizer", "listening_stats", "record_shelf",
    "clock", "system", "forecast", "calendar", "notes", "timer",
    "wireless_battery", "live_text", "app_launcher",
  ];
  for (const id of visualIds) {
    const wc = getWidgetConfig(state.config, id);
    if (wc.enabled || state.movingWidgetId === id) {
      const el = getOrCreateCard(id);
      if (el) {
        applyCardStyle(el, wc, state.movingWidgetId === id);
        renderWidgetContent(id, el, wc);
      }
    } else {
      removeCard(id);
    }
  }
  document.getElementById("woMoveBanner")?.classList.toggle("is-hidden", !state.movingWidgetId);
}

function resolveWeatherEffect(wc) {
  if (!wc.enabled) return "clear";
  if (wc.effect && wc.effect !== "weather") return wc.effect;
  const cond = String(state.weatherData?.condition || "").toLowerCase();
  if (cond.includes("snow")) return "snow";
  if (cond.includes("rain") || cond.includes("drizzle") || cond.includes("storm")) return "rain";
  return "clear";
}

function startWeatherCanvasLoop() {
  const canvas = document.getElementById("woWeatherCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const tick = () => {
    requestAnimationFrame(tick);
    const wc = getWidgetConfig(state.config, "weather");
    const eff = resolveWeatherEffect(wc);
    if (eff === "clear") {
      if (canvas.width > 0 && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const count = wc.amount === "heavy" ? 120 : wc.amount === "light" ? 30 : 70;
    while (weatherDrops.length < count) {
      weatherDrops.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.5 + Math.random() * 2.5,
        vy: eff === "rain" ? 8 + Math.random() * 6 : 1.0 + Math.random() * 1.4,
        vx: eff === "rain" ? -1.2 : (Math.random() - 0.5) * 0.8,
      });
    }
    weatherDrops.length = count;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(220, 235, 255, 0.42)";
    ctx.fillStyle = eff === "leaves" ? "rgba(251, 146, 60, 0.78)" : eff === "petals" ? "rgba(251, 207, 232, 0.8)" : "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 1.2;

    for (const d of weatherDrops) {
      d.x = (d.x + d.vx + w) % w;
      d.y += d.vy;
      if (d.y > h) {
        d.y = -12;
        d.x = Math.random() * w;
      }
      if (eff === "rain") {
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.vx * 1.5, d.y + 12);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
  requestAnimationFrame(tick);
}

async function init() {
  startWeatherCanvasLoop();
  document.getElementById("woMoveDoneBtn")?.addEventListener("click", () => {
    state.movingWidgetId = null;
    if (isTauri) invoke("stop_widget_move_mode").catch(() => {});
    renderAllWidgets();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.movingWidgetId) {
      state.movingWidgetId = null;
      if (isTauri) invoke("stop_widget_move_mode").catch(() => {});
      renderAllWidgets();
    }
  });

  if (isTauri) {
    try {
      const cfg = await invoke("get_config");
      if (cfg) state.config = { ...state.config, ...cfg };
      if (getWidgetConfig(state.config, "notes").enabled) {
        state.notes = await invoke("load_widget_notes");
      }
      if (getWidgetConfig(state.config, "listening_stats").enabled) {
        state.listeningStats = await invoke("get_listening_stats", { period: getWidgetConfig(state.config, "listening_stats").period || "week" });
      }
      if (getWidgetConfig(state.config, "wireless_battery").enabled) {
        state.wireless = await invoke("get_wireless_batteries", { onlyConnected: getWidgetConfig(state.config, "wireless_battery").only_connected });
      }
      state.power = await invoke("get_power_status");
      if (getWidgetConfig(state.config, "forecast").enabled || getWidgetConfig(state.config, "weather").enabled || getWidgetConfig(state.config, "live_text").enabled) {
        state.weatherData = await invoke("get_weather", { force: false }).catch(() => null);
      }
    } catch {}

    listen("listening-stats-updated", async () => {
      try {
        const p = getWidgetConfig(state.config, "listening_stats").period || "week";
        state.listeningStats = await invoke("get_listening_stats", { period: p });
        renderAllWidgets();
      } catch {}
    });

    listen("widget-notes-updated", (ev) => {
      if (ev.payload) {
        state.notes = ev.payload;
        if (getWidgetConfig(state.config, "notes").enabled) renderAllWidgets();
      }
    });

    listen("config-changed", async (ev) => {
      if (ev.payload) {
        const prevWb = Boolean(getWidgetConfig(state.config, "wireless_battery").enabled);
        const prevWbConn = Boolean(getWidgetConfig(state.config, "wireless_battery").only_connected);
        const prevNotes = Boolean(getWidgetConfig(state.config, "notes").enabled);
        state.config = { ...state.config, ...ev.payload };
        const visOn = Boolean(getWidgetConfig(state.config, "visualizer").enabled);
        invoke("set_audio_fft_active", { window: "widgets_overlay", active: visOn }).catch(() => {});
        const nowWb = Boolean(getWidgetConfig(state.config, "wireless_battery").enabled);
        const nowWbConn = Boolean(getWidgetConfig(state.config, "wireless_battery").only_connected);
        if (nowWb && (!prevWb || nowWbConn !== prevWbConn)) {
          invoke("get_wireless_batteries", { onlyConnected: nowWbConn }).then((wb) => {
            state.wireless = wb;
            renderAllWidgets();
          }).catch(() => {});
        }
        if (Boolean(getWidgetConfig(state.config, "notes").enabled) && !prevNotes) {
          invoke("load_widget_notes").then((n) => {
            state.notes = n;
            renderAllWidgets();
          }).catch(() => {});
        }
        renderAllWidgets();
      }
    });

    listen("media-state-changed", async (ev) => {
      if (ev.payload) {
        state.media = { ...state.media, ...ev.payload };
        const key = `${state.media.title || ""}||${state.media.artist || ""}`;
        if (state.media.is_active && key !== state.lyricsTrackKey) {
          state.lyricsTrackKey = key;
          try {
            state.lyrics = await invoke("fetch_lyrics", {
              trackName: state.media.title || "",
              artistName: state.media.artist || "",
            });
          } catch {}
        }
        renderAllWidgets();
      }
    });

    listen("audio-fft", (ev) => {
      if (ev.payload) {
        state.fft = ev.payload;
        if (getWidgetConfig(state.config, "visualizer").enabled) renderAllWidgets();
      }
    });

    listen("system-stats-updated", (ev) => {
      if (ev.payload) {
        state.sysStats = ev.payload;
        state.cpuHistory.push(ev.payload.cpu_percent || 0);
        state.cpuHistory.shift();
        state.gpuHistory.push(ev.payload.gpu_percent || 0);
        state.gpuHistory.shift();
        if (getWidgetConfig(state.config, "system").enabled || getWidgetConfig(state.config, "live_text").enabled) {
          renderAllWidgets();
        }
      }
    });

    listen("widgets-move-mode", (ev) => {
      state.movingWidgetId = ev.payload || null;
      renderAllWidgets();
    });
  }

  setInterval(() => {
    if (getWidgetConfig(state.config, "clock").enabled || getWidgetConfig(state.config, "live_text").enabled) {
      renderAllWidgets();
    }
  }, 1000);

  setInterval(async () => {
    if (!isTauri) return;
    if (getWidgetConfig(state.config, "wireless_battery").enabled) {
      try {
        state.wireless = await invoke("get_wireless_batteries", {
          onlyConnected: getWidgetConfig(state.config, "wireless_battery").only_connected,
        });
        renderAllWidgets();
      } catch {}
    }
  }, 30000);

  renderAllWidgets();
}

init();
