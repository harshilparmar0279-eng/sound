import { invoke } from "@tauri-apps/api/core";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

const PERF_MODES = ["best", "balanced", "light"];
const PERF_LABELS = {
  best: "Best",
  balanced: "Balanced",
  light: "Light",
};
const PERF_CAPTIONS = {
  best: "Every animation as smooth as it gets.",
  balanced:
    "Frames that wouldn't change aren't drawn again, memory is freed sooner, and live wallpapers draw fewer pixels.",
  light:
    "For slower PCs: the glow, lyrics and live wallpapers move at 30 frames a second, and this window takes a moment longer to open.",
};

const TOUR_STEPS = [
  {
    tab: "now-playing",
    title: "Now Playing",
    desc: "Control Spotify, Apple Music, or browser media live from the top card, and toggle Lock Screen, Beat Glow, Notch Island, and Desktop at a glance.",
  },
  {
    tab: "island",
    title: "Notch Island",
    desc: "Adds an interactive Dynamic Island at the top of your display with music controls, browser video scrub buttons, 6-hour weather, timer, notes, and system moments.",
  },
  {
    tab: "lock-screen",
    title: "Lock Screen",
    desc: "Full-screen music overlay triggered by shortcut or idle time. Click the cover once for full artwork, or twice for synced real-time lyrics.",
  },
  {
    tab: "desktop",
    title: "Desktop",
    desc: "Places a live Turntable, Vinyl Sleeve, Album Aura, Synced Lyrics, or audio-reactive Live Scene seamlessly behind your desktop icons.",
  },
  {
    tab: "lyrics",
    title: "Lyrics",
    desc: "Customize 5 live synced typography styles (Lines, Big Words, Lens, Stars, Terminal), backgrounds, colors, and keeps your screen awake while music plays.",
  },
  {
    tab: "sound",
    title: "Sound",
    desc: "Switch audio output & Bluetooth devices, adjust master volume and brightness, mix per-app volumes, or pin a floating Sound Card on your desktop.",
  },
  {
    tab: "beat-glow",
    title: "Beat Glow",
    desc: "Surrounds your screen edges with a click-through light aura (Rim, Edges, Corners, Sides) pulsing live to your music's album colors and beat.",
  },
];

let appStateRef = null;
let renderCallbackRef = null;
let navigateCallbackRef = null;

let recordingShortcut = false;
let tourIndex = 0;

function saveGeneralPatch(patch) {
  if (!appStateRef) return;
  appStateRef.config = { ...appStateRef.config, ...patch };
  if (renderCallbackRef) renderCallbackRef();

  if (isTauri) {
    invoke("save_island_settings", { patch }).catch((err) => {
      console.error("Failed to save General settings:", err);
    });
  }
}

export function applyAppTheme(cfg, media) {
  const look = cfg?.general_look || "black";
  document.documentElement.dataset.theme = look;

  const albumEl = document.getElementById("appThemeAlbumImg");
  if (albumEl) {
    if (look === "album" && media?.thumbnail_base64) {
      const src = media.thumbnail_base64.startsWith("data:")
        ? media.thumbnail_base64
        : `data:image/png;base64,${media.thumbnail_base64}`;
      albumEl.style.backgroundImage = `url("${src}")`;
    } else {
      albumEl.style.backgroundImage = "";
    }
  }
}

export function renderGeneralSettings(cfg, media) {
  if (!cfg) return;
  applyAppTheme(cfg, media);

  const look = cfg.general_look || "black";
  document.querySelectorAll("[data-gen-look]").forEach((card) => {
    card.classList.toggle("selected", card.dataset.genLook === look);
  });

  document.querySelectorAll("[data-gen-switch]").forEach((btn) => {
    const key = btn.dataset.genSwitch;
    const on = Boolean(cfg[key]);
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-checked", on ? "true" : "false");
  });

  const ssSubs = document.getElementById("genScreenSaverSubs");
  if (ssSubs) {
    ssSubs.classList.toggle("is-hidden", !cfg.screen_saver_enabled);
  }

  const ssMins = document.getElementById("genScreenSaverMinutes");
  if (ssMins) {
    ssMins.value = String(cfg.screen_saver_minutes ?? 5);
  }

  const perfMode = cfg.performance_mode || "best";
  const perfIdx = Math.max(0, PERF_MODES.indexOf(perfMode));
  const perfSlider = document.getElementById("genPerfSlider");
  const perfSub = document.getElementById("genPerfSub");
  const perfCaption = document.getElementById("genPerfCaption");
  if (perfSlider && document.activeElement !== perfSlider) {
    perfSlider.value = String(perfIdx);
  }
  if (perfSub) perfSub.textContent = PERF_LABELS[perfMode] || "Best";
  if (perfCaption) perfCaption.textContent = PERF_CAPTIONS[perfMode] || PERF_CAPTIONS.best;

  const hkBtn = document.getElementById("genMixerShortcutBtn");
  if (hkBtn && !recordingShortcut) {
    hkBtn.textContent = cfg.mixer_shortcut || "Win+Ctrl+Alt+M";
  }
}

