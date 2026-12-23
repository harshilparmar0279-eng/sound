// Dreamy Halation-Glow Justified Block + Exact Hand-Drawn Starry Sky renderer ("Bloom" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_BLOOM_RAW = [
  { time_ms: 0, end_ms: 950, text: "meri" },
  { time_ms: 950, end_ms: 2100, text: "zindagi" },
  { time_ms: 2100, end_ms: 3300, text: "hai tu" },
  // > 0.9s pause triggers glowing ▪ ▪ ▪ pause dots
  { time_ms: 4800, end_ms: 5800, text: "aankhon" },
  { time_ms: 5800, end_ms: 6900, text: "ki nami" },
  { time_ms: 6900, end_ms: 8200, text: "hai tu" },
  { time_ms: 8550, end_ms: 9550, text: "sab hai" },
  { time_ms: 9550, end_ms: 10750, text: "par kami" },
  { time_ms: 10750, end_ms: 12150, text: "hai tu" },
];

export const SAMPLE_BLOOM_DURATION_MS = 13000;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildWordsForLine(line, nextLineStartMs) {
  if (line.words && line.words.length > 0) return line.words;
  const tokens = String(line.text || "").split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const start = Number(line.time_ms) || 0;
  const rawEnd = Number(line.end_ms) || (nextLineStartMs ? Math.min(start + 3200, nextLineStartMs - 60) : start + 2400);
  const rawDur = Math.max(260, rawEnd - start);
  const minDur = tokens.length * 220;
  const maxDur = tokens.length * 750;
  const dur = Math.max(minDur, Math.min(maxDur, rawDur));
  const end = start + dur;
  const totalWeight = tokens.reduce((acc, w) => acc + Math.max(1, w.length) + 1, 0) || 1;
  let acc = 0;
  return tokens.map((w, idx) => {
    const start_ms = start + Math.round((dur * acc) / totalWeight);
    acc += Math.max(1, w.length) + 1;
    const w_end = idx + 1 === tokens.length ? end : start + Math.round((dur * acc) / totalWeight);
    return { word: w, start_ms, end_ms: Math.max(start_ms + 140, w_end) };
  });
}

function buildStanzas(lines) {
  const shortRows = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const nextStart = i + 1 < lines.length ? Number(lines[i + 1].time_ms) || 0 : 0;
    const words = buildWordsForLine(l, nextStart);
    if (!words.length) continue;

    if (words.length <= 2) {
      const startMs = Number(l.time_ms) || words[0].start_ms || 0;
      const endMs = Math.max(startMs + 320, words[words.length - 1].end_ms || Number(l.end_ms) || startMs + 2200);
      shortRows.push({ text: words.map((w) => w.word).join(" "), words, startMs, endMs });
    } else {
      for (let w = 0; w < words.length; w += 2) {
        const chunk = words.slice(w, w + 2);
        const startMs = chunk[0].start_ms;
        const endMs = Math.max(startMs + 260, chunk[chunk.length - 1].end_ms);
        shortRows.push({
          text: chunk.map((c) => c.word).join(" "),
          words: chunk,
          startMs,
          endMs,
        });
      }
    }
  }

  const stanzas = [];
  let cur = [];
  for (let i = 0; i < shortRows.length; i++) {
    const row = shortRows[i];
    const prevEnd = cur.length ? cur[cur.length - 1].endMs : row.startMs;
    const gap = row.startMs - prevEnd;
    if (cur.length > 0 && (gap > 900 || cur.length >= 3)) {
      stanzas.push({
        lines: cur,
        startMs: cur[0].startMs,
        endMs: cur[cur.length - 1].endMs,
      });
      cur = [];
    }
    cur.push(row);
  }
  if (cur.length) {
    stanzas.push({
      lines: cur,
      startMs: cur[0].startMs,
      endMs: cur[cur.length - 1].endMs,
    });
  }
  return stanzas;
}

function parseHexToRgb(hex) {
  const clean = String(hex || "").trim().replace("#", "");
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 255,
      g: parseInt(clean.slice(2, 4), 16) || 232,
      b: parseInt(clean.slice(4, 6), 16) || 61,
    };
  }
  return { r: 255, g: 232, b: 61 };
}

