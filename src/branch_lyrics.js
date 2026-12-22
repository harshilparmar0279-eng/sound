// Botanical / Editorial Branching Spine synced lyrics canvas renderer ("Branch" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.
import { getLyricsTextScale, resolveLyricsFontStack } from "./lyrics-font.js";

export const SAMPLE_BRANCH_RAW = [
  { time_ms: 0, end_ms: 4400, text: "is it you I hear in the rain?" },
  { time_ms: 4400, end_ms: 8800, text: "gold on the water, fire in the sky" },
];

export const SAMPLE_BRANCH_DURATION_MS = 9200;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  const p = 1 - clamp(t, 0, 1);
  return 1 - p * p * p;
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
  const end = Math.max(start + 500, Number(line.end_ms) || start + 3400);
  const dur = Math.max(400, end - start);
  const totalWeight = tokens.reduce((acc, w) => acc + w.length + 1, 0) || 1;
  let acc = 0;
  return tokens.map((w, idx) => {
    const start_ms = start + Math.round((dur * acc) / totalWeight);
    acc += w.length + 1;
    const w_end =
      idx + 1 === tokens.length
        ? end
        : start + Math.round((dur * acc) / totalWeight);
    return { word: w, start_ms, end_ms: Math.max(start_ms + 80, w_end) };
  });
}

