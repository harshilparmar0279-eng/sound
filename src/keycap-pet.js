import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow, PhysicalPosition } from "@tauri-apps/api/window";

const CHARACTERS = {
  michael: { bg: "#27272a", side: "#18181b", top: "#323238", face: "#f4f4f5" },
  mochi: { bg: "#e7e2d8", side: "#bfb8ab", top: "#f4efe6", face: "#1c1917" },
  basil: { bg: "#b5c7ad", side: "#8ca183", top: "#c9d9c2", face: "#1c1917" },
  luna: { bg: "#c8b8e8", side: "#9e8bc7", top: "#d9ccf2", face: "#1c1917" },
  penny: { bg: "#e6b394", side: "#bf8869", top: "#f1c8af", face: "#1c1917" },
  finn: { bg: "#2c5584", side: "#1e3d61", top: "#386ba6", face: "#f4f4f5" },
};

let squishTimer = null;
let recordGlowTimer = null;
let blinkInterval = null;

function applyCharacterTheme(charId) {
  const c = CHARACTERS[charId] || CHARACTERS.mochi;
  const cap = document.getElementById("petCap");
  if (!cap) return;
  cap.style.setProperty("--cap-bg", c.bg);
  cap.style.setProperty("--cap-side", c.side);
  cap.style.setProperty("--cap-top", c.top);
  cap.style.setProperty("--cap-face", c.face);
}

function triggerSquish(isDown) {
  const cap = document.getElementById("petCap");
  const face = document.getElementById("petFace");
  if (!cap || !face) return;

  if (isDown) {
    if (squishTimer) clearTimeout(squishTimer);
    cap.classList.add("squished");
    face.classList.add("happy");
    squishTimer = setTimeout(() => {
      cap.classList.remove("squished");
      face.classList.remove("happy");
    }, 115);
  } else {
    cap.classList.remove("squished");
    face.classList.remove("happy");
  }
}

function updateWpmDisplay(wpm, isRecord) {
  const pill = document.getElementById("petWpmPill");
  if (!pill) return;
  pill.textContent = wpm > 0 ? `${wpm} WPM` : "— WPM";

  if (isRecord) {
    pill.classList.add("record");
    if (recordGlowTimer) clearTimeout(recordGlowTimer);
    recordGlowTimer = setTimeout(() => {
      pill.classList.remove("record");
    }, 1800);
  }
}

function startIdleBlink() {
  if (blinkInterval) clearInterval(blinkInterval);
  blinkInterval = setInterval(() => {
    const face = document.getElementById("petFace");
    if (!face || face.classList.contains("happy")) return;
    face.classList.add("blink");
    setTimeout(() => {
      face.classList.remove("blink");
    }, 130);
  }, 3600);
}

document.addEventListener("DOMContentLoaded", async () => {
  const win = getCurrentWindow();
  const stage = document.getElementById("petStage");

  try {
    const cfg = await invoke("get_config");
    if (cfg?.pet_character) {
      applyCharacterTheme(cfg.pet_character);
    }
  } catch (err) {
    console.error("Failed reading pet config:", err);
  }

  startIdleBlink();

  // Drag anywhere without stealing keyboard focus from active apps
  let dragging = false;
  let startScreenX = 0;
  let startScreenY = 0;
  let startWinX = 0;
  let startWinY = 0;

  stage?.addEventListener("mousedown", async (e) => {
    if (e.button !== 0) return;
    dragging = true;
    stage.classList.add("dragging");
    const dpr = window.devicePixelRatio || 1;
    startScreenX = e.screenX * dpr;
    startScreenY = e.screenY * dpr;
    try {
      const pos = await win.outerPosition();
      startWinX = pos.x;
      startWinY = pos.y;
    } catch {
      dragging = false;
    }
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    const dpr = window.devicePixelRatio || 1;
    const dx = Math.round(e.screenX * dpr - startScreenX);
    const dy = Math.round(e.screenY * dpr - startScreenY);
    const scrW = (window.screen.width || 1920) * dpr;
    const scrH = (window.screen.height || 1080) * dpr;
    const nextX = Math.max(8, Math.min(scrW - 104, startWinX + dx));
    const nextY = Math.max(8, Math.min(scrH - 120, startWinY + dy));
    win.setPosition(new PhysicalPosition(nextX, nextY)).catch(() => {});
  });

  window.addEventListener("mouseup", async () => {
    if (!dragging) return;
    dragging = false;
    stage?.classList.remove("dragging");
    try {
      const pos = await win.outerPosition();
      const dpr = window.devicePixelRatio || 1;
      const scrW = (window.screen.width || 1920) * dpr;
      const scrH = (window.screen.height || 1080) * dpr;
      const xPct = Math.max(0, Math.min(96, (pos.x / scrW) * 100));
      const yPct = Math.max(0, Math.min(94, (pos.y / scrH) * 100));
      await invoke("update_keycap_pet_position", { xPct, yPct });
    } catch (err) {
      console.error("Failed persisting keycap pet position:", err);
    }
  });

  await listen("config-changed", (event) => {
    if (event.payload?.pet_character) {
      applyCharacterTheme(event.payload.pet_character);
    }
  });

  await listen("key-activity", (event) => {
    const p = event.payload;
    if (!p) return;
    if (p.kind === "down") {
      triggerSquish(true);
    } else if (p.kind === "up") {
      triggerSquish(false);
    }
    updateWpmDisplay(p.wpm || 0, Boolean(p.is_record));
  });
});