function formatKeyCombo(e) {
  const mods = [];
  if (e.metaKey) mods.push("Win");
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");

  const code = e.code || "";
  const key = e.key || "";
  if (["Control", "Shift", "Alt", "Meta", "OS"].includes(key)) {
    return null;
  }

  let mainKey = key.length === 1 ? key.toUpperCase() : key;
  if (code.startsWith("Key")) mainKey = code.slice(3).toUpperCase();
  else if (code.startsWith("Digit")) mainKey = code.slice(5);
  else if (/^F\d{1,2}$/.test(code)) mainKey = code;
  else if (code === "Space") mainKey = "Space";

  if (!mods.length) return null;
  return `${mods.join("+")}+${mainKey}`;
}

function renderTourModal() {
  const modal = document.getElementById("appTourModal");
  if (!modal) return;
  const step = TOUR_STEPS[tourIndex] || TOUR_STEPS[0];
  document.getElementById("tourStepPill").textContent = `Step ${tourIndex + 1} of ${TOUR_STEPS.length}`;
  document.getElementById("tourTitle").textContent = step.title;
  document.getElementById("tourDesc").textContent = step.desc;

  const prevBtn = document.getElementById("tourPrevBtn");
  const nextBtn = document.getElementById("tourNextBtn");
  if (prevBtn) prevBtn.disabled = tourIndex === 0;
  if (nextBtn) nextBtn.textContent = tourIndex === TOUR_STEPS.length - 1 ? "Done" : "Next";

  if (navigateCallbackRef) {
    navigateCallbackRef(step.tab);
  }
}

function openTourModal() {
  tourIndex = 0;
  document.getElementById("appTourModal")?.classList.add("open");
  renderTourModal();
}

function closeTourModal() {
  document.getElementById("appTourModal")?.classList.remove("open");
}

export function setupGeneralSettings(appState, renderAllConfigUI, navigateToTab) {
  appStateRef = appState;
  renderCallbackRef = renderAllConfigUI;
  navigateCallbackRef = navigateToTab;

  // Look cards
  document.querySelectorAll("[data-gen-look]").forEach((card) => {
    card.addEventListener("click", () => {
      saveGeneralPatch({ general_look: card.dataset.genLook });
    });
  });

  // Toggle switches
  document.querySelectorAll("[data-gen-switch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.genSwitch;
      saveGeneralPatch({ [key]: !appState.config[key] });
    });
  });

  // Start After dropdown
  document.getElementById("genScreenSaverMinutes")?.addEventListener("change", (e) => {
    saveGeneralPatch({ screen_saver_minutes: Number(e.target.value) });
  });

  // Performance 3-stop discrete slider
  const perfSlider = document.getElementById("genPerfSlider");
  perfSlider?.addEventListener("input", () => {
    const idx = Math.max(0, Math.min(2, Number(perfSlider.value)));
    saveGeneralPatch({ performance_mode: PERF_MODES[idx] });
  });

  // Hotkey recorder for Mixer Shortcut
  const hkBtn = document.getElementById("genMixerShortcutBtn");
  const stopRecording = () => {
    recordingShortcut = false;
    hkBtn?.classList.remove("recording");
    if (hkBtn) hkBtn.textContent = appState.config.mixer_shortcut || "Win+Ctrl+Alt+M";
  };

  hkBtn?.addEventListener("click", () => {
    recordingShortcut = true;
    hkBtn.classList.add("recording");
    hkBtn.textContent = "Press shortcut... (Esc cancels)";
  });

  window.addEventListener("keydown", (e) => {
    if (!recordingShortcut) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      stopRecording();
      return;
    }
    const combo = formatKeyCombo(e);
    if (!combo) return;
    recordingShortcut = false;
    hkBtn?.classList.remove("recording");
    saveGeneralPatch({ mixer_shortcut: combo });
  });

  // Tour modal / First-Run Onboarding relaunch ("How to Use")
  document.getElementById("genTourBtn")?.addEventListener("click", async () => {
    if (isTauri) {
      try {
        await invoke("open_onboarding");
        return;
      } catch (err) {
        console.error("Failed to open onboarding:", err);
      }
    }
    openTourModal();
  });
  document.getElementById("tourSkipBtn")?.addEventListener("click", closeTourModal);
  document.getElementById("tourPrevBtn")?.addEventListener("click", () => {
    if (tourIndex > 0) {
      tourIndex -= 1;
      renderTourModal();
    }
  });
  document.getElementById("tourNextBtn")?.addEventListener("click", () => {
    if (tourIndex < TOUR_STEPS.length - 1) {
      tourIndex += 1;
      renderTourModal();
    } else {
      closeTourModal();
    }
  });

  // Clean Quit button
  document.getElementById("genQuitBtn")?.addEventListener("click", () => {
    if (isTauri) {
      invoke("quit_app").catch(console.error);
    } else {
      window.close();
    }
  });
}
