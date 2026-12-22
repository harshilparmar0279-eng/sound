import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

const STEP_SIZES = {
  1: [390, 236],
  2: [410, 268],
  3: [400, 252],
  4: [410, 326],
  5: [420, 434],
  6: [410, 372],
  7: [410, 384],
  8: [390, 214],
};

let currentStep = 1;
let configState = {
  preferred_player: "auto",
  general_look: "glass",
  desktop_clock_enabled: false,
  desktop_player_enabled: false,
  desktop_mouse_parallax: false,
  lock_screen: true,
  page_weather: true,
  beat_glow: false,
  keys_sound_enabled: false,
  open_at_login: true,
};

async function patchConfig(patch) {
  Object.assign(configState, patch);
  syncUiFromConfig();
  if (!isTauri) return;
  try {
    const updated = await invoke("save_island_settings", { patch });
    if (updated && typeof updated === "object") {
      configState = { ...configState, ...updated };
      syncUiFromConfig();
    }
  } catch (err) {
    console.error("Onboarding save failed:", err);
  }
}

async function goToStep(step) {
  currentStep = Math.max(1, Math.min(8, step));
  document.querySelectorAll(".onb-step").forEach((sec) => {
    sec.classList.toggle("active", Number(sec.dataset.step) === currentStep);
  });
  document.getElementById("onbCloseBtn")?.classList.toggle("is-hidden", currentStep === 1);

  if (currentStep === 1) {
    // Re-trigger hello stroke animation cleanly
    const path = document.querySelector(".onb-hello-path");
    if (path) {
      path.style.animation = "none";
      void path.getBoundingClientRect();
      path.style.animation = "";
    }
  }

  const [w, h] = STEP_SIZES[currentStep] || [400, 260];
  if (isTauri) {
    try {
      await invoke("resize_onboarding", { width: w, height: h });
    } catch {
      // Ignore outside Tauri
    }
  }
}

function syncUiFromConfig() {
  const shell = document.getElementById("onbShell");
  const isGlass = (configState.general_look || "glass") === "glass";
  shell?.classList.toggle("glass-on", isGlass);
  shell?.classList.toggle("glass-off", !isGlass);

  document.querySelectorAll("[data-glass]").forEach((btn) => {
    btn.classList.toggle("selected", (btn.dataset.glass === "on") === isGlass);
  });

  const pref = configState.preferred_player || "auto";
  document.querySelectorAll("[data-player]").forEach((card) => {
    if (!card.classList.contains("is-unavailable")) {
      card.classList.toggle("selected", card.dataset.player === pref);
    }
  });

  document.querySelectorAll("[data-onb-switch]").forEach((sw) => {
    const k = sw.dataset.onbSwitch;
    const on = Boolean(configState[k]);
    sw.classList.toggle("is-on", on);
    sw.setAttribute("aria-checked", String(on));
  });

  document.querySelectorAll("[data-extra]").forEach((pill) => {
    const k = pill.dataset.extra;
    pill.classList.toggle("is-on", Boolean(configState[k]));
  });

  document.getElementById("onbDpClock")?.classList.toggle("is-hidden", !configState.desktop_clock_enabled);
  document.getElementById("onbDpPlayer")?.classList.toggle("is-hidden", !configState.desktop_player_enabled);
}

function updateLiveClockPreview() {
  const now = new Date();
  const days = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const dayEl = document.getElementById("onbDpDay");
  const timeEl = document.getElementById("onbDpTime");
  if (dayEl) dayEl.textContent = days[now.getDay()];
  if (timeEl) {
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    timeEl.textContent = `${hh}:${mm}`;
  }
}

