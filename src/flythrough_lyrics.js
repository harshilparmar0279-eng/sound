// 3D Z-Axis Camera Fly-Through synced lyrics renderer ("Fly-Through" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_FLYTHROUGH_RAW = [
  { time_ms: 0, end_ms: 2600, text: "Pour up the whole" },
  { time_ms: 2600, end_ms: 5200, text: "damn seal bells out" },
];

export const SAMPLE_FLYTHROUGH_DURATION_MS = 5600;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hashFloat(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function parseColorRgb(colorStr, fallback = [255, 255, 255]) {
  if (!colorStr || typeof colorStr !== "string") return fallback;
  const s = colorStr.trim();
  if (s.startsWith("#")) {
    const h = s.slice(1);
    if (h.length === 6) {
      const n = parseInt(h, 16);
      if (!Number.isNaN(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
  }
  const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return fallback;
}

function rgba([r, g, b], a) {
  return `rgba(${r}, ${g}, ${b}, ${clamp(a, 0, 1).toFixed(3)})`;
}

function buildWordsForLine(line) {
  if (line.words && line.words.length > 0) return line.words;
  const tokens = String(line.text || "")
    .split(/\s+/)
    .filter(Boolean);
  const start = Number(line.time_ms) || 0;
  const end = Math.max(start + 450, Number(line.end_ms) || start + 2600);
  const dur = Math.max(350, end - start);
  const totalWeight = tokens.reduce((acc, w) => acc + w.length + 1, 0) || 1;
  let acc = 0;
  return tokens.map((w, idx) => {
    const start_ms = start + Math.round((dur * acc) / totalWeight);
    acc += w.length + 1;
    const w_end =
      idx + 1 === tokens.length
        ? end
        : start + Math.round((dur * acc) / totalWeight);
    return { word: w, start_ms, end_ms: Math.max(start_ms + 70, w_end) };
  });
}

function flattenWords(lines) {
  const out = [];
  for (let l = 0; l < lines.length; l++) {
    const words = buildWordsForLine(lines[l]);
    for (let w = 0; w < words.length; w++) {
      out.push({
        word: words[w].word,
        start_ms: Number(words[w].start_ms) || Number(lines[l].time_ms) || 0,
        end_ms: Number(words[w].end_ms) || (Number(words[w].start_ms) || 0) + 300,
        index: out.length,
      });
    }
  }
  return out;
}

const SVG_ICONS = {
  bell: `<svg class="le-fly-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  up: `<svg class="le-fly-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`,
  down: `<svg class="le-fly-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>`,
  fire: `<svg class="le-fly-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
  heart: `<svg class="le-fly-svg" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
  star: `<svg class="le-fly-svg" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  rain: `<svg class="le-fly-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/><line x1="8" y1="19" x2="8" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><line x1="16" y1="19" x2="16" y2="21"/></svg>`,
  time: `<svg class="le-fly-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
};

function matchFlyIcon(word) {
  const clean = word.replace(/[.,!?;:'"()[\]]/g, "").toLowerCase();
  if (/^(bell|bells|ring|chime)$/.test(clean)) return SVG_ICONS.bell;
  if (/^(up|high|rise|sky|upar)$/.test(clean)) return SVG_ICONS.up;
  if (/^(down|low|fall|deep|neeche)$/.test(clean)) return SVG_ICONS.down;
  if (/^(fire|flame|burn|aag)$/.test(clean)) return SVG_ICONS.fire;
  if (/^(heart|love|soul|dil|pyaar|ishq)$/.test(clean)) return SVG_ICONS.heart;
  if (/^(star|stars|night|moon|taara|taare)$/.test(clean)) return SVG_ICONS.star;
  if (/^(rain|water|tears|baarish)$/.test(clean)) return SVG_ICONS.rain;
  if (/^(time|clock|wait|waqt)$/.test(clean)) return SVG_ICONS.time;
  return "";
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class FlyThroughEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.stageEl = null;
    this.canvas = null;
    this.ctx = null;
    this.tunnelEl = null;
    this.flatWords = [];
    this.lastLinesSig = "";
    this.lastColorSig = "";
    this.poolNodes = new Map();
    this.camZIndex = 0;
    this.hasInit = false;
    this.lastActiveIdx = -1;
    this.lastPositionMs = -1;
    this.lastFrameMs = 0;
    this.warpBoost = 0;
    this.streaks = Array.from({ length: 24 }, (_, i) => ({
      angle: (i / 24) * Math.PI * 2 + hashFloat(i * 13) * 0.2,
      r: hashFloat(i * 37),
      speed: 0.45 + hashFloat(i * 59) * 0.55,
    }));
  }

  ensureDom(stageRect) {
    if (!this.stageEl || !this.contentEl.contains(this.stageEl)) {
      this.contentEl.innerHTML = `
        <div class="le-fly-stage ${this.isPreview ? "is-preview" : ""}">
          <canvas class="le-fly-streaks"></canvas>
          <div class="le-fly-tunnel"></div>
        </div>
      `;
      this.stageEl = this.contentEl.querySelector(".le-fly-stage");
      this.canvas = this.contentEl.querySelector(".le-fly-streaks");
      this.ctx = this.canvas?.getContext("2d") || null;
      this.tunnelEl = this.contentEl.querySelector(".le-fly-tunnel");
      this.poolNodes.clear();
      this.lastColorSig = "";
    }
    if (!this.canvas || !this.ctx) return null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(160, Math.round(stageRect.width));
    const h = Math.max(90, Math.round(stageRect.height));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  reset() {
    this.stageEl = null;
    this.canvas = null;
    this.ctx = null;
    this.tunnelEl = null;
    this.flatWords = [];
    this.poolNodes.clear();
    this.lastLinesSig = "";
    this.lastColorSig = "";
    this.camZIndex = 0;
    this.hasInit = false;
    this.lastActiveIdx = -1;
    this.lastPositionMs = -1;
    this.warpBoost = 0;
  }

  drawStreaks(dims, dtSec, inkRgb, perfMode, fft) {
    const { w, h } = dims;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const count = perfMode === "best" ? 24 : perfMode === "balanced" ? 16 : 10;
    const vx = w * 0.5;
    const vy = h * 0.28;
    const maxDist = Math.hypot(w, h) * 0.65;
    const bass = clamp(Number(fft?.bass ?? 0.12), 0, 1);
    const speedMult = 0.65 + this.warpBoost * 2.2 + bass * 0.85;

    ctx.save();
    ctx.lineCap = "round";

    for (let i = 0; i < count; i++) {
      const s = this.streaks[i];
      s.r = (s.r + dtSec * s.speed * speedMult) % 1;
      const dist0 = (0.1 + s.r * 0.9) * maxDist;
      const len = (this.isPreview ? 12 : 28) * (0.4 + s.r * 0.8) * (0.7 + this.warpBoost * 1.4);
      const dist1 = dist0 + len;

      const x0 = vx + Math.cos(s.angle) * dist0;
      const y0 = vy + Math.sin(s.angle) * dist0;
      const x1 = vx + Math.cos(s.angle) * dist1;
      const y1 = vy + Math.sin(s.angle) * dist1;

      const alpha = Math.sin(s.r * Math.PI) * (0.16 + this.warpBoost * 0.24);
      ctx.strokeStyle = rgba(inkRgb, alpha);
      ctx.lineWidth = this.isPreview ? 0.7 : lerp(0.7, 1.5, s.r);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  getOrCreateWordNode(wordObj, showPictures) {
    const key = `${wordObj.index}|${showPictures ? 1 : 0}`;
    let el = this.poolNodes.get(key);
    if (!el) {
      el = document.createElement("div");
      el.className = "le-fly-word";
      const iconSvg = showPictures ? matchFlyIcon(wordObj.word) : "";
      el.innerHTML = `<span class="le-fly-text">${escapeHtml(wordObj.word)}</span>${iconSvg}`;
      // Auto-scale long words so they fit cleanly within 84% viewport width
      const len = wordObj.word.length;
      if (len > 8) {
        el.style.setProperty("--fly-len-scale", clamp(8.2 / len, 0.54, 1.0).toFixed(3));
      } else {
        el.style.setProperty("--fly-len-scale", "1");
      }
      this.tunnelEl.appendChild(el);
      this.poolNodes.set(key, el);
    }
    return el;
  }

  render({
    stageRect,
    activeLines,
    positionMs,
    nowMs,
    config,
    textColor,
    isLightBg,
    fft = { bass: 0.12 },
  }) {
    const perfMode = config.performance_mode || "best";
    const minFrameMs = perfMode === "light" ? 32 : 14;
    const rawDt = this.lastFrameMs > 0 ? (nowMs - this.lastFrameMs) / 1000 : 0.016;
    if (nowMs - this.lastFrameMs < minFrameMs) return;
    this.lastFrameMs = nowMs;
    const dtSec = clamp(rawDt, 0.008, 0.06);

    const dims = this.ensureDom(stageRect);
    if (!dims || !activeLines || activeLines.length === 0) return;

    const ink = isLightBg ? "#111113" : textColor || "#ffffff";
    const colorSig = `${isLightBg}|${ink}`;
    if (colorSig !== this.lastColorSig) {
      this.lastColorSig = colorSig;
      this.stageEl.classList.toggle("is-light", Boolean(isLightBg));
      this.stageEl.style.setProperty("--le-fly-ink", ink);
    }

    const linesSig = `${activeLines.length}|${activeLines[0]?.text || ""}|${
      activeLines[activeLines.length - 1]?.text || ""
    }`;
    if (linesSig !== this.lastLinesSig) {
      this.lastLinesSig = linesSig;
      this.flatWords = flattenWords(activeLines);
      this.poolNodes.forEach((n) => n.parentNode?.removeChild(n));
      this.poolNodes.clear();
      this.hasInit = false;
      this.lastActiveIdx = -1;
    }

    if (this.flatWords.length === 0) return;

    // Locate active word index
    let activeIdx = 0;
    for (let i = 0; i < this.flatWords.length; i++) {
      if (this.flatWords[i].start_ms <= positionMs + 45) {
        activeIdx = i;
      } else {
        break;
      }
    }

    const seekedBackward = this.lastPositionMs >= 0 && positionMs + 500 < this.lastPositionMs;
    this.lastPositionMs = positionMs;

    if (activeIdx !== this.lastActiveIdx) {
      if (this.lastActiveIdx >= 0 && !seekedBackward) {
        this.warpBoost = 1.0;
      }
      this.lastActiveIdx = activeIdx;
    }
    this.warpBoost = Math.max(0, this.warpBoost - dtSec * 3.2);

    if (!this.hasInit || seekedBackward || Math.abs(activeIdx - this.camZIndex) > 3) {
      this.camZIndex = activeIdx;
      this.hasInit = true;
    } else {
      const rate = perfMode === "light" ? 0.34 : 0.2;
      this.camZIndex = lerp(this.camZIndex, activeIdx, rate);
    }

    // Draw background radial warp streaks
    const inkRgb = parseColorRgb(ink, [255, 255, 255]);
    this.drawStreaks(dims, dtSec, inkRgb, perfMode, fft);

    // Render 4-layer depth window [activeIdx - 1 .. activeIdx + 3]
    const showPictures = config.lyrics_pictures !== false;
    const scatterAmp =
      (clamp(Number(config.lyrics_scatter ?? 40), 0, 100) / 100) *
      (this.isPreview ? 52 : dims.w * 0.22);
    const tiltAmp = (clamp(Number(config.lyrics_tilt ?? 35), 0, 100) / 100) * 6.0;

    const minI = Math.max(0, Math.floor(this.camZIndex) - 1);
    const maxI = Math.min(this.flatWords.length - 1, Math.ceil(this.camZIndex) + 3);
    const activeKeys = new Set();

    for (let i = minI; i <= maxI; i++) {
      const rel = i - this.camZIndex;
      if (rel < -1.05 || rel > 3.5) continue;

      const wObj = this.flatWords[i];
      const key = `${wObj.index}|${showPictures ? 1 : 0}`;
      activeKeys.add(key);
      const el = this.getOrCreateWordNode(wObj, showPictures);

      const dirX = i % 2 === 0 ? -1 : 1;
      const randX = dirX * (0.4 + hashFloat(i * 43) * 0.6);
      const baseTilt = (hashFloat(i * 71) * 2 - 1) * tiltAmp;

      let scale = 1.0;
      let tx = 0;
      let ty = 0;
      let tz = 0;
      let rot = 0;
      let opacity = 1.0;
      let blur = 0;

      if (rel >= 0) {
        // Upcoming words receding into depth (0 -> 3)
        // Smooth power curve: 1 -> 0.58 -> 0.36 -> 0.22
        scale = Math.pow(0.58, rel);
        opacity = rel < 0.08 ? 1.0 : clamp(1.0 - rel * 0.27, 0.14, 0.78);
        const depthNorm = clamp(rel / 3.0, 0, 1);
        tx = randX * scatterAmp * Math.pow(depthNorm, 0.75);
        ty = -dims.h * (this.isPreview ? 0.32 : 0.26) * Math.pow(depthNorm, 0.72);
        tz = -rel * 220;
        rot = baseTilt * clamp(rel, 0, 1);
        if (perfMode !== "light" && rel > 0.6) {
          blur = clamp((rel - 0.6) * (perfMode === "best" ? 1.1 : 0.6), 0, 2.5);
        }
      } else {
        // Passed word rushing forward past the camera lens (-1.05 -> 0)
        const p = clamp(-rel, 0, 1);
        scale = 1.0 + p * 1.95;
        tx = randX * scatterAmp * 0.35 * p;
        ty = dims.h * (this.isPreview ? 0.28 : 0.24) * p;
        tz = p * 440;
        rot = baseTilt * p * 1.2;
        opacity = Math.max(0, 1.0 - Math.pow(p, 0.75));
        if (perfMode === "best") {
          blur = p * 15;
        } else if (perfMode === "balanced") {
          blur = p * 8;
        }
      }

      const isHero = Math.abs(rel) < 0.22;
      el.classList.toggle("is-focal", isHero);
      el.style.zIndex = String(Math.round(100 - rel * 10));
      el.style.opacity = opacity.toFixed(3);
      el.style.filter = blur > 0.15 ? `blur(${blur.toFixed(1)}px)` : "none";
      el.style.transform = `translate3d(calc(-50% + ${tx.toFixed(
        1
      )}px), calc(-50% + ${ty.toFixed(1)}px), ${tz.toFixed(1)}px) rotate(${rot.toFixed(
        2
      )}deg) scale(calc(${scale.toFixed(3)} * var(--fly-len-scale, 1)))`;
    }

    // Cull any pooled word nodes outside the active 4-layer window
    for (const [k, el] of this.poolNodes.entries()) {
      if (!activeKeys.has(k)) {
        el.parentNode?.removeChild(el);
        this.poolNodes.delete(k);
      }
    }
  }
}