function matchKeywordIcon(word) {
  const clean = word.replace(/[.,!?;:'"()[\]]/g, "").toLowerCase();
  if (/^(fire|flame|burn|burning|aag)$/.test(clean)) return "fire";
  if (/^(rain|raining|rainy|baarish)$/.test(clean)) return "rain";
  if (/^(sky|sun|morning|light|roshni|bright)$/.test(clean)) return "sky";
  if (/^(gold|golden|star|stars|taara|taare)$/.test(clean)) return "star";
  if (/^(water|tears|drop|drops|ocean|sea|paani)$/.test(clean)) return "water";
  if (/^(you|person|someone)$/.test(clean)) return "you";
  if (/^(hear|listen|sound|voice|sing|echo)$/.test(clean)) return "hear";
  if (/^(call|ring|phone)$/.test(clean)) return "call";
  if (/^(heart|love|soul|dil|pyaar|ishq)$/.test(clean)) return "heart";
  return null;
}

function drawKeywordIcon(ctx, kind, cx, cy, size, strokeColor) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size * 0.5;
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = Math.max(1.1, size * 0.11);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (kind) {
    case "fire": {
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.75, -s * 0.2, s * 0.85, s * 0.7, 0, s);
      ctx.bezierCurveTo(-s * 0.85, s * 0.7, -s * 0.75, -s * 0.15, 0, -s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(s * 0.35, s * 0.25, s * 0.3, s * 0.7, 0, s * 0.82);
      ctx.bezierCurveTo(-s * 0.3, s * 0.7, -s * 0.35, s * 0.25, 0, 0);
      ctx.fill();
      break;
    }
    case "rain": {
      ctx.beginPath();
      ctx.arc(-s * 0.25, -s * 0.2, s * 0.38, Math.PI * 0.85, Math.PI * 1.95);
      ctx.arc(s * 0.28, -s * 0.25, s * 0.34, Math.PI * 1.15, Math.PI * 0.2);
      ctx.lineTo(-s * 0.45, s * 0.12);
      ctx.stroke();
      for (const rx of [-s * 0.35, 0, s * 0.35]) {
        ctx.beginPath();
        ctx.moveTo(rx, s * 0.38);
        ctx.lineTo(rx - s * 0.12, s * 0.82);
        ctx.stroke();
      }
      break;
    }
    case "sky": {
      // Sun peeking behind minimal cloud
      ctx.beginPath();
      ctx.arc(s * 0.3, -s * 0.3, s * 0.32, -Math.PI * 0.9, Math.PI * 0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.2, s * 0.1, s * 0.36, Math.PI * 0.9, Math.PI * 1.95);
      ctx.arc(s * 0.25, s * 0.14, s * 0.28, Math.PI * 1.3, Math.PI * 0.45);
      ctx.lineTo(-s * 0.45, s * 0.44);
      ctx.stroke();
      break;
    }
    case "star": {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? s * 0.92 : s * 0.38;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case "water": {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.85);
      ctx.bezierCurveTo(s * 0.68, s * 0.05, s * 0.65, s * 0.85, 0, s * 0.85);
      ctx.bezierCurveTo(-s * 0.65, s * 0.85, -s * 0.68, s * 0.05, 0, -s * 0.85);
      ctx.stroke();
      break;
    }
    case "you": {
      ctx.beginPath();
      ctx.arc(0, -s * 0.35, s * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, s * 0.85, s * 0.62, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }
    case "hear": {
      ctx.beginPath();
      ctx.arc(-s * 0.15, 0, s * 0.35, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.15, 0, s * 0.72, -0.85, 0.85);
      ctx.stroke();
      break;
    }
    case "call": {
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, -s * 0.65);
      ctx.quadraticCurveTo(-s * 0.75, 0, s * 0.65, s * 0.55);
      ctx.stroke();
      break;
    }
    case "heart": {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.75);
      ctx.bezierCurveTo(-s * 0.95, s * 0.1, -s * 0.9, -s * 0.8, 0, -s * 0.28);
      ctx.bezierCurveTo(s * 0.9, -s * 0.8, s * 0.95, s * 0.1, 0, s * 0.75);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

export class BranchEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.canvas = null;
    this.ctx = null;
    this.lastFrameMs = 0;
    this.lastLineIdx = -1;
    this.lastWordIdx = -1;
    this.lastPositionMs = -1;
    this.wordStates = [];
  }

  ensureCanvas(stageRect) {
    if (!this.canvas || !this.contentEl.contains(this.canvas)) {
      this.contentEl.innerHTML = `<canvas class="le-branch-canvas"></canvas>`;
      this.canvas = this.contentEl.querySelector(".le-branch-canvas");
      this.ctx = this.canvas?.getContext("2d") || null;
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
    this.canvas = null;
    this.ctx = null;
    this.lastLineIdx = -1;
    this.lastWordIdx = -1;
    this.lastPositionMs = -1;
    this.wordStates = [];
  }

  spineY(u, w, h, lineIdx, waveAmp) {
    const cy = h * 0.5;
    const phase = lineIdx * 0.85;
    return cy + Math.sin(u * Math.PI * 2.1 + phase) * waveAmp;
  }

  render({
    stageRect,
    activeLines,
    positionMs,
    nowMs,
    config,
    textColor,
    isLightBg,
  }) {
    const perfMode = config.performance_mode || "best";
    const minFrameMs = perfMode === "light" ? 32 : 14;
    if (nowMs - this.lastFrameMs < minFrameMs) return;
    this.lastFrameMs = nowMs;

    const dims = this.ensureCanvas(stageRect);
    if (!dims || !activeLines || activeLines.length === 0) return;
    const { w, h } = dims;
    const ctx = this.ctx;

    let lineIdx = 0;
    for (let i = 0; i < activeLines.length; i++) {
      if ((Number(activeLines[i].time_ms) || 0) <= positionMs + 80) {
        lineIdx = i;
      } else {
        break;
      }
    }

    const currLine = activeLines[lineIdx] || activeLines[0];
    const words = buildWordsForLine(currLine);

    let wordIdx = 0;
    for (let i = 0; i < words.length; i++) {
      if ((Number(words[i].start_ms) || 0) <= positionMs + 45) {
        wordIdx = i;
      } else {
        break;
      }
    }

    const seekedBackward = this.lastPositionMs >= 0 && positionMs + 500 < this.lastPositionMs;
    this.lastPositionMs = positionMs;

    if (lineIdx !== this.lastLineIdx || seekedBackward || this.wordStates.length !== words.length) {
      this.lastLineIdx = lineIdx;
      this.lastWordIdx = -1;
      this.wordStates = words.map(() => ({
        activatedAt: -1,
        deactivatedAt: -1,
      }));
    }

    if (wordIdx !== this.lastWordIdx) {
      for (let i = 0; i <= wordIdx; i++) {
        if (this.wordStates[i].activatedAt < 0) {
          this.wordStates[i].activatedAt = nowMs;
        }
        if (i < wordIdx && this.wordStates[i].deactivatedAt < 0) {
          this.wordStates[i].deactivatedAt = nowMs;
        }
      }
      this.lastWordIdx = wordIdx;
    }

    const inkRgb = isLightBg
      ? [17, 17, 19]
      : parseColorRgb(textColor, [255, 255, 255]);

    const lineStart = Number(currLine.time_ms) || 0;
    const lineEnd = Math.max(lineStart + 600, Number(currLine.end_ms) || lineStart + 3400);

    // Line-end hold (~300ms) then fade (~400ms)
    let lineAlpha = 1;
    if (positionMs > lineEnd + 300) {
      const fadeT = clamp((positionMs - (lineEnd + 300)) / 400, 0, 1);
      lineAlpha = 1 - easeOutCubic(fadeT);
    }

    ctx.clearRect(0, 0, w, h);
    if (lineAlpha <= 0.01) return;

    const spreadPct = clamp(Number(config.lyrics_scatter ?? 40), 0, 100) / 100;
    const xStart = w * (this.isPreview ? 0.11 : 0.15);
    const xEnd = w * (this.isPreview ? 0.89 : 0.85);
    const spanW = Math.max(80, xEnd - xStart);
    const waveAmp = (this.isPreview ? 6 : 16) * (0.4 + spreadPct * 0.6);

    // Compute anchor points along the spine for each word
    const wordAnchors = words.map((wObj, i) => {
      const u = words.length === 1 ? 0.5 : 0.06 + (i / (words.length - 1)) * 0.86;
      const sx = xStart + spanW * u;
      const sy = this.spineY(u, w, h, lineIdx, waveAmp);
      const dir = i % 2 === 0 ? -1 : 1; // alternate up (-1) / down (+1)
      const reachBase = this.isPreview ? 18 : Math.min(h * 0.24, 125);
      const reach = reachBase * lerp(0.58, 1.18, spreadPct) * (0.8 + ((i * 3) % 3) * 0.12);
      const slant = (this.isPreview ? 8 : 22) * (0.6 + ((i % 2) * 0.4));

      const tipX = clamp(sx + slant, this.isPreview ? 28 : 74, w - (this.isPreview ? 28 : 74));
      const tipY = clamp(
        sy + dir * reach,
        this.isPreview ? 20 : 58,
        h - (this.isPreview ? 20 : 58)
      );
      return { u, sx, sy, tipX, tipY, dir };
    });

    // Smoothly track spine leading tip ahead of current word
    const spineProg = clamp(
      (positionMs - lineStart) / Math.max(300, (lineEnd - lineStart) * 0.92),
      0.04,
      1.0
    );
    const activeU = Math.max(
      wordAnchors[wordIdx]?.u ?? 0.06,
      lerp(0.04, 0.98, spineProg)
    );
    const tipSpineX = xStart + spanW * activeU;
    const tipSpineY = this.spineY(activeU, w, h, lineIdx, waveAmp);

    // 1. Progressive Main Horizontal Spine
    ctx.save();
    ctx.strokeStyle = rgba(inkRgb, 0.62 * lineAlpha);
    ctx.lineWidth = this.isPreview ? 1.25 : 1.75;
    ctx.lineCap = "round";
    ctx.beginPath();
    const steps = 48;
    for (let s = 0; s <= steps; s++) {
      const u = (activeU * s) / steps;
      const px = xStart + spanW * u;
      const py = this.spineY(u, w, h, lineIdx, waveAmp);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Bright glowing leading tip dot on main spine
    const isFinalWord = wordIdx === words.length - 1;
    const tipR = this.isPreview ? 2.6 : 4.0;
    ctx.shadowColor = rgba(inkRgb, 0.7 * lineAlpha);
    ctx.shadowBlur = this.isPreview ? 6 : 14;
    ctx.fillStyle = rgba(inkRgb, 0.95 * lineAlpha);
    ctx.beginPath();
    ctx.arc(tipSpineX, tipSpineY, tipR, 0, Math.PI * 2);
    ctx.fill();

    if (isFinalWord) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008);
      ctx.strokeStyle = rgba(inkRgb, (0.45 + 0.3 * pulse) * lineAlpha);
      ctx.lineWidth = this.isPreview ? 1.0 : 1.4;
      ctx.beginPath();
      ctx.arc(tipSpineX, tipSpineY, tipR * (2.1 + pulse * 0.6), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Alternating Curved Stems, Target Nodes, Vector Icons & Words
    const showPictures = config.lyrics_pictures !== false;
    const textScale = getLyricsTextScale(config);
    const activeFontStack = resolveLyricsFontStack(config?.lyrics_font);
    const baseFontPx = (this.isPreview
      ? 10.5
      : clamp(Math.round(Math.min(w, h) * 0.036), 18, 30)) * textScale;

    for (let i = 0; i <= wordIdx && i < words.length; i++) {
      const a = wordAnchors[i];
      const st = this.wordStates[i];
      const isActive = i === wordIdx;
      const elapsed = st.activatedAt >= 0 ? nowMs - st.activatedAt : 220;
      const sproutT = easeOutCubic(clamp(elapsed / 220, 0, 1));
      const settleT =
        !isActive && st.deactivatedAt >= 0
          ? easeOutCubic(clamp((nowMs - st.deactivatedAt) / 220, 0, 1))
          : isActive
          ? 0
          : 1;

      // Quadratic Bezier control point for graceful curved stem
      const ctrlX = a.sx + (a.tipX - a.sx) * 0.2;
      const ctrlY = a.sy + (a.tipY - a.sy) * 0.65;

      // Sample partial Bezier up to sproutT
      const stemAlpha = lerp(0.85, 0.28, settleT) * lineAlpha;
      ctx.save();
      ctx.strokeStyle = rgba(inkRgb, stemAlpha);
      ctx.lineWidth = lerp(this.isPreview ? 0.9 : 1.25, this.isPreview ? 0.65 : 0.95, settleT);
      ctx.lineCap = "round";
      ctx.beginPath();
      const segs = 12;
      for (let s = 0; s <= segs; s++) {
        const t = (sproutT * s) / segs;
        const inv = 1 - t;
        const bx = inv * inv * a.sx + 2 * inv * t * ctrlX + t * t * a.tipX;
        const by = inv * inv * a.sy + 2 * inv * t * ctrlY + t * t * a.tipY;
        if (s === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.stroke();
      ctx.restore();

      if (sproutT < 0.25) continue;

      // Node tip coordinates at sproutT
      const invS = 1 - sproutT;
      const nx = invS * invS * a.sx + 2 * invS * sproutT * ctrlX + sproutT * sproutT * a.tipX;
      const ny = invS * invS * a.sy + 2 * invS * sproutT * ctrlY + sproutT * sproutT * a.tipY;

      // Target Node (double-ring when active -> collapses to 2px dot when past)
      const dotR = lerp(this.isPreview ? 2.0 : 3.0, this.isPreview ? 1.3 : 2.0, settleT);
      const ringAlpha = (1 - settleT) * 0.85 * lineAlpha;

      ctx.save();
      if (ringAlpha > 0.02) {
        const ringR = (this.isPreview ? 4.8 : 8.0) * (0.8 + 0.25 * sproutT);
        ctx.shadowColor = rgba(inkRgb, 0.4 * lineAlpha);
        ctx.shadowBlur = this.isPreview ? 4 : 10;
        ctx.strokeStyle = rgba(inkRgb, ringAlpha);
        ctx.lineWidth = this.isPreview ? 0.9 : 1.25;
        ctx.beginPath();
        ctx.arc(nx, ny, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(inkRgb, lerp(0.98, 0.55, settleT) * lineAlpha);
      ctx.beginPath();
      ctx.arc(nx, ny, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Active / past word + optional keyword icon
      const wordStr = words[i].word;
      const isEmphatic = i === words.length - 1 || /[?!]$/.test(wordStr);
      const activeScale = isEmphatic ? (this.isPreview ? 1.35 : 1.55) : 1.0;
      const curScale = lerp(activeScale, 0.62, settleT);
      const wordAlpha = lerp(1.0, 0.34, settleT) * sproutT * lineAlpha;
      const fontSize = Math.max(8, Math.round(baseFontPx * curScale));

      const iconKind = showPictures ? matchKeywordIcon(wordStr) : null;
      const iconSize = iconKind ? fontSize * 0.92 : 0;
      const iconGap = iconKind ? Math.max(4, fontSize * 0.32) : 0;

      ctx.save();
      ctx.font = `${isActive ? 700 : 600} ${fontSize}px ${activeFontStack}`;
      const tw = ctx.measureText(wordStr).width;
      const totalW = tw + (iconKind ? iconSize + iconGap : 0);

      const labelGap = (this.isPreview ? 8 : 14) + fontSize * 0.48;
      let cxLabel = clamp(nx, totalW * 0.5 + 8, w - totalW * 0.5 - 8);
      let cyLabel = clamp(
        ny + a.dir * labelGap,
        fontSize * 0.7 + 4,
        h - fontSize * 0.7 - 4
      );

      if (isActive) {
        ctx.shadowColor = rgba(inkRgb, (isLightBg ? 0.14 : 0.4) * lineAlpha);
        ctx.shadowBlur = this.isPreview ? 4 : 12;
      }

      const inkFill = rgba(inkRgb, wordAlpha);
      if (iconKind) {
        const iconCx = cxLabel - totalW * 0.5 + iconSize * 0.5;
        drawKeywordIcon(ctx, iconKind, iconCx, cyLabel, iconSize, inkFill);
      }

      const textX = cxLabel - totalW * 0.5 + (iconKind ? iconSize + iconGap : 0);
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = inkFill;
      ctx.fillText(wordStr, textX, cyLabel);
      ctx.restore();
    }
  }
}