async function initPlayersAndWallpaper() {
  if (!isTauri) return;
  try {
    const players = await invoke("detect_installed_players");
    const spCard = document.getElementById("playerSpotifyCard");
    const spLabel = document.getElementById("playerSpotifyLabel");
    if (spCard && spLabel) {
      if (players?.spotify) {
        spCard.classList.remove("is-unavailable");
        spLabel.textContent = "Spotify";
      } else {
        spCard.classList.add("is-unavailable");
        spLabel.textContent = "Not installed";
      }
    }

    const thirdCard = document.getElementById("playerThirdCard");
    const thirdLabel = document.getElementById("playerThirdLabel");
    if (thirdCard && thirdLabel) {
      if (players?.apple_music) {
        thirdCard.classList.remove("is-unavailable");
        thirdCard.dataset.player = "apple";
        thirdLabel.textContent = "Apple Music";
      } else if (players?.youtube_music) {
        thirdCard.classList.remove("is-unavailable");
        thirdCard.dataset.player = "youtube";
        thirdLabel.textContent = "YouTube Music";
      } else {
        thirdCard.classList.add("is-unavailable");
        thirdLabel.textContent = "Not installed";
      }
    }
  } catch {
    // Keep default fallback
  }

  try {
    const wallData = await invoke("get_desktop_wallpaper");
    const wallEl = document.getElementById("onbDpWall");
    if (wallEl && wallData) {
      wallEl.style.backgroundImage = `url("${wallData}")`;
    }
  } catch {
    // Keep rich forest fallback
  }
}

async function completeOnboarding(openSettings) {
  if (isTauri) {
    try {
      await invoke("finish_onboarding", { openSettings });
    } catch (err) {
      console.error("Failed to finish onboarding:", err);
    }
  }
}

function setup() {
  updateLiveClockPreview();
  setInterval(updateLiveClockPreview, 15000);

  document.getElementById("step1Next")?.addEventListener("click", () => goToStep(2));
  document.getElementById("onbCloseBtn")?.addEventListener("click", () => completeOnboarding(false));
  document.getElementById("step8Done")?.addEventListener("click", () => completeOnboarding(false));
  document.getElementById("step8Settings")?.addEventListener("click", () => completeOnboarding(true));

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      goToStep(btn.dataset.nav === "next" ? currentStep + 1 : currentStep - 1);
    });
  });

  document.querySelectorAll("[data-player]").forEach((card) => {
    card.addEventListener("click", () => {
      if (card.classList.contains("is-unavailable")) return;
      patchConfig({ preferred_player: card.dataset.player });
    });
  });

  document.querySelectorAll("[data-glass]").forEach((btn) => {
    btn.addEventListener("click", () => {
      patchConfig({ general_look: btn.dataset.glass === "on" ? "glass" : "black" });
    });
  });

  document.getElementById("onbIslandStage")?.addEventListener("click", () => {
    document.getElementById("onbMiniIsland")?.classList.toggle("is-expanded");
  });

  document.querySelectorAll("[data-onb-switch]").forEach((sw) => {
    sw.addEventListener("click", () => {
      const k = sw.dataset.onbSwitch;
      patchConfig({ [k]: !configState[k] });
    });
  });

  document.querySelectorAll("[data-extra]").forEach((pill) => {
    pill.addEventListener("click", () => {
      const k = pill.dataset.extra;
      const next = !configState[k];
      if (k === "keys_sound_enabled") {
        patchConfig({ keys: next, keys_sound_enabled: next });
      } else {
        patchConfig({ [k]: next });
      }
    });
  });

  // Subtle mouse-parallax preview on Step 5
  const dpPreview = document.getElementById("onbDesktopPreview");
  const dpWall = document.getElementById("onbDpWall");
  dpPreview?.addEventListener("mousemove", (e) => {
    if (!dpWall || !configState.desktop_mouse_parallax) return;
    const rect = dpPreview.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
    const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 6;
    dpWall.style.transform = `translate3d(${(-dx).toFixed(1)}px, ${(-dy).toFixed(1)}px, 0) scale(1.06)`;
  });
  dpPreview?.addEventListener("mouseleave", () => {
    if (dpWall) dpWall.style.transform = "";
  });

  if (isTauri) {
    invoke("get_config")
      .then((cfg) => {
        if (cfg && typeof cfg === "object") {
          configState = { ...configState, ...cfg };
          syncUiFromConfig();
        }
      })
      .catch(() => {});

    listen("onboarding-reset", () => {
      goToStep(1);
    });

    listen("config-updated", (ev) => {
      if (ev?.payload && typeof ev.payload === "object") {
        configState = { ...configState, ...ev.payload };
        syncUiFromConfig();
      }
    });
  }

  initPlayersAndWallpaper();
  syncUiFromConfig();
}

setup();
