// 3D Rotating Glass Sphere synced lyrics renderer ("Globe" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.
import { getLyricsTextScale, resolveLyricsFontStack } from "./lyrics-font.js";

export const SAMPLE_GLOBE_RAW = [
  { time_ms: 0, end_ms: 2400, text: "you're special" },
  { time_ms: 2400, end_ms: 5200, text: "Certain it's your love" },
  { time_ms: 5200, end_ms: 8000, text: "that holds me together" },
  { time_ms: 8000, end_ms: 10800, text: "Get in the ride" },
];

export const SAMPLE_GLOBE_DURATION_MS = 11200;

const GLOBE_PICTURE_MAP = [
  [/^(up|rise|sky|high|upar)$/i, "↑"],
  [/^(love|heart|soul|dil|pyaar|ishq)$/i, "♥"],
  [/^(ride|car|drive|road|wheel)$/i, "🚗"],
  [/^(hand|hands|hold|holds|touch)$/i, "✋"],
  [/^(star|stars|night|moon|special|taara|taare)$/i, "★"],
  [/^(fire|burn|flame|aag)$/i, "🔥"],
  [/^(rain|water|tears|baarish)$/i, "🌧"],
  [/^(time|clock|wait|waqt)$/i, "⏱"],
];

function matchGlobeIcon(word) {
  const clean = word.replace(/[.,!?;:'"()[\]]/g, "");
  for (const [re, icon] of GLOBE_PICTURE_MAP) {
    if (re.test(clean)) return icon;
  }
  return "";
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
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
  const end = Math.max(start + 450, Number(line.end_ms) || start + 2800);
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

const graphemeSegmenter =
  typeof Intl !== "undefined" && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function splitGraphemes(str) {
  if (!str) return [];
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(str), (s) => s.segment);
  }
  return Array.from(str);
}

export class GlobeEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.canvas = null;
    this.ctx = null;
    this.lastFrameMs = 0;
    this.lastPositionMs = -1;
    this.latRoll = 0;
    this.lonCam = 0;
    this.hasInit = false;
    this.lastLineIdx = -1;
  }

  ensureCanvas(stageRect) {
    if (!this.canvas || !this.contentEl.contains(this.canvas)) {
      this.contentEl.innerHTML = `<canvas class="le-globe-canvas"></canvas>`;
      this.canvas = this.contentEl.querySelector(".le-globe-canvas");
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
    this.lastPositionMs = -1;
    this.latRoll = 0;
    this.lonCam = 0;
    this.hasInit = false;
    this.lastLineIdx = -1;
  }

  drawGlassSphere(ctx, cx, cy, R, isLightBg, nowSec) {
    ctx.save();

    // Subtle outer atmosphere halo
    const halo = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.12);
    if (isLightBg) {
      halo.addColorStop(0, "rgba(17, 17, 19, 0.08)");
      halo.addColorStop(1, "rgba(17, 17, 19, 0)");
    } else {
      halo.addColorStop(0, "rgba(255, 255, 255, 0.14)");
      halo.addColorStop(1, "rgba(255, 255, 255, 0)");
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Clip sphere interior
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    // Translucent glass depth + Fresnel rim glow
    const glassGrad = ctx.createRadialGradient(
      cx - R * 0.22,
      cy - R * 0.24,
      R * 0.08,
      cx,
      cy,
      R
    );
    if (isLightBg) {
      glassGrad.addColorStop(0, "rgba(255, 255, 255, 0.18)");
      glassGrad.addColorStop(0.68, "rgba(220, 224, 232, 0.22)");
      glassGrad.addColorStop(0.92, "rgba(17, 17, 19, 0.12)");
      glassGrad.addColorStop(1, "rgba(17, 17, 19, 0.24)");
    } else {
      glassGrad.addColorStop(0, "rgba(10, 12, 18, 0.24)");
      glassGrad.addColorStop(0.66, "rgba(12, 16, 26, 0.42)");
      glassGrad.addColorStop(0.91, "rgba(255, 255, 255, 0.16)");
      glassGrad.addColorStop(1, "rgba(255, 255, 255, 0.36)");
    }
    ctx.fillStyle = glassGrad;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    // Subtle specular glass sheen moving gently near upper-left
    const sheenX = cx - R * (0.36 + Math.sin(nowSec * 0.5) * 0.03);
    const sheenY = cy - R * (0.38 + Math.cos(nowSec * 0.4) * 0.02);
    const sheen = ctx.createRadialGradient(sheenX, sheenY, 0, sheenX, sheenY, R * 0.52);
    sheen.addColorStop(0, isLightBg ? "rgba(255, 255, 255, 0.48)" : "rgba(255, 255, 255, 0.16)");
    sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    // Faint latitude glass wireframe lines
    ctx.strokeStyle = isLightBg ? "rgba(17, 17, 19, 0.08)" : "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = this.isPreview ? 0.6 : 0.9;
    for (const frac of [-0.44, 0, 0.44]) {
      const ly = cy + R * frac;
      const rx = Math.sqrt(Math.max(0, R * R - R * frac * R * frac));
      ctx.beginPath();
      ctx.ellipse(cx, ly, rx, rx * 0.13, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Crisp glass silhouette rim
    ctx.save();
    ctx.strokeStyle = isLightBg ? "rgba(17, 17, 19, 0.24)" : "rgba(255, 255, 255, 0.32)";
    ctx.lineWidth = this.isPreview ? 1.0 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  projectSpherePoint(R, phi, theta, camPitch = 0.14) {
    const cosPhi = Math.cos(phi);
    const x0 = R * cosPhi * Math.sin(theta);
    const y0 = R * Math.sin(phi);
    const z0 = R * cosPhi * Math.cos(theta);

    const cosP = Math.cos(camPitch);
    const sinP = Math.sin(camPitch);
    const y1 = y0 * cosP - z0 * sinP;
    const z1 = y0 * sinP + z0 * cosP;

    return { x: x0, y: y1, z: z1 };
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

    const sizePct = clamp(Number(config.lyrics_scatter ?? 40), 0, 100) / 100;
    const sizeMult = lerp(0.58, 1.0, sizePct);
    const maxSafeR = Math.min(w, h) * (this.isPreview ? 0.42 : 0.43);
    const R = Math.max(32, maxSafeR * sizeMult);
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Locate active line & word
    let lineIdx = 0;
    for (let i = 0; i < activeLines.length; i++) {
      if ((Number(activeLines[i].time_ms) || 0) <= positionMs + 80) {
        lineIdx = i;
      } else {
        break;
      }
    }

    const currLine = activeLines[lineIdx] || activeLines[0];
    const currWords = buildWordsForLine(currLine);
    let wordIdx = 0;
    for (let i = 0; i < currWords.length; i++) {
      if ((Number(currWords[i].start_ms) || 0) <= positionMs + 45) {
        wordIdx = i;
      } else {
        break;
      }
    }

    const seekedBackward = this.lastPositionMs >= 0 && positionMs + 500 < this.lastPositionMs;
    this.lastPositionMs = positionMs;

    const showPictures = config.lyrics_pictures !== false;
    const textScale = getLyricsTextScale(config);
    const activeFontStack = resolveLyricsFontStack(config?.lyrics_font);
    const baseFontPx = (this.isPreview
      ? clamp(Math.round(R * 0.21), 8, 12)
      : clamp(Math.round(R * 0.135), 18, 34)) * textScale;

    // Build angular token layout for visible latitude bands [lineIdx - 1 .. lineIdx + 2]
    const LAT_STEP = 0.46; // ~26.3 degrees per latitude band
    const bandLayouts = [];
    let targetLon = 0;

    for (let l = lineIdx - 1; l <= lineIdx + 2; l++) {
      if (l < 0 || l >= activeLines.length) continue;
      const lWords = buildWordsForLine(activeLines[l]);
      const isEq = l === lineIdx;
      ctx.font = `${isEq ? 800 : 700} ${baseFontPx}px ${activeFontStack}`;

      const wordItems = lWords.map((wObj, wI) => {
        const icon = showPictures ? matchGlobeIcon(wObj.word) : "";
        const label = icon ? `${wObj.word} ${icon}` : wObj.word;
        const pxW = ctx.measureText(label).width;
        const spaceW = ctx.measureText(" ").width;
        return {
          word: wObj.word,
          icon,
          label,
          pxW,
          spaceW,
          isActiveWord: isEq && wI === wordIdx,
        };
      });

      const totalPxW =
        wordItems.reduce((acc, it) => acc + it.pxW, 0) +
        Math.max(0, wordItems.length - 1) * (baseFontPx * 0.34);

      // Distribute across longitude centered around 0
      const radPerPx = 1 / Math.max(24, R * 0.92);
      let cursorTheta = -(totalPxW * 0.5) * radPerPx;

      for (let wI = 0; wI < wordItems.length; wI++) {
        const it = wordItems[wI];
        const wordSpan = it.pxW * radPerPx;
        it.centerTheta = cursorTheta + wordSpan * 0.5;
        it.startTheta = cursorTheta;
        it.radPerPx = radPerPx;
        if (it.isActiveWord) {
          targetLon = it.centerTheta;
        }
        cursorTheta += wordSpan + baseFontPx * 0.34 * radPerPx;
      }

      bandLayouts.push({ l, wordItems });
    }

    // Smooth spherical tracking (latitude roll + longitude focus)
    if (!this.hasInit || seekedBackward || Math.abs(lineIdx - this.lastLineIdx) > 2) {
      this.latRoll = lineIdx;
      this.lonCam = targetLon;
      this.hasInit = true;
    } else {
      const rate = perfMode === "light" ? 0.22 : 0.13;
      this.latRoll = lerp(this.latRoll, lineIdx, rate);
      this.lonCam = lerp(this.lonCam, targetLon, rate * 1.15);
    }
    this.lastLineIdx = lineIdx;

    // Clear & draw Glass Sphere base
    ctx.clearRect(0, 0, w, h);
    this.drawGlassSphere(ctx, cx, cy, R, isLightBg, nowMs * 0.001);

    const inkRgb = isLightBg
      ? [17, 17, 19]
      : parseColorRgb(textColor, [255, 255, 255]);

    // Clip wrapped text cleanly to sphere boundary
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.985, 0, Math.PI * 2);
    ctx.clip();

    for (const band of bandLayouts) {
      const bandOffset = band.l - this.latRoll;
      const phi = bandOffset * LAT_STEP;
      if (Math.abs(phi) > 1.25) continue;

      const isActiveLine = band.l === lineIdx;
      const bandScale = isActiveLine ? 1.0 : lerp(0.92, 0.74, clamp(Math.abs(bandOffset), 0, 1.5));
      const bandAlphaBase = isActiveLine
        ? 0.74
        : clamp(0.44 - Math.abs(bandOffset) * 0.11, 0.18, 0.44);

      for (const item of band.wordItems) {
        const wordScale = item.isActiveWord ? 1.08 * bandScale : bandScale;
        const fontSize = Math.max(7, Math.round(baseFontPx * wordScale));
        const fontWeight = item.isActiveWord ? 800 : isActiveLine ? 700 : 600;
        ctx.font = `${fontWeight} ${fontSize}px ${activeFontStack}`;

        const glyphs = splitGraphemes(item.label);
        // Compute cumulative widths so glyphs curve smoothly around the sphere longitude
        const widths = glyphs.map((g) => ctx.measureText(g).width);
        const totalGW = widths.reduce((a, b) => a + b, 0) || 1;
        let gTheta = item.centerTheta - (totalGW * 0.5) * item.radPerPx;

        for (let gIdx = 0; gIdx < glyphs.length; gIdx++) {
          const gw = widths[gIdx];
          const gSpan = gw * item.radPerPx;
          const charTheta = gTheta + gSpan * 0.5 - this.lonCam;
          gTheta += gSpan;

          // Back-hemisphere culling
          if (Math.abs(charTheta) > Math.PI * 0.48) continue;

          const p = this.projectSpherePoint(R * 0.94, phi, charTheta);
          if (p.z <= R * 0.08) continue;

          const pNext = this.projectSpherePoint(R * 0.94, phi, charTheta + 0.04);
          const tangentRot = Math.atan2(pNext.y - p.y, pNext.x - p.x);

          const depthNorm = clamp(p.z / R, 0, 1);
          const edgeAtten = Math.pow(depthNorm, 1.35);
          const alpha = (item.isActiveWord ? 1.0 : bandAlphaBase) * edgeAtten;
          if (alpha < 0.03) continue;

          const horizScale = clamp(Math.cos(charTheta), 0.12, 1.0) * lerp(0.84, 1.04, depthNorm);

          ctx.save();
          ctx.translate(cx + p.x, cy + p.y);
          ctx.rotate(tangentRot);
          ctx.scale(horizScale, 1.0);

          if (item.isActiveWord && !isLightBg) {
            ctx.shadowColor = rgba(inkRgb, 0.55 * alpha);
            ctx.shadowBlur = this.isPreview ? 5 : 12;
          }
          ctx.fillStyle = rgba(inkRgb, alpha);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(glyphs[gIdx], 0, 0);
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }
}
