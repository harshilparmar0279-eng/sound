import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

let cfg = {
  beat_glow: false,
  beat_glow_style: "rim",
  beat_glow_thickness: 50,
  beat_glow_brightness: 75,
  beat_glow_motion: "to_the_beat",
  beat_glow_color_mode: "album",
  beat_glow_color1: "#f472b6",
  beat_glow_color2: "#60a5fa",
  beat_glow_on_lockscreen: true,
  performance_mode: "best",
};

let lastDrawAt = 0;

let fft = { bass: 0, mid: 0, high: 0 };
let runtimeActive = false;
let isFlashing = false;
let flashStartAt = 0;

let albumColors = [
  { r: 244, g: 114, b: 182 },
  { r: 96, g: 165, b: 250 },
];
let curC1 = { r: 244, g: 114, b: 182 };
let curC2 = { r: 96, g: 165, b: 250 };
let lastThumbKey = "";

let smoothBeat = 0;
let rafId = null;

function hexToRgb(hex) {
  const clean = String(hex || "#ffffff").replace("#", "");
  if (clean.length !== 6) return { r: 244, g: 114, b: 182 };
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

function rgba(c, a) {
  return `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

function extractVibrantPairFromThumb(dataUrl) {
  if (!dataUrl || dataUrl === lastThumbKey) return;
  lastThumbKey = dataUrl;

  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = 24;
      c.height = 24;
      const g = c.getContext("2d");
      if (!g) return;
      g.drawImage(img, 0, 0, 24, 24);
      const data = g.getImageData(0, 0, 24, 24).data;

      const buckets = [];
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const gr = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, gr, b);
        const min = Math.min(r, gr, b);
        const sat = max === 0 ? 0 : (max - min) / max;
        const lum = (r + gr + b) / 3;
        if (lum < 22 || lum > 245) continue;
        const score = sat * 2.2 + (lum > 60 && lum < 210 ? 0.6 : 0.15);
        buckets.push({ r, g: gr, b, score });
      }

      if (!buckets.length) return;
      buckets.sort((a, b) => b.score - a.score);
      const first = buckets[0];
      let second = buckets[Math.min(buckets.length - 1, 1)];
      let bestDist = 0;
      for (let i = 1; i < Math.min(buckets.length, 48); i++) {
        const cand = buckets[i];
        const dist =
          Math.abs(cand.r - first.r) +
          Math.abs(cand.g - first.g) +
          Math.abs(cand.b - first.b);
        if (dist > 85 && dist > bestDist) {
          bestDist = dist;
          second = cand;
        }
      }
      albumColors = [
        { r: first.r, g: first.g, b: first.b },
        { r: second.r, g: second.g, b: second.b },
      ];
    } catch {
      // Ignore image decode failures
    }
  };
  img.src = dataUrl;
}

function resizeCanvas() {
  const canvas = document.getElementById("beatGlowCanvas");
  if (!canvas) return;
  const mode = cfg.performance_mode || "best";
  const resScale = mode === "light" ? 0.5 : mode === "balanced" ? 0.75 : Math.min(window.devicePixelRatio || 1, 1.25);
  const w = Math.max(1, Math.floor(window.innerWidth * resScale));
  const h = Math.max(1, Math.floor(window.innerHeight * resScale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function drawFrame(now) {
  if (!runtimeActive) {
    rafId = null;
    return;
  }

  const mode = cfg.performance_mode || "best";
  if (mode === "light" && now - lastDrawAt < 32) {
    rafId = requestAnimationFrame(drawFrame);
    return;
  }
  lastDrawAt = now;

  const canvas = document.getElementById("beatGlowCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  resizeCanvas();
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const targetColors =
    cfg.beat_glow_color_mode === "custom"
      ? [hexToRgb(cfg.beat_glow_color1), hexToRgb(cfg.beat_glow_color2)]
      : albumColors;

  curC1.r += (targetColors[0].r - curC1.r) * 0.08;
  curC1.g += (targetColors[0].g - curC1.g) * 0.08;
  curC1.b += (targetColors[0].b - curC1.b) * 0.08;
  curC2.r += (targetColors[1].r - curC2.r) * 0.08;
  curC2.g += (targetColors[1].g - curC2.g) * 0.08;
  curC2.b += (targetColors[1].b - curC2.b) * 0.08;

  const rawEnergy = Math.min(1, (fft.bass || 0) * 1.15 + (fft.mid || 0) * 0.45);
  smoothBeat += (rawEnergy - smoothBeat) * (rawEnergy > smoothBeat ? 0.34 : 0.11);

  const t = now * 0.001;
  let motionBoost = 0;
  if (isFlashing) {
    const elapsed = (now - flashStartAt) / 1000;
    const wave = Math.sin(Math.min(1, elapsed / 1.05) * Math.PI);
    motionBoost = 0.65 * wave;
  } else if (cfg.beat_glow_motion === "steady") {
    motionBoost = 0.14 + 0.08 * Math.sin(t * 1.35);
  } else {
    motionBoost = 0.08 + smoothBeat * 0.92;
  }

  const thickNorm = Math.max(0.1, Math.min(1, (cfg.beat_glow_thickness ?? 50) / 100));
  const brightNorm = Math.max(0.1, Math.min(1, (cfg.beat_glow_brightness ?? 75) / 100));
  const alpha = Math.min(1, brightNorm * (0.42 + motionBoost * 0.62));
  const spreadScale = 0.72 + motionBoost * 0.55;

  const style = cfg.beat_glow_style || "rim";

  if (style === "rim") {
    const strokeW = Math.max(3, (4 + thickNorm * 22) * spreadScale);
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, rgba(curC1, alpha));
    grad.addColorStop(0.5, rgba(curC2, alpha));
    grad.addColorStop(1, rgba(curC1, alpha));

    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = strokeW;
    ctx.shadowColor = rgba(curC1, alpha * 0.85);
    ctx.shadowBlur = 14 + thickNorm * 28;
    const pad = strokeW * 0.5;
    ctx.strokeRect(pad, pad, w - strokeW, h - strokeW);
    ctx.restore();
  } else if (style === "edges") {
    const band = Math.max(24, (28 + thickNorm * 140) * spreadScale);

    // Top
    const topG = ctx.createLinearGradient(0, 0, 0, band);
    topG.addColorStop(0, rgba(curC1, alpha * 0.95));
    topG.addColorStop(1, rgba(curC1, 0));
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, w, band);

    // Bottom
    const botG = ctx.createLinearGradient(0, h, 0, h - band);
    botG.addColorStop(0, rgba(curC2, alpha * 0.95));
    botG.addColorStop(1, rgba(curC2, 0));
    ctx.fillStyle = botG;
    ctx.fillRect(0, h - band, w, band);

    // Left
    const leftG = ctx.createLinearGradient(0, 0, band, 0);
    leftG.addColorStop(0, rgba(curC2, alpha * 0.9));
    leftG.addColorStop(1, rgba(curC2, 0));
    ctx.fillStyle = leftG;
    ctx.fillRect(0, 0, band, h);

    // Right
    const rightG = ctx.createLinearGradient(w, 0, w - band, 0);
    rightG.addColorStop(0, rgba(curC1, alpha * 0.9));
    rightG.addColorStop(1, rgba(curC1, 0));
    ctx.fillStyle = rightG;
    ctx.fillRect(w - band, 0, band, h);
  } else if (style === "corners") {
    const radius = Math.max(140, (160 + thickNorm * 420) * spreadScale);
    const corners = [
      { x: 0, y: 0, c: curC1 },
      { x: w, y: 0, c: curC2 },
      { x: 0, y: h, c: curC2 },
      { x: w, y: h, c: curC1 },
    ];
    for (const pt of corners) {
      const rg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, radius);
      rg.addColorStop(0, rgba(pt.c, Math.min(1, alpha * 1.05)));
      rg.addColorStop(0.55, rgba(pt.c, alpha * 0.35));
      rg.addColorStop(1, rgba(pt.c, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (style === "sides") {
    const sideW = Math.max(28, (30 + thickNorm * 165) * spreadScale);

    const leftG = ctx.createLinearGradient(0, 0, sideW, 0);
    leftG.addColorStop(0, rgba(curC1, alpha));
    leftG.addColorStop(0.45, rgba(curC2, alpha * 0.45));
    leftG.addColorStop(1, rgba(curC2, 0));
    ctx.fillStyle = leftG;
    ctx.fillRect(0, h * 0.06, sideW, h * 0.88);

    const rightG = ctx.createLinearGradient(w, 0, w - sideW, 0);
    rightG.addColorStop(0, rgba(curC2, alpha));
    rightG.addColorStop(0.45, rgba(curC1, alpha * 0.45));
    rightG.addColorStop(1, rgba(curC1, 0));
    ctx.fillStyle = rightG;
    ctx.fillRect(w - sideW, h * 0.06, sideW, h * 0.88);
  }

  rafId = requestAnimationFrame(drawFrame);
}

function setLoopActive(active, flashing) {
  runtimeActive = active;
  isFlashing = Boolean(flashing);
  if (flashing) flashStartAt = performance.now();

  const canvas = document.getElementById("beatGlowCanvas");
  if (canvas) {
    canvas.classList.toggle("visible", active);
  }

  if (active && rafId == null) {
    rafId = requestAnimationFrame(drawFrame);
  } else if (!active && rafId != null) {
    cancelAnimationFrame(rafId);
    rafId = null;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  try {
    const [loadedCfg, media] = await Promise.all([
      invoke("get_config"),
      invoke("get_media_state"),
    ]);
    if (loadedCfg) cfg = { ...cfg, ...loadedCfg };
    if (media?.thumbnail_base64) {
      extractVibrantPairFromThumb(media.thumbnail_base64);
    }
  } catch (err) {
    console.error("Beat Glow init error:", err);
  }

  await listen("config-changed", (event) => {
    if (event.payload) {
      cfg = { ...cfg, ...event.payload };
    }
  });

  await listen("media-state-changed", (event) => {
    if (event.payload?.thumbnail_base64) {
      extractVibrantPairFromThumb(event.payload.thumbnail_base64);
    }
  });

  await listen("audio-fft", (event) => {
    if (event.payload) {
      fft = event.payload;
    }
  });

  await listen("beat-glow-runtime", (event) => {
    if (event.payload) {
      setLoopActive(Boolean(event.payload.active), Boolean(event.payload.flashing));
    }
  });
});