function hash01(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// EXACT FIXED STAR COMPOSITION FROM star.mp4 (positions & relative scales never move)
const EXACT_STARS = [
  // 1. Large rough 5-point star in upper-left corner, partially outside frame
  { kind: 5, nx: 0.04, ny: 0.04, r: 0.17, rot: -0.22, speed: 0.9, phase: 0.2, seed: 11 },
  // 2. Main hand-drawn blue star slightly left of upper-center (45% H, 28% V)
  { kind: 5, nx: 0.45, ny: 0.28, r: 0.145, rot: -0.14, speed: 1.1, phase: 1.5, seed: 23 },
  // 3. Tiny partially visible star near top-center
  { kind: 4, nx: 0.42, ny: 0.015, r: 0.032, rot: 0.1, speed: 1.4, phase: 2.1, seed: 37 },
  // 4. Four-point blue star near upper-right corner
  { kind: 4, nx: 0.86, ny: 0.08, r: 0.072, rot: 0.05, speed: 1.25, phase: 3.4, seed: 41 },
  // 5. Small partially cropped star along right edge
  { kind: 5, nx: 0.99, ny: 0.41, r: 0.068, rot: 0.35, speed: 1.05, phase: 4.2, seed: 53 },
  // 6. Tiny four-point star around left-middle area
  { kind: 4, nx: 0.02, ny: 0.56, r: 0.038, rot: -0.08, speed: 1.55, phase: 0.9, seed: 67 },
  // 7. Small four-point blue star around center-right area
  { kind: 4, nx: 0.72, ny: 0.66, r: 0.055, rot: 0.12, speed: 1.35, phase: 2.7, seed: 79 },
  // 8. Large rough hand-drawn star in lower-right corner, partially cropped
  { kind: 5, nx: 0.94, ny: 0.81, r: 0.2, rot: 0.18, speed: 0.85, phase: 5.1, seed: 83 },
  // 9. Large rough blue star near lower-left area, partially cropped
  { kind: 5, nx: 0.24, ny: 0.93, r: 0.135, rot: 0.28, speed: 0.95, phase: 1.8, seed: 97 },
  // 10. Tiny partially visible star on left-lower edge
  { kind: 4, nx: 0.03, ny: 0.86, r: 0.035, rot: 0.2, speed: 1.6, phase: 3.9, seed: 103 },
  // 11-15. Subtle outer-sky 4-point diamond stars for smooth rotating word-sync blinks
  { kind: 4, nx: 0.26, ny: 0.12, r: 0.026, rot: 0.05, speed: 1.3, phase: 0.7, seed: 117 },
  { kind: 4, nx: 0.68, ny: 0.17, r: 0.028, rot: -0.06, speed: 1.15, phase: 2.3, seed: 131 },
  { kind: 4, nx: 0.17, ny: 0.42, r: 0.024, rot: 0.1, speed: 1.45, phase: 4.5, seed: 149 },
  { kind: 4, nx: 0.88, ny: 0.31, r: 0.025, rot: -0.1, speed: 1.2, phase: 1.2, seed: 163 },
  { kind: 4, nx: 0.56, ny: 0.88, r: 0.027, rot: 0.08, speed: 1.38, phase: 3.1, seed: 179 },
];

// Subtle scattered blue dust particles (fixed base positions with micro brightness shimmer)
const DUST_PARTICLES = Array.from({ length: 42 }, (_, i) => ({
  nx: hash01(i * 17 + 5),
  ny: hash01(i * 29 + 9),
  r: 0.6 + hash01(i * 13 + 3) * 1.1,
  phase: i * 0.73,
  speed: 0.7 + (i % 5) * 0.22,
}));

function createCrayonStarSprite(star, radiusPx, isWhiteBg, isTransparentBg) {
  const pad = Math.ceil(radiusPx * 0.35);
  const size = Math.ceil((radiusPx + pad) * 2);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const seed = star.seed;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(star.rot);

  // Build irregular hand-drawn vertices
  const pts = [];
  if (star.kind === 5) {
    const innerR = radiusPx * 0.48;
    for (let p = 0; p < 10; p++) {
      const ang = (p * Math.PI) / 5 - Math.PI / 2;
      const jR = 1 + (hash01(seed * 7 + p * 13) - 0.5) * 0.19;
      const jA = (hash01(seed * 11 + p * 17) - 0.5) * 0.14;
      const rad = (p % 2 === 0 ? radiusPx : innerR) * jR;
      pts.push({ x: Math.cos(ang + jA) * rad, y: Math.sin(ang + jA) * rad });
    }
  } else {
    // Irregular 4-point concave diamond star
    const innerR = radiusPx * 0.28;
    for (let p = 0; p < 8; p++) {
      const ang = (p * Math.PI) / 4 - Math.PI / 2;
      const jR = 1 + (hash01(seed * 13 + p * 19) - 0.5) * 0.16;
      const jA = (hash01(seed * 5 + p * 23) - 0.5) * 0.1;
      const rad = (p % 2 === 0 ? radiusPx : innerR) * jR;
      pts.push({ x: Math.cos(ang + jA) * rad, y: Math.sin(ang + jA) * rad });
    }
  }

  const tracePath = (ox = 0, oy = 0, sc = 1) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const mx1 = ((prev.x + curr.x) * 0.5) * sc + ox;
      const my1 = ((prev.y + curr.y) * 0.5) * sc + oy;
      const mx2 = ((curr.x + next.x) * 0.5) * sc + ox;
      const my2 = ((curr.y + next.y) * 0.5) * sc + oy;
      if (i === 0) ctx.moveTo(mx1, my1);
      ctx.quadraticCurveTo(curr.x * sc + ox, curr.y * sc + oy, mx2, my2);
    }
    ctx.closePath();
  };

  if (isTransparentBg) {
    tracePath();
    ctx.strokeStyle = "#7799D3";
    ctx.lineWidth = Math.max(1.2, radiusPx * 0.08);
    ctx.globalAlpha = 0.32;
    ctx.stroke();
    ctx.restore();
    return c;
  }

  // 1) Base cobalt-blue interior (#17428E -> #102C68)
  tracePath();
  ctx.fillStyle = isWhiteBg ? "rgba(59, 130, 246, 0.32)" : "#17428E";
  ctx.fill();

  // 2) Rough crayon / colored-pencil mottled interior shading
  ctx.save();
  ctx.clip();
  const dabCount = Math.max(24, Math.round(radiusPx * 1.4));
  for (let d = 0; d < dabCount; d++) {
    const dx = (hash01(seed * 31 + d * 7) - 0.5) * radiusPx * 1.85;
    const dy = (hash01(seed * 37 + d * 11) - 0.5) * radiusPx * 1.85;
    const dr = Math.max(1.5, radiusPx * (0.08 + hash01(seed + d * 3) * 0.22));
    ctx.fillStyle =
      d % 3 === 0
        ? isWhiteBg
          ? "rgba(37, 99, 235, 0.2)"
          : "rgba(16, 44, 104, 0.55)"
        : d % 3 === 1
        ? "rgba(40, 92, 180, 0.28)"
        : "rgba(119, 153, 211, 0.14)";
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crayon paper grain hatch strokes inside
  ctx.strokeStyle = isWhiteBg ? "rgba(30, 64, 175, 0.15)" : "rgba(12, 28, 72, 0.42)";
  ctx.lineWidth = Math.max(0.7, radiusPx * 0.03);
  for (let h = 0; h < 18; h++) {
    const hx = (hash01(seed * 41 + h * 13) - 0.5) * radiusPx * 1.6;
    const hy = (hash01(seed * 43 + h * 19) - 0.5) * radiusPx * 1.6;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + (hash01(h + seed) - 0.5) * radiusPx * 0.55, hy + (hash01(h * 2 + seed) - 0.5) * radiusPx * 0.55);
    ctx.stroke();
  }
  ctx.restore();

  // 3) Rough uneven scribbled colored-pencil / chalk borders (#7799D3 + #B2C9F2)
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Soft outer pencil glow
  tracePath(0, 0, 1.01);
  ctx.strokeStyle = "rgba(119, 153, 211, 0.45)";
  ctx.lineWidth = Math.max(1.5, radiusPx * 0.11);
  ctx.stroke();

  // Scribbled segmented chalky outline passes (some parts slightly incomplete/uneven)
  for (let pass = 0; pass < 3; pass++) {
    const ox = (hash01(seed + pass * 19) - 0.5) * radiusPx * 0.05;
    const oy = (hash01(seed + pass * 29) - 0.5) * radiusPx * 0.05;
    ctx.strokeStyle = pass === 2 ? "rgba(178, 201, 242, 0.78)" : "rgba(119, 153, 211, 0.72)";
    ctx.lineWidth = Math.max(0.8, radiusPx * (pass === 2 ? 0.045 : 0.065));
    ctx.setLineDash([radiusPx * 0.35, radiusPx * 0.08, radiusPx * 0.22, radiusPx * 0.06]);
    ctx.lineDashOffset = pass * radiusPx * 0.17;
    tracePath(ox, oy, 1 + (pass - 1) * 0.015);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Tiny chalky highlight flecks along the border
  const speckCount = Math.max(16, Math.round(radiusPx * 0.9));
  for (let s = 0; s < speckCount; s++) {
    const idx = Math.floor(hash01(seed * 53 + s * 7) * pts.length);
    const pA = pts[idx];
    const pB = pts[(idx + 1) % pts.length];
    const t = hash01(seed * 59 + s * 11);
    const sx = pA.x + (pB.x - pA.x) * t + (hash01(s * 3) - 0.5) * radiusPx * 0.1;
    const sy = pA.y + (pB.y - pA.y) * t + (hash01(s * 5) - 0.5) * radiusPx * 0.1;
    ctx.fillStyle = s % 2 === 0 ? "rgba(178, 201, 242, 0.75)" : "rgba(119, 153, 211, 0.65)";
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(0.6, radiusPx * 0.025), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return c;
}

export class BloomEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.stanzas = [];
    this.lastLinesRef = null;
    this.rootEl = null;
    this.canvas = null;
    this.ctx = null;
    this.fgHost = null;
    this.blockEl = null;
    this.dotsEl = null;
    this.svgBlurEl = null;
    this.resizeObs = null;
    this.canvasDims = { w: 0, h: 0 };
    this.starSprites = [];
    this.spriteCacheKey = "";
    this.renderedMode = "";
    this.renderedStanzaIdx = -1;
    this.lastActiveRows = -1;
    this.lastTotalRevealed = 0;
    this.lastStyleSig = "";
    this.lastFrameMs = 0;
    this.lastGlobalBlinkAt = -9999;
    this.lastDotBlinkAt = -9999;
    this.blinkCursor4 = 0;
    this.blinkCursor5 = 0;
    this.starStates = EXACT_STARS.map(() => ({
      blinkPulse: 0,
      targetPulse: 0,
      lastTriggeredAt: -9999,
      riseUntil: 0,
    }));
    this.smearEnergy = 0;
    this.nextScratchAt = 0;
    this.scratchUntil = 0;
    this.scratchSeed = 0;
    this.filterId = `le-bloom-smear-${Math.random().toString(36).slice(2, 8)}`;
  }

  reset() {
    if (this.resizeObs) {
      this.resizeObs.disconnect();
      this.resizeObs = null;
    }
    this.lastLinesRef = null;
    this.stanzas = [];
    this.rootEl = null;
    this.canvas = null;
    this.ctx = null;
    this.fgHost = null;
    this.blockEl = null;
    this.dotsEl = null;
    this.svgBlurEl = null;
    this.canvasDims = { w: 0, h: 0 };
    this.starSprites = [];
    this.spriteCacheKey = "";
    this.renderedMode = "";
    this.renderedStanzaIdx = -1;
    this.lastActiveRows = -1;
    this.lastTotalRevealed = 0;
    this.lastStyleSig = "";
    this.lastFrameMs = 0;
    this.lastGlobalBlinkAt = -9999;
    this.lastDotBlinkAt = -9999;
    this.starStates.forEach((st) => {
      st.blinkPulse = 0;
      st.targetPulse = 0;
      st.lastTriggeredAt = -9999;
      st.riseUntil = 0;
    });
    this.smearEnergy = 0;
  }

  triggerStarBlink(intensity = 1.0, nowMs = performance.now(), { count4 = 4, count5 = 1 } = {}) {
    if (nowMs - this.lastGlobalBlinkAt < 180) return;
    this.lastGlobalBlinkAt = nowMs;

    const total = EXACT_STARS.length;
    const clampedIntensity = Math.max(0.2, Math.min(1.0, intensity));

    // Select 3-5 four-point diamond stars whose 650ms cooldown has elapsed
    let picked4 = 0;
    for (let step = 0; step < total && picked4 < count4; step++) {
      const idx = (this.blinkCursor4 + step) % total;
      if (EXACT_STARS[idx].kind !== 4) continue;
      const st = this.starStates[idx];
      if (nowMs - st.lastTriggeredAt > 650) {
        st.lastTriggeredAt = nowMs;
        st.riseUntil = nowMs + 110;
        st.targetPulse = clampedIntensity;
        picked4 += 1;
        this.blinkCursor4 = (idx + 1) % total;
      }
    }

    // Select 1-2 chunky hand-drawn 5-point stars whose 650ms cooldown has elapsed
    let picked5 = 0;
    for (let step = 0; step < total && picked5 < count5; step++) {
      const idx = (this.blinkCursor5 + step) % total;
      if (EXACT_STARS[idx].kind !== 5) continue;
      const st = this.starStates[idx];
      if (nowMs - st.lastTriggeredAt > 650) {
        st.lastTriggeredAt = nowMs;
        st.riseUntil = nowMs + 110;
        st.targetPulse = clampedIntensity;
        picked5 += 1;
        this.blinkCursor5 = (idx + 1) % total;
      }
    }
  }

  syncCanvasSize(rect, perfMode = "best") {
    if (!this.canvas || !this.ctx || !rect) return null;
    const maxDpr = perfMode === "light" ? 1 : perfMode === "balanced" ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(160, Math.round(rect.width));
    const h = Math.max(90, Math.round(rect.height));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.canvasDims = { w, h };
    return this.canvasDims;
  }

  ensureStarSprites(w, h, isWhiteBg, isTransparentBg) {
    const minDim = Math.min(w, h);
    const key = `${Math.round(minDim)}|${isWhiteBg ? 1 : 0}|${isTransparentBg ? 1 : 0}`;
    if (key === this.spriteCacheKey && this.starSprites.length === EXACT_STARS.length) return;
    this.spriteCacheKey = key;
    this.starSprites = EXACT_STARS.map((st) =>
      createCrayonStarSprite(st, Math.max(8, minDim * st.r), isWhiteBg, isTransparentBg)
    );
  }

  ensureDom(stageRect, perfMode) {
    if (!this.rootEl || !this.contentEl.contains(this.rootEl)) {
      if (this.resizeObs) {
        this.resizeObs.disconnect();
        this.resizeObs = null;
      }
      this.contentEl.innerHTML = `
        <div class="le-bloom-stage ${this.isPreview ? "is-preview" : ""}">
          <svg class="le-bloom-svg-defs" width="0" height="0" aria-hidden="true">
            <defs>
              <filter id="${this.filterId}" x="-15%" y="-35%" width="130%" height="170%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="0 0" />
              </filter>
            </defs>
          </svg>
          <canvas class="le-bloom-sky"></canvas>
          <div class="le-bloom-fg"></div>
        </div>
      `;
      this.rootEl = this.contentEl.querySelector(".le-bloom-stage");
      this.canvas = this.contentEl.querySelector(".le-bloom-sky");
      this.ctx = this.canvas?.getContext("2d") || null;
      this.fgHost = this.contentEl.querySelector(".le-bloom-fg");
      this.svgBlurEl = this.contentEl.querySelector(`#${this.filterId} feGaussianBlur`);
      this.renderedMode = "";
      this.renderedStanzaIdx = -1;
      this.blockEl = null;
      this.dotsEl = null;

      if (typeof ResizeObserver !== "undefined" && this.rootEl) {
        this.resizeObs = new ResizeObserver((entries) => {
          for (const entry of entries) {
            if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
              this.syncCanvasSize(entry.contentRect, perfMode);
            }
          }
        });
        this.resizeObs.observe(this.rootEl);
      }
    }
    if (!this.canvas || !this.ctx || !this.rootEl) return null;
    const rect = this.rootEl.getBoundingClientRect();
    const useRect = rect.width > 0 && rect.height > 0 ? rect : stageRect;
    return this.syncCanvasSize(useRect, perfMode);
  }

  renderSky(dims, nowMs, dt, bg, perfMode) {
    const ctx = this.ctx;
    const { w, h } = dims;
    const isWhiteBg = bg === "white";
    const isTransparentBg = bg === "cover" || bg === "live";
    const tSec = nowMs * 0.001;
    const minDim = Math.min(w, h);

    ctx.clearRect(0, 0, w, h);

    // Layer 1: Clean dark midnight-blue background (#03051D) — NO galaxy gradient
    if (!isTransparentBg) {
      ctx.fillStyle = isWhiteBg ? "#eef4ff" : "#03051D";
      ctx.fillRect(0, 0, w, h);
    }

    // Layer 2: Tiny scattered blue dust particles (subtle shimmer, fixed composition)
    if (!isTransparentBg) {
      for (let i = 0; i < DUST_PARTICLES.length; i++) {
        const dp = DUST_PARTICLES[i];
        const alpha = 0.08 + 0.16 * (0.5 + 0.5 * Math.sin(tSec * dp.speed + dp.phase));
        ctx.fillStyle = isWhiteBg
          ? `rgba(59, 130, 246, ${alpha.toFixed(2)})`
          : `rgba(119, 153, 211, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(dp.nx * w, dp.ny * h, dp.r * (this.isPreview ? 0.6 : 1), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Layer 3 & 4: Fixed hand-drawn textured blue stars with ambient twinkle + lyric-synced medium blink
    this.ensureStarSprites(w, h, isWhiteBg, isTransparentBg);
    const riseRate = 1 - Math.exp(-22 * dt);
    const decayRate = 1 - Math.exp(-6.5 * dt);

    for (let i = 0; i < EXACT_STARS.length; i++) {
      const st = EXACT_STARS[i];
      const state = this.starStates[i];
      const sprite = this.starSprites[i];
      if (!sprite || !state) continue;

      // Smooth 420ms medium blink curve: fast soft rise (0..110ms) -> dreamy exponential decay
      if (nowMs < state.riseUntil) {
        state.blinkPulse += (state.targetPulse - state.blinkPulse) * riseRate;
      } else {
        state.blinkPulse += (0 - state.blinkPulse) * decayRate;
      }
      const pulse = state.blinkPulse;

      // Gentle ambient baseline (0.35 <-> 0.65) boosted smoothly to 1.0 on word blink
      const wave = 0.5 + 0.5 * Math.sin(tSec * st.speed + st.phase);
      const baseAlpha = isTransparentBg ? 0.22 + wave * 0.18 : 0.35 + wave * 0.3;
      const alpha = Math.min(1.0, baseAlpha + pulse * (1.0 - baseAlpha));
      const scale = 1.0 + pulse * (st.kind === 4 ? 0.28 : 0.12);

      const cx = st.nx * w;
      const cy = st.ny * h;
      const sw = sprite.width * scale;
      const sh = sprite.height * scale;

      ctx.save();
      // Soft icy-white/pale-blue halo boost (+45% outer glow) during lyric blink
      if (pulse > 0.04 && perfMode !== "light") {
        const haloR = Math.max(10, minDim * st.r * (st.kind === 4 ? 1.85 : 1.45));
        const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
        halo.addColorStop(0, `rgba(178, 201, 242, ${(0.34 * pulse).toFixed(3)})`);
        halo.addColorStop(0.55, `rgba(119, 153, 211, ${(0.16 * pulse).toFixed(3)})`);
        halo.addColorStop(1, "rgba(119, 153, 211, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, cx - sw * 0.5, cy - sh * 0.5, sw, sh);
      ctx.restore();
    }

    // Subtle 16mm vintage film scratches flickering briefly
    if (!isTransparentBg && perfMode !== "light") {
      if (nowMs > this.nextScratchAt) {
        this.scratchUntil = nowMs + 130;
        this.nextScratchAt = nowMs + 2400 + hash01(nowMs) * 2800;
        this.scratchSeed = Math.floor(nowMs);
      }
      if (nowMs < this.scratchUntil) {
        const scratchFrame = Math.floor(nowMs / 83);
        ctx.save();
        ctx.strokeStyle = isWhiteBg ? "rgba(30, 58, 138, 0.12)" : "rgba(255, 250, 220, 0.16)";
        ctx.lineWidth = this.isPreview ? 0.6 : 0.9;
        for (let i = 0; i < 2; i++) {
          const x = hash01(this.scratchSeed + scratchFrame * 7 + i * 31) * w;
          const y0 = hash01(this.scratchSeed + scratchFrame * 13 + i) * h * 0.35;
          const y1 = y0 + h * (0.4 + hash01(scratchFrame + i * 17) * 0.55);
          ctx.beginPath();
          ctx.moveTo(x, y0);
          ctx.lineTo(x + (hash01(scratchFrame + i) - 0.5) * 2, y1);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  render({ stageRect, activeLines, positionMs, nowMs = performance.now(), config, textColor, bg = "black", isLightBg }) {
    if (!activeLines || activeLines.length === 0) return;
    if (this.lastLinesRef !== activeLines) {
      this.lastLinesRef = activeLines;
      this.stanzas = buildStanzas(activeLines);
      this.renderedStanzaIdx = -1;
    }
    if (!this.stanzas.length) return;

    const perfMode = config.performance_mode || "best";
    if (perfMode === "light" && this.lastFrameMs && nowMs - this.lastFrameMs < 32) {
      return;
    }
    const dt = this.lastFrameMs ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000)) : 0.016;
    this.lastFrameMs = nowMs;

    const dims = this.ensureDom(stageRect || { width: window.innerWidth || 1280, height: window.innerHeight || 720 }, perfMode);
    if (!dims) return;

    this.renderSky(dims, nowMs, dt, bg, perfMode);

    const glowPct = Math.max(0, Math.min(100, Number(config.lyrics_glow ?? 65))) / 100;
    const isTranslucentBg = bg === "cover" || bg === "live";

    // Layer 5 & 6: Warm glowing lemon-yellow #FFE83D lyrics (or selected swatch)
    let inkColor = "#FFE83D";
    let haloRgb = { r: 255, g: 232, b: 61 };
    if (isLightBg) {
      inkColor = "#0f172a";
      haloRgb = config.lyrics_color && config.lyrics_color !== "album" ? parseHexToRgb(textColor) : { r: 59, g: 130, b: 246 };
    } else if (config.lyrics_color && config.lyrics_color !== "album") {
      inkColor = textColor;
      haloRgb = parseHexToRgb(textColor);
    }

    const scaleK = this.isPreview ? 0.65 : 1;
    const r1 = (6 * glowPct * scaleK).toFixed(1);
    const r2 = (16 * glowPct * scaleK).toFixed(1);
    const r3 = (32 * glowPct * scaleK).toFixed(1);
    const baseShadow = isTranslucentBg ? ", 0 2px 14px rgba(0, 0, 0, 0.52)" : "";
    const haloCss =
      glowPct <= 0.01
        ? isTranslucentBg
          ? "0 2px 12px rgba(0, 0, 0, 0.45)"
          : "none"
        : `0 0 ${r1}px rgba(${haloRgb.r}, ${haloRgb.g}, ${haloRgb.b}, ${(0.88 * glowPct).toFixed(2)}), 0 0 ${r2}px rgba(${haloRgb.r}, ${haloRgb.g}, ${haloRgb.b}, ${(0.58 * glowPct).toFixed(2)}), 0 0 ${r3}px rgba(${haloRgb.r}, ${haloRgb.g}, ${haloRgb.b}, ${(0.3 * glowPct).toFixed(2)})${baseShadow}`;
    const opticalBlur = perfMode === "best" && glowPct > 0.05 ? "0.2px" : "0px";

    const styleSig = `${inkColor}|${haloCss}|${opticalBlur}|${isTranslucentBg ? 1 : 0}`;
    if (styleSig !== this.lastStyleSig) {
      this.lastStyleSig = styleSig;
      this.rootEl.style.setProperty("--bloom-color", inkColor);
      this.rootEl.style.setProperty("--bloom-shadow", haloCss);
      this.rootEl.style.setProperty("--bloom-blur", opticalBlur);
      this.rootEl.classList.toggle("is-translucent-bg", isTranslucentBg);
    }

    // Locate active stanza or > 0.9s inter-stanza pause
    let stanzaIdx = -1;
    let isPauseDots = false;
    let isFadingOut = false;

    for (let i = 0; i < this.stanzas.length; i++) {
      const st = this.stanzas[i];
      if (positionMs >= st.startMs - 80 && positionMs <= st.endMs + 520) {
        stanzaIdx = i;
        if (positionMs > st.endMs + 300) isFadingOut = true;
        break;
      }
      if (positionMs < st.startMs - 80) {
        const prevEnd = i > 0 ? this.stanzas[i - 1].endMs : 0;
        if (st.startMs - prevEnd > 900) {
          isPauseDots = true;
        } else {
          stanzaIdx = Math.max(0, i - 1);
        }
        break;
      }
    }

    if (stanzaIdx === -1 && !isPauseDots) {
      const last = this.stanzas[this.stanzas.length - 1];
      if (positionMs > last.endMs + 520) {
        isPauseDots = true;
      } else {
        stanzaIdx = 0;
      }
    }

    const st = stanzaIdx >= 0 ? this.stanzas[stanzaIdx] : null;
    if (isPauseDots || !st) {
      if (this.renderedMode !== "dots") {
        this.renderedMode = "dots";
        this.renderedStanzaIdx = -1;
        this.lastActiveRows = -1;
        this.blockEl = null;
        this.fgHost.innerHTML = `
          <div class="le-bloom-dots" aria-hidden="true">
            <span class="le-bloom-dot"></span>
            <span class="le-bloom-dot"></span>
            <span class="le-bloom-dot"></span>
          </div>
        `;
        this.dotsEl = this.fgHost.querySelectorAll(".le-bloom-dot");
      }
      if (this.dotsEl && this.dotsEl.length) {
        const t = nowMs * 0.0042;
        this.dotsEl.forEach((dot, idx) => {
          const pulse = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t - idx * 0.85));
          const sc = 0.88 + 0.22 * (0.5 + 0.5 * Math.sin(t - idx * 0.85));
          dot.style.opacity = pulse.toFixed(3);
          dot.style.transform = `scale(${sc.toFixed(3)})`;
        });
      }
      if (nowMs - this.lastDotBlinkAt >= 850) {
        this.lastDotBlinkAt = nowMs;
        this.triggerStarBlink(0.6, nowMs, { count4: 3, count5: 1 });
      }
      return;
    }

    let isNewStanza = false;
    if (this.renderedMode !== "stanza" || this.renderedStanzaIdx !== stanzaIdx || !this.blockEl) {
      isNewStanza = true;
      this.renderedMode = "stanza";
      this.renderedStanzaIdx = stanzaIdx;
      this.lastActiveRows = 0;
      this.lastTotalRevealed = 0;
      this.dotsEl = null;
      this.smearEnergy = perfMode === "light" ? 0 : 1.0;

      const rowsHtml = st.lines
        .map((ln, rIdx) => {
          const rowMode = ln.words.length === 1 ? (rIdx === 0 && st.lines.length <= 1 ? "single-center" : "single-left") : "justified";
          const wordsHtml = ln.words
            .map((w, wIdx) => `<span class="le-bloom-word" data-w="${wIdx}">${escapeHtml(w.word)}</span>`)
            .join("");
          return `<div class="le-bloom-row ${rowMode}" data-r="${rIdx}">${wordsHtml}</div>`;
        })
        .join("");

      this.fgHost.innerHTML = `<div class="le-bloom-block">${rowsHtml}</div>`;
      this.blockEl = this.fgHost.querySelector(".le-bloom-block");
    }

    const rowEls = this.blockEl.querySelectorAll(".le-bloom-row");
    let activeRows = 0;
    let totalRevealed = 0;
    st.lines.forEach((ln, rIdx) => {
      const rowEl = rowEls[rIdx];
      if (!rowEl) return;
      const rev = ln.words.filter((w) => w.start_ms <= positionMs + 30).length;
      totalRevealed += rev;
      const isRowActive = rev > 0;
      if (isRowActive) activeRows += 1;
      rowEl.classList.toggle("is-active", isRowActive);

      rowEl.querySelectorAll(".le-bloom-word").forEach((wEl, wIdx) => {
        wEl.classList.toggle("is-revealed", wIdx < rev);
      });
    });

    if (isNewStanza || totalRevealed > this.lastTotalRevealed) {
      this.lastTotalRevealed = totalRevealed;
      this.triggerStarBlink(isNewStanza ? 1.0 : 0.88, nowMs, {
        count4: isNewStanza ? 4 : 3,
        count5: isNewStanza ? 2 : 1,
      });
    }

    if (activeRows > this.lastActiveRows) {
      this.lastActiveRows = activeRows;
      if (perfMode !== "light") {
        this.smearEnergy = 1.0;
      }
    }

    this.smearEnergy *= Math.exp(-18 * dt);
    const scaleY = 1 + this.smearEnergy * 0.22;
    const blurY = (this.smearEnergy * 7).toFixed(2);
    if (this.svgBlurEl) {
      this.svgBlurEl.setAttribute("stdDeviation", perfMode === "light" || this.smearEnergy < 0.04 ? "0 0" : `0 ${blurY}`);
    }

    this.blockEl.classList.toggle("is-fading", isFadingOut);
    this.blockEl.style.filter =
      perfMode === "light" || this.smearEnergy < 0.04
        ? `blur(${opticalBlur})`
        : `url(#${this.filterId}) blur(${opticalBlur})`;
    this.blockEl.style.transform = `translate3d(-50%, -50%, 0) scaleY(${scaleY.toFixed(4)})`;
  }
}
