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
let prevFrameNow = 0;
let snakePhase = 0;
const edgeDust = [];
const cornerGlitter = [];

function hslToRgb(hDeg, sPct = 95, lPct = 62) {
  const h = ((hDeg % 360) + 360) % 360 / 360;
  const s = sPct / 100;
  const l = lPct / 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return {
    r: Math.round(hue2rgb(h + 1 / 3) * 255),
    g: Math.round(hue2rgb(h) * 255),
    b: Math.round(hue2rgb(h - 1 / 3) * 255),
  };
}

function mixRgb(a, b, t) {
  const u = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * u,
    g: a.g + (b.g - a.g) * u,
    b: a.b + (b.b - a.b) * u,
  };
}

function cycleColorAt(phase, t) {
  if (cfg.beat_glow_color_mode === "rainbow") {
    return hslToRgb(phase * 360 + t * 68, 96, 62);
  }
  const wave = 0.5 + 0.5 * Math.sin((phase * Math.PI * 2) + t * 1.4);
  const rainbowTint = hslToRgb(phase * 360 + t * 48, 90, 64);
  const baseMix = mixRgb(curC1, curC2, wave);
  return mixRgb(baseMix, rainbowTint, 0.28);
}

function pointOnPerimeter(u, w, h, inset) {
  const iw = Math.max(10, w - inset * 2);
  const ih = Math.max(10, h - inset * 2);
  const perim = 2 * (iw + ih);
  const d = (((u % 1) + 1) % 1) * perim;
  if (d <= iw) {
    return { x: inset + d, y: inset, nx: 0, ny: 1 };
  }
  if (d <= iw + ih) {
    return { x: w - inset, y: inset + (d - iw), nx: -1, ny: 0 };
  }
  if (d <= 2 * iw + ih) {
    return { x: w - inset - (d - iw - ih), y: h - inset, nx: 0, ny: -1 };
  }
  return { x: inset, y: h - inset - (d - 2 * iw - ih), nx: 1, ny: 0 };
}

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
  const dt = prevFrameNow ? Math.min(0.05, Math.max(0.004, (now - prevFrameNow) * 0.001)) : 0.016;
  prevFrameNow = now;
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
  const alpha = Math.min(1, brightNorm * (0.46 + motionBoost * 0.56));
  const spreadScale = 0.72 + motionBoost * 0.55;

  const style = cfg.beat_glow_style || "rim";
  snakePhase = (snakePhase + dt * (0.12 + motionBoost * 0.26)) % 1;

  if (style === "rim") {
    // Smooth meteoroid / shooting-star ray gliding cleanly along the border (no squiggle)
    const baseStroke = Math.max(3, (4 + thickNorm * 16) * (0.78 + motionBoost * 0.42));
    const inset = baseStroke * 0.75 + 4;
    const rayCount = 2;
    const tailLen = 0.36;
    const steps = 42;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let sIdx = 0; sIdx < rayCount; sIdx++) {
      const head = (snakePhase + sIdx * 0.5) % 1;
      for (let i = 0; i < steps; i++) {
        const f0 = i / steps;
        const f1 = (i + 1) / steps;
        const u0 = head - (1 - f0) * tailLen;
        const u1 = head - (1 - f1) * tailLen;

        const p0 = pointOnPerimeter(u0, w, h, inset);
        const p1 = pointOnPerimeter(u1, w, h, inset);

        const segAlpha = alpha * Math.pow(f1, 2.0);
        const segW = Math.max(1.2, baseStroke * (0.14 + 0.92 * f1));
        const col = cycleColorAt(f1 * 0.8 + sIdx * 0.35, t);

        ctx.strokeStyle = rgba(col, segAlpha);
        ctx.lineWidth = segW;
        ctx.shadowColor = rgba(col, segAlpha * 0.85);
        ctx.shadowBlur = f1 > 0.65 ? 16 + thickNorm * 24 : 6 + thickNorm * 10;

        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }

      // Bright meteoroid head flare
      const hp = pointOnPerimeter(head, w, h, inset);
      const headCol = cycleColorAt(0.85 + sIdx * 0.35, t);
      const flareR = baseStroke * 2.8;
      const headGrad = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, flareR);
      headGrad.addColorStop(0, rgba({ r: 255, g: 255, b: 255 }, Math.min(1, alpha * 0.95)));
      headGrad.addColorStop(0.32, rgba(headCol, alpha * 0.78));
      headGrad.addColorStop(1, rgba(headCol, 0));
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, flareR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (style === "edges") {
    // Back-and-forth sweeping edge rays with squiggly glow + dust-throwing sparks
    const band = Math.max(24, (28 + thickNorm * 120) * spreadScale);
    const sweepX = 0.5 + 0.44 * Math.sin(t * (1.5 + motionBoost * 1.1));
    const sweepY = 0.5 + 0.44 * Math.cos(t * (1.35 + motionBoost * 1.0));
    const cTop = cycleColorAt(sweepX, t);
    const cBot = cycleColorAt(1 - sweepX, t + 0.5);
    const cLeft = cycleColorAt(sweepY + 0.25, t);
    const cRight = cycleColorAt(1 - sweepY + 0.75, t + 0.3);

    // Sweeping highlight pools along all 4 edges
    const drawEdgeSweep = (gx, gy, r, col) => {
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
      g.addColorStop(0, rgba(col, Math.min(1, alpha * 0.95)));
      g.addColorStop(0.45, rgba(col, alpha * 0.38));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    const sweepR = Math.max(w, h) * (0.28 + thickNorm * 0.16) * (0.85 + motionBoost * 0.35);
    drawEdgeSweep(sweepX * w, 0, sweepR, cTop);
    drawEdgeSweep((1 - sweepX) * w, h, sweepR, cBot);
    drawEdgeSweep(0, sweepY * h, sweepR, cLeft);
    drawEdgeSweep(w, (1 - sweepY) * h, sweepR, cRight);

    // Spawn dust particles from active sweep heads on beats
    const spawnProb = 0.35 + motionBoost * 0.65;
    if (edgeDust.length < 44 && Math.random() < spawnProb) {
      const edgeIdx = Math.floor(Math.random() * 4);
      let px = 0;
      let py = 0;
      let vx = 0;
      let vy = 0;
      if (edgeIdx === 0) {
        px = sweepX * w + (Math.random() - 0.5) * 90;
        py = 4;
        vx = (Math.random() - 0.5) * 45;
        vy = 28 + Math.random() * 85 * (0.5 + motionBoost);
      } else if (edgeIdx === 1) {
        px = (1 - sweepX) * w + (Math.random() - 0.5) * 90;
        py = h - 4;
        vx = (Math.random() - 0.5) * 45;
        vy = -(28 + Math.random() * 85 * (0.5 + motionBoost));
      } else if (edgeIdx === 2) {
        px = 4;
        py = sweepY * h + (Math.random() - 0.5) * 90;
        vx = 28 + Math.random() * 85 * (0.5 + motionBoost);
        vy = (Math.random() - 0.5) * 45;
      } else {
        px = w - 4;
        py = (1 - sweepY) * h + (Math.random() - 0.5) * 90;
        vx = -(28 + Math.random() * 85 * (0.5 + motionBoost));
        vy = (Math.random() - 0.5) * 45;
      }
      edgeDust.push({
        x: px,
        y: py,
        vx,
        vy,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.65,
        size: 1.8 + Math.random() * (2.5 + thickNorm * 3),
        phase: Math.random(),
      });
    }

    for (let i = edgeDust.length - 1; i >= 0; i--) {
      const p = edgeDust[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        edgeDust.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt + Math.sin(t * 7 + p.phase * 10) * 14 * dt;
      p.y += p.vy * dt + Math.cos(t * 7 + p.phase * 10) * 14 * dt;
      const lifeFade = 1 - p.life / p.maxLife;
      const col = cycleColorAt(p.phase, t);
      ctx.fillStyle = rgba(col, alpha * lifeFade * 0.9);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * lifeFade, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft squiggly edge sheen
    const edgeRibbon = ctx.createLinearGradient(0, 0, w, 0);
    edgeRibbon.addColorStop(0, rgba(cLeft, alpha * 0.4));
    edgeRibbon.addColorStop(0.5, rgba(cTop, alpha * 0.55));
    edgeRibbon.addColorStop(1, rgba(cRight, alpha * 0.4));
    ctx.fillStyle = edgeRibbon;
    ctx.fillRect(0, 0, w, band * 0.14);
  } else if (style === "corners") {
    // Soft high-density corner glows + firecracker meteoroids + twinkling glitter dust (zero hard circles)
    const baseRadius = Math.max(160, (180 + thickNorm * 380) * (0.76 + motionBoost * 0.42));
    const bassE = Math.min(1, (fft.bass || 0) * 1.25);
    const midE = Math.min(1, (fft.mid || 0) * 1.25);
    const highE = Math.min(1, (fft.high || 0) * 1.35);

    const corners = [
      { x: 0, y: 0, dx: 1, dy: 1, phase: 0.0, drum: Math.max(bassE, Math.abs(Math.sin(t * 4.4))) },
      { x: w, y: 0, dx: -1, dy: 1, phase: 0.25, drum: Math.max(midE, Math.abs(Math.sin(t * 4.4 + 1.55))) },
      { x: w, y: h, dx: -1, dy: -1, phase: 0.5, drum: Math.max(bassE * 0.8 + highE * 0.4, Math.abs(Math.sin(t * 4.4 + 3.1))) },
      { x: 0, y: h, dx: 1, dy: -1, phase: 0.75, drum: Math.max(highE, Math.abs(Math.sin(t * 4.4 + 4.65))) },
    ];

    for (const pt of corners) {
      const pulse = cfg.beat_glow_motion === "steady"
        ? 0.45 + 0.25 * Math.sin(t * 2.0 + pt.phase * 6)
        : 0.3 + 0.7 * pt.drum;
      const r = baseRadius * (0.72 + pulse * 0.46);
      const col = cycleColorAt(pt.phase, t);

      // Ultra-soft feathered radial corner glow (dense near the edges, smooth falloff to 0)
      const rg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
      rg.addColorStop(0, rgba(col, Math.min(1, alpha * (0.85 + pulse * 0.2))));
      rg.addColorStop(0.28, rgba(col, alpha * 0.52 * (0.6 + pulse * 0.4)));
      rg.addColorStop(0.62, rgba(col, alpha * 0.16 * (0.5 + pulse * 0.5)));
      rg.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);

      // Shooting-star / firecracker meteoroid launching from corner along edge-hugging arc
      const meteorCycle = (t * (0.75 + motionBoost * 0.75) + pt.phase * 2.1) % 1;
      const meteorLen = r * 0.85;
      const headDist = meteorCycle * meteorLen;
      const tailDist = Math.max(0, (meteorCycle - 0.32) * meteorLen);

      const angleBase = Math.atan2(pt.dy, pt.dx);
      const sway = Math.sin(t * 2.3 + pt.phase * 8) * 0.32;
      const a1 = angleBase + sway;
      const hx = pt.x + Math.cos(a1) * headDist;
      const hy = pt.y + Math.sin(a1) * headDist;
      const tx = pt.x + Math.cos(a1) * tailDist;
      const ty = pt.y + Math.sin(a1) * tailDist;

      const headFade = Math.sin(meteorCycle * Math.PI);
      const mCol = cycleColorAt(pt.phase + meteorCycle * 0.35, t);
      const tailGrad = ctx.createLinearGradient(tx, ty, hx, hy);
      tailGrad.addColorStop(0, rgba(mCol, 0));
      tailGrad.addColorStop(0.55, rgba(mCol, alpha * 0.45 * headFade));
      tailGrad.addColorStop(1, rgba({ r: 255, g: 255, b: 255 }, Math.min(1, alpha * 0.92 * headFade)));

      ctx.save();
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = Math.max(2.5, (3 + thickNorm * 8) * headFade);
      ctx.lineCap = "round";
      ctx.shadowColor = rgba(mCol, alpha * 0.75 * headFade);
      ctx.shadowBlur = 12 + thickNorm * 16;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      // Soft meteoroid head halo
      const mhR = (10 + thickNorm * 18) * headFade;
      if (mhR > 1) {
        const mhGrad = ctx.createRadialGradient(hx, hy, 0, hx, hy, mhR);
        mhGrad.addColorStop(0, rgba({ r: 255, g: 255, b: 255 }, alpha * 0.88 * headFade));
        mhGrad.addColorStop(0.4, rgba(mCol, alpha * 0.55 * headFade));
        mhGrad.addColorStop(1, rgba(mCol, 0));
        ctx.fillStyle = mhGrad;
        ctx.beginPath();
        ctx.arc(hx, hy, mhR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Dense twinkling glitter / dust particles drifting out from the 4 corners
    const spawnChance = 0.55 + motionBoost * 0.45;
    if (cornerGlitter.length < 72 && Math.random() < spawnChance) {
      const c = corners[Math.floor(Math.random() * corners.length)];
      const spreadAngle = Math.atan2(c.dy, c.dx) + (Math.random() - 0.5) * 1.15;
      const spd = 45 + Math.random() * (110 + motionBoost * 140);
      cornerGlitter.push({
        x: c.x + c.dx * (Math.random() * 28),
        y: c.y + c.dy * (Math.random() * 28),
        vx: Math.cos(spreadAngle) * spd,
        vy: Math.sin(spreadAngle) * spd,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.9,
        size: 1.4 + Math.random() * (2.2 + thickNorm * 2.4),
        phase: Math.random(),
        twinkle: 10 + Math.random() * 14,
      });
    }

    for (let i = cornerGlitter.length - 1; i >= 0; i--) {
      const g = cornerGlitter[i];
      g.life += dt;
      if (g.life >= g.maxLife) {
        cornerGlitter.splice(i, 1);
        continue;
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= 0.985;
      g.vy *= 0.985;

      const lifeRatio = 1 - g.life / g.maxLife;
      const sparkle = 0.45 + 0.55 * Math.sin(t * g.twinkle + g.phase * 20);
      const ga = alpha * lifeRatio * sparkle;
      const gCol = cycleColorAt(g.phase, t);

      const gg = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.size * 2.2);
      gg.addColorStop(0, rgba({ r: 255, g: 255, b: 255 }, Math.min(1, ga * 1.1)));
      gg.addColorStop(0.45, rgba(gCol, ga * 0.8));
      gg.addColorStop(1, rgba(gCol, 0));
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.size * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === "sides") {
    // Vertical bulging bars moving upward and downward along both left & right sides
    const maxBulgeW = Math.max(36, (38 + thickNorm * 165) * spreadScale);
    const segments = 48;

    const drawBulgingSide = (isRight, sidePhase) => {
      const centerFrac = 0.5 + 0.35 * Math.sin(t * (1.8 + motionBoost * 1.4) + sidePhase);
      const bulgeSigma = 0.16 + thickNorm * 0.08;

      ctx.save();
      ctx.beginPath();
      if (isRight) {
        ctx.moveTo(w, 0);
      } else {
        ctx.moveTo(0, 0);
      }

      for (let i = 0; i <= segments; i++) {
        const fy = i / segments;
        const y = fy * h;
        const dist = (fy - centerFrac) / bulgeSigma;
        const gauss = Math.exp(-dist * dist);
        const squiggle = 0.12 * Math.sin(fy * 16 - t * 6.5 + sidePhase);
        const edgeFade = Math.sin(fy * Math.PI);
        const widthAtY = maxBulgeW * (0.14 + gauss * (0.72 + motionBoost * 0.45) + squiggle) * edgeFade;
        const px = isRight ? w - Math.max(4, widthAtY) : Math.max(4, widthAtY);
        ctx.lineTo(px, y);
      }

      if (isRight) {
        ctx.lineTo(w, h);
      } else {
        ctx.lineTo(0, h);
      }
      ctx.closePath();

      const vGrad = ctx.createLinearGradient(0, 0, 0, h);
      vGrad.addColorStop(0, rgba(cycleColorAt(0.0 + sidePhase * 0.1, t), 0));
      vGrad.addColorStop(Math.max(0.08, centerFrac - 0.25), rgba(cycleColorAt(0.25 + sidePhase * 0.1, t), alpha * 0.55));
      vGrad.addColorStop(Math.min(0.92, Math.max(0.08, centerFrac)), rgba(cycleColorAt(0.55 + sidePhase * 0.1, t), Math.min(1, alpha * 0.98)));
      vGrad.addColorStop(Math.min(0.92, centerFrac + 0.25), rgba(cycleColorAt(0.85 + sidePhase * 0.1, t), alpha * 0.55));
      vGrad.addColorStop(1, rgba(cycleColorAt(1.0 + sidePhase * 0.1, t), 0));

      ctx.shadowColor = rgba(cycleColorAt(0.5 + sidePhase * 0.1, t), alpha * 0.8);
      ctx.shadowBlur = 16 + thickNorm * 24;
      ctx.fillStyle = vGrad;
      ctx.fill();
      ctx.restore();
    };

    drawBulgingSide(false, 0);
    drawBulgingSide(true, Math.PI * 0.85);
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
