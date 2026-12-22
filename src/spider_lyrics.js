// Procedural Spider's Web synced lyrics canvas renderer ("Spider" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.
import { getLyricsTextScale, resolveLyricsFontStack } from "./lyrics-font.js";

export const SAMPLE_SPIDER_RAW = [
  { time_ms: 0, end_ms: 4400, text: "hold my heart like a paper plane" },
  { time_ms: 4400, end_ms: 8200, text: "sing so I can hear you" },
];

export const SAMPLE_SPIDER_DURATION_MS = 8600;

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
  const end = Math.max(start + 500, Number(line.end_ms) || start + 3200);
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

// 8 spoke angles arranged organically across left, top-left, upper, lower, and right arcs
const SPOKE_ANGLES = [
  -2.75, // upper-left
  -2.22, // top-left
  -1.62, // top
  -0.78, // top-right
  0.22,  // right
  1.15,  // bottom-right
  2.05,  // bottom-left
  2.78,  // lower-left
];

export class SpiderEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.canvas = null;
    this.ctx = null;
    this.lastFrameMs = 0;
    this.lastLineIdx = -1;
    this.lastWordIdx = -1;
    this.lastPositionMs = -1;
    this.bodyAngle = 0;
    this.targetBodyAngle = 0;
    this.wordAnimStates = [];
    this.lastDrawnIdleAt = 0;
  }

  ensureCanvas(stageRect) {
    if (!this.canvas || !this.contentEl.contains(this.canvas)) {
      this.contentEl.innerHTML = `<canvas class="le-spider-canvas"></canvas>`;
      this.canvas = this.contentEl.querySelector(".le-spider-canvas");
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
    this.bodyAngle = 0;
    this.targetBodyAngle = 0;
    this.wordAnimStates = [];
  }

  computeNodes(words, lineIdx, cx, cy, maxRx, maxRy, w, h) {
    const count = words.length;
    if (count === 0) return [];

    // Distribute word nodes along spokes & rings without overlapping the center spider or each other
    const nodes = [];
    const safeMinR = this.isPreview ? 28 : Math.min(w, h) * 0.14;
    const padX = this.isPreview ? 34 : Math.max(78, w * 0.08);
    const padY = this.isPreview ? 18 : Math.max(46, h * 0.08);

    // Build an ordered traversal of spokes weighted toward left/top-left/lower arcs first
    const spokeOrder = [0, 7, 1, 6, 2, 5, 3, 4];

    for (let i = 0; i < count; i++) {
      const spIdx = spokeOrder[(i + (lineIdx % 3)) % spokeOrder.length];
      const baseAngle = SPOKE_ANGLES[spIdx];
      const jitterAng = (hashFloat(lineIdx * 97 + i * 31) - 0.5) * 0.16;
      const angle = baseAngle + jitterAng;

      // Alternate inner/mid/outer ring distances so adjacent words stagger naturally
      const ringBand = 0.42 + ((i * 0.37 + hashFloat(lineIdx * 53 + i * 19) * 0.25) % 0.54);
      const rx = Math.max(safeMinR, maxRx * ringBand);
      const ry = Math.max(safeMinR * 0.8, maxRy * ringBand);

      let nx = cx + Math.cos(angle) * rx;
      let ny = cy + Math.sin(angle) * ry;

      nx = clamp(nx, padX, w - padX);
      ny = clamp(ny, padY, h - padY);

      // Push apart slightly if too close to an existing node
      for (let j = 0; j < nodes.length; j++) {
        const dx = nx - nodes[j].x;
        const dy = ny - nodes[j].y;
        const dist = Math.hypot(dx, dy);
        const minSep = this.isPreview ? 28 : 88;
        if (dist < minSep && dist > 0.01) {
          const push = (minSep - dist) * 0.55;
          nx = clamp(nx + (dx / dist) * push, padX, w - padX);
          ny = clamp(ny + (dy / dist) * push, padY, h - padY);
        }
      }

      nodes.push({ x: nx, y: ny, angle, spIdx, ringBand });
    }
    return nodes;
  }

  drawWeb(ctx, cx, cy, maxRx, maxRy, inkRgb, webIntensity, lineAlpha, previewScale) {
    const spokeAlpha = (0.18 + 0.07 * webIntensity) * lineAlpha;
    const spokeWidth = this.isPreview ? 0.65 : 0.9;

    // Radial spokes
    ctx.save();
    ctx.lineCap = "round";
    for (let s = 0; s < SPOKE_ANGLES.length; s++) {
      const ang = SPOKE_ANGLES[s];
      const ex = cx + Math.cos(ang) * maxRx * 1.05;
      const ey = cy + Math.sin(ang) * maxRy * 1.05;

      const grad = ctx.createLinearGradient(cx, cy, ex, ey);
      grad.addColorStop(0, rgba(inkRgb, spokeAlpha * 1.15));
      grad.addColorStop(0.7, rgba(inkRgb, spokeAlpha));
      grad.addColorStop(1, rgba(inkRgb, 0));

      ctx.strokeStyle = grad;
      ctx.lineWidth = spokeWidth;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // 5 concentric sagging catenary silk rings
    const ringFractions = [0.24, 0.42, 0.6, 0.78, 0.95];
    const sortedAngles = [...SPOKE_ANGLES].sort((a, b) => a - b);

    for (let r = 0; r < ringFractions.length; r++) {
      const frac = ringFractions[r];
      const ringReveal = clamp((webIntensity * 5 - r * 0.65), 0.25, 1);
      const fadeOut = 1 - r * 0.14;
      const alpha = (0.14 + 0.08 * ringReveal) * fadeOut * lineAlpha;
      ctx.strokeStyle = rgba(inkRgb, alpha);
      ctx.lineWidth = this.isPreview ? 0.6 : 0.85 * previewScale;

      for (let i = 0; i < sortedAngles.length; i++) {
        const a1 = sortedAngles[i];
        const a2 = sortedAngles[(i + 1) % sortedAngles.length];
        const x1 = cx + Math.cos(a1) * maxRx * frac;
        const y1 = cy + Math.sin(a1) * maxRy * frac;
        const x2 = cx + Math.cos(a2) * maxRx * frac;
        const y2 = cy + Math.sin(a2) * maxRy * frac;

        // Midpoint pulled slightly inward toward center for classic spider-web catenary sag
        let midAng = (a1 + a2) * 0.5;
        if (Math.abs(a2 - a1) > Math.PI) {
          midAng += Math.PI;
        }
        const sag = 0.86;
        const mx = cx + Math.cos(midAng) * maxRx * frac * sag;
        const my = cy + Math.sin(midAng) * maxRy * frac * sag;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(mx, my, x2, y2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawSpider(ctx, cx, cy, scale, angleRad, inkRgb, nowSec, activeNode, spinPulse, lineAlpha) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);

    const breathe = Math.sin(nowSec * 2.2) * 0.035;
    ctx.scale(scale * (1 + breathe), scale * (1 - breathe * 0.5));

    ctx.shadowColor = rgba(inkRgb, 0.35 * lineAlpha);
    ctx.shadowBlur = this.isPreview ? 4 : 10;
    ctx.fillStyle = rgba(inkRgb, 0.96 * lineAlpha);
    ctx.strokeStyle = rgba(inkRgb, 0.92 * lineAlpha);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Target leg reach direction in local spider coordinates
    let targetLocalAng = 0;
    if (activeNode) {
      targetLocalAng = Math.atan2(activeNode.y - cy, activeNode.x - cx) - angleRad;
    }

    // 8 articulated 2-segment Bezier legs (4 per side)
    const legSpecs = [
      // [side (-1 left, +1 right), baseAngle, kneeDist, tipDist, kneeLift]
      [-1, -2.35, 16, 28, -8],
      [-1, -2.85, 19, 33, -4],
      [-1, 2.75, 19, 33, 4],
      [-1, 2.15, 17, 29, 9],
      [1, -0.78, 16, 28, -8],
      [1, -0.28, 19, 33, -4],
      [1, 0.38, 19, 33, 4],
      [1, 0.98, 17, 29, 9],
    ];

    for (let i = 0; i < legSpecs.length; i++) {
      const [side, baseAng, kneeR, tipR, lift] = legSpecs[i];
      const phase = nowSec * 2.1 + i * 0.7;
      const idleCurl = Math.sin(phase) * 0.06;

      // Curl/extend nearest pair of legs toward active strand direction
      const angDiff = Math.atan2(Math.sin(targetLocalAng - baseAng), Math.cos(targetLocalAng - baseAng));
      const proximity = Math.max(0, 1 - Math.abs(angDiff) / 1.25);
      const reach = spinPulse * proximity;

      const ang = baseAng + idleCurl + angDiff * reach * 0.28;
      const startX = side * 3.5;
      const startY = -2 + (i % 4) * 1.4;

      const kneeX = startX + Math.cos(ang - side * 0.25) * (kneeR + reach * 4);
      const kneeY = startY + Math.sin(ang - side * 0.25) * (kneeR + reach * 4) + lift * (1 - reach * 0.4);

      const tipX = startX + Math.cos(ang) * (tipR + reach * 7);
      const tipY = startY + Math.sin(ang) * (tipR + reach * 7);

      // Tapered leg (base thicker -> fine tip)
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(
        (startX + kneeX) * 0.5,
        (startY + kneeY) * 0.5 - 2,
        kneeX,
        kneeY
      );
      ctx.stroke();

      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.quadraticCurveTo(
        (kneeX + tipX) * 0.55,
        (kneeY + tipY) * 0.55,
        tipX,
        tipY
      );
      ctx.stroke();
    }

    // Compact cephalothorax (head)
    ctx.beginPath();
    ctx.ellipse(0, -4.5, 4.2, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sleek tapered diamond/teardrop abdomen (bottom tip = spinneret at y = +11)
    ctx.beginPath();
    ctx.moveTo(0, -0.5);
    ctx.bezierCurveTo(6.5, 1.5, 6.2, 7.5, 0, 12.2);
    ctx.bezierCurveTo(-6.2, 7.5, -6.5, 1.5, 0, -0.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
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

    // Locate current line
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

    if (lineIdx !== this.lastLineIdx || seekedBackward || this.wordAnimStates.length !== words.length) {
      this.lastLineIdx = lineIdx;
      this.lastWordIdx = -1;
      this.wordAnimStates = words.map(() => ({
        activatedAt: -1,
        deactivatedAt: -1,
      }));
    }

    if (wordIdx !== this.lastWordIdx) {
      for (let i = 0; i <= wordIdx; i++) {
        if (this.wordAnimStates[i].activatedAt < 0) {
          this.wordAnimStates[i].activatedAt = nowMs;
        }
        if (i < wordIdx && this.wordAnimStates[i].deactivatedAt < 0) {
          this.wordAnimStates[i].deactivatedAt = nowMs;
        }
      }
      this.lastWordIdx = wordIdx;
    }

    // Ink color: crisp matte dark charcoal on White background, else textColor
    const inkRgb = isLightBg
      ? [17, 17, 19]
      : parseColorRgb(textColor, [255, 255, 255]);

    // Clean line end hold (~280ms) + dissolve (~350ms)
    const lineEnd = Math.max(
      (Number(currLine.time_ms) || 0) + 600,
      Number(currLine.end_ms) || (Number(currLine.time_ms) || 0) + 3200
    );
    let lineAlpha = 1;
    if (positionMs > lineEnd + 280) {
      const fadeT = clamp((positionMs - (lineEnd + 280)) / 350, 0, 1);
      lineAlpha = 1 - easeOutCubic(fadeT);
    }

    // Web spread scaled by Scatter/Spread slider (0-100%)
    const spreadPct = clamp(Number(config.lyrics_scatter ?? 40), 0, 100) / 100;
    const spreadMult = lerp(0.72, 1.24, spreadPct);
    const cx = w * 0.52;
    const cy = h * 0.47;
    const maxRx = w * 0.36 * spreadMult;
    const maxRy = h * 0.38 * spreadMult;

    const nodes = this.computeNodes(words, lineIdx, cx, cy, maxRx, maxRy, w, h);
    const activeNode = nodes[wordIdx] || null;

    // Pivot spider subtly (±12 deg) toward active strand
    if (activeNode) {
      const angToWord = Math.atan2(activeNode.y - cy, activeNode.x - cx);
      this.targetBodyAngle = clamp(Math.sin(angToWord) * 0.21, -0.21, 0.21);
    } else {
      this.targetBodyAngle = 0;
    }
    this.bodyAngle = lerp(this.bodyAngle, this.targetBodyAngle, 0.14);

    // Clear canvas
    ctx.clearRect(0, 0, w, h);

    // 1. Progressive Spider's Web
    const webProgress = words.length > 0 ? (wordIdx + 1) / words.length : 1;
    const previewScale = this.isPreview ? 0.65 : 1;
    this.drawWeb(ctx, cx, cy, maxRx, maxRy, inkRgb, webProgress, lineAlpha, previewScale);

    // Spider spinneret world coordinates (bottom tip of abdomen)
    const spiderScale = this.isPreview ? 0.62 : clamp(Math.min(w, h) / 540, 0.88, 1.35);
    const spinOffset = 12.2 * spiderScale;
    const sx = cx - Math.sin(this.bodyAngle) * spinOffset;
    const sy = cy + Math.cos(this.bodyAngle) * spinOffset;

    // Active strand spin pulse
    const activeSt = this.wordAnimStates[wordIdx];
    const activeElapsed = activeSt && activeSt.activatedAt >= 0 ? nowMs - activeSt.activatedAt : 999;
    const spinPulse = activeElapsed < 280 ? Math.sin(clamp(activeElapsed / 280, 0, 1) * Math.PI) : 0;

    // 2. Previously spun strands & words (0 .. wordIdx - 1) + Active word (wordIdx)
    const textScale = getLyricsTextScale(config);
    const activeFontStack = resolveLyricsFontStack(config?.lyrics_font);
    const baseFontPx = (this.isPreview
      ? 11
      : clamp(Math.round(Math.min(w, h) * 0.042), 20, 34)) * textScale;

    for (let i = 0; i <= wordIdx && i < words.length; i++) {
      const node = nodes[i];
      const st = this.wordAnimStates[i];
      const isActive = i === wordIdx;
      const elapsed = st.activatedAt >= 0 ? nowMs - st.activatedAt : 200;
      const shootT = easeOutCubic(clamp(elapsed / 180, 0, 1));
      const settleT =
        !isActive && st.deactivatedAt >= 0
          ? easeOutCubic(clamp((nowMs - st.deactivatedAt) / 220, 0, 1))
          : isActive
          ? 0
          : 1;

      // Silk strand from spinneret to node
      const curX = lerp(sx, node.x, shootT);
      const curY = lerp(sy, node.y, shootT);
      const strandAlpha = lerp(0.85, 0.2, settleT) * lineAlpha;
      const strandWidth = lerp(this.isPreview ? 0.9 : 1.3, this.isPreview ? 0.55 : 0.8, settleT);

      ctx.save();
      if (isActive) {
        ctx.shadowColor = rgba(inkRgb, 0.55 * lineAlpha);
        ctx.shadowBlur = this.isPreview ? 4 : 10;
      }
      ctx.strokeStyle = rgba(inkRgb, strandAlpha);
      ctx.lineWidth = strandWidth;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(curX, curY);
      ctx.stroke();
      ctx.restore();

      if (shootT < 0.15) continue;

      // Target node (active double-ring vs past dewdrop dot)
      const dotR = lerp(this.isPreview ? 1.8 : 2.6, this.isPreview ? 1.2 : 1.8, settleT);
      const ringAlpha = (1 - settleT) * 0.82 * lineAlpha;

      ctx.save();
      if (ringAlpha > 0.02) {
        const ringR = (this.isPreview ? 4.5 : 7.2) * (0.85 + 0.25 * shootT);
        ctx.strokeStyle = rgba(inkRgb, ringAlpha);
        ctx.lineWidth = this.isPreview ? 0.9 : 1.3;
        ctx.beginPath();
        ctx.arc(node.x, node.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(inkRgb, lerp(0.98, 0.48, settleT) * lineAlpha);
      ctx.beginPath();
      ctx.arc(node.x, node.y, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Word label below/beside node
      const wordStr = words[i].word;
      const isEmphatic = i === words.length - 1 || wordStr.length >= 7;
      const targetScale = isActive ? (isEmphatic ? 1.36 : 1.0) : 0.56;
      const curScale = lerp(isEmphatic ? 1.36 : 1.0, targetScale, settleT);
      const wordAlpha = lerp(1.0, 0.3, settleT) * shootT * lineAlpha;

      const fontSize = Math.max(8, Math.round(baseFontPx * curScale));
      const offsetY = (this.isPreview ? 10 : 18) + fontSize * 0.45;
      let tx = node.x;
      let ty = node.y + (node.y > h * 0.82 ? -offsetY : offsetY);
      ty = clamp(ty, fontSize, h - (this.isPreview ? 4 : 14));

      ctx.save();
      ctx.font = `${isActive ? 700 : 600} ${fontSize}px ${activeFontStack}`;
      const tw = ctx.measureText(wordStr).width;
      tx = clamp(tx, tw * 0.5 + 8, w - tw * 0.5 - 8);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (isActive) {
        ctx.shadowColor = rgba(inkRgb, (isLightBg ? 0.14 : 0.42) * lineAlpha);
        ctx.shadowBlur = this.isPreview ? 5 : 14;
      }
      ctx.fillStyle = rgba(inkRgb, wordAlpha);
      ctx.fillText(wordStr, tx, ty);
      ctx.restore();
    }

    // 3. Centerpiece Stylized Spider
    this.drawSpider(
      ctx,
      cx,
      cy,
      spiderScale,
      this.bodyAngle,
      inkRgb,
      nowMs / 1000,
      activeNode,
      spinPulse,
      lineAlpha
    );
  }
}
