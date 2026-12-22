import { CoverMaskCache } from "./cover-mask-helper.js";
import { getLyricsTextScale, resolveLyricsFontStack } from "./lyrics-font.js";

const FONT_STACK = `"Inter", "SF Pro Display", "Segoe UI Variable", "Segoe UI", "Nirmala UI", system-ui, -apple-system, sans-serif`;
const TRANSITION_MS = 185;
const GHOST_ALPHAS_BEST = [0.1, 0.04];
const GHOST_ALPHAS_BALANCED = [0.06];

const WORD_PICTURE_MAP = [
  [/^(down|low|fall|falling|drop|deep|neeche)$/i, "↓"],
  [/^(up|high|sky|rise|fly|heaven|upar|aasman)$/i, "↑"],
  [/^(sun|morning|light|bright|shine|glow|subah|roshni)$/i, "☀"],
  [/^(night|moon|midnight|dark|raat|chaand)$/i, "🌙"],
  [/^(star|stars|taara|taare)$/i, "★"],
  [/^(love|heart|soul|dil|pyaar|ishq)$/i, "♥"],
  [/^(song|music|sing|melody|tune|beat|needle|gaana)$/i, "♪"],
  [/^(rain|tears|drop|baarish)$/i, "💧"],
  [/^(fire|burn|flame|aag)$/i, "🔥"],
  [/^(time|clock|wait|waqt)$/i, "◷"],
];

function getPic(word) {
  const clean = String(word || "").replace(/[.,!?;:'"()[\]]/g, "");
  for (const [re, glyph] of WORD_PICTURE_MAP) {
    if (re.test(clean)) return glyph;
  }
  return "";
}

function hashSigned(seed) {
  const s = Math.sin(seed * 91.3458 + 17.13) * 47453.5453;
  const f = s - Math.floor(s);
  return f * 2 - 1; // [-1, 1]
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Immediate responsive launch with silky cubic deceleration (zero dead frame or tail stall)
function whipSpring(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.pow(1 - t, 3.15);
}

// Crisp launch-only echo fading cleanly before mid-flight
function whipVelocity(t) {
  if (t <= 0.01 || t >= 0.42) return 0;
  const norm = Math.sin(((t - 0.01) / 0.41) * Math.PI);
  return clamp(norm, 0, 1);
}

function flattenTrackWords(lines) {
  const flat = [];
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const words = line.words && line.words.length > 0 ? line.words : [];
    for (let wi = 0; wi < words.length; wi++) {
      flat.push({
        globalIdx: flat.length,
        word: words[wi].word || "",
        start_ms: words[wi].start_ms ?? line.time_ms ?? 0,
      });
    }
  }
  return flat;
}

export class BigWordsEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.coverMask = new CoverMaskCache(isPreview);
    this.canvas = null;

    this.lastTrackSig = "";
    this.flatWords = [];
    this.activeIdx = -1;
    this.prevIdx = -1;

    this.animStartMs = 0;
    this.isAnimating = false;
    this.lastDrawSig = "";
    this.lastRenderAt = 0;
    this.fitCache = new Map();
    this.fitCacheDim = "";
  }

  ensureCanvas() {
    if (!this.canvas || !this.contentEl.contains(this.canvas)) {
      this.contentEl.innerHTML = `<canvas class="le-bw-canvas"></canvas>`;
      this.canvas = this.contentEl.querySelector(".le-bw-canvas");
      this.lastDrawSig = "";
    }
    return this.canvas;
  }

  reset() {
    this.canvas = null;
    this.lastDrawSig = "";
    this.activeIdx = -1;
    this.prevIdx = -1;
    this.isAnimating = false;
  }

  render({
    stageRect,
    activeLines,
    positionMs,
    nowMs,
    config,
    textColor,
    isLightBg,
    bg = "black",
    thumbnailUrl = null,
    trackTitle = "",
    trackArtist = "",
  }) {
    const perfMode = config.performance_mode || "best";
    const wantCoverMask =
      Boolean(config.lyrics_cover_inside_words) && (bg === "black" || bg === "white");
    const coverSrc = wantCoverMask
      ? this.coverMask.getSource(thumbnailUrl, trackTitle, trackArtist)
      : null;
    const coverInsideActive = Boolean(coverSrc);

    if (perfMode === "light" && (this.isAnimating || coverInsideActive) && nowMs - this.lastRenderAt < 32) {
      return;
    }

    const canvas = this.ensureCanvas();
    if (!canvas) return;

    const w = Math.max(160, Math.round(stageRect.width));
    const h = Math.max(80, Math.round(stageRect.height));
    const baseDpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const dpr =
      perfMode === "light"
        ? Math.max(0.75, baseDpr * 0.7)
        : perfMode === "balanced"
        ? Math.max(1.0, baseDpr * 0.9)
        : Math.max(1.0, baseDpr);

    const targetW = Math.max(1, Math.round(w * dpr));
    const targetH = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      this.lastDrawSig = "";
    }

    // Track change detection
    const firstText = activeLines[0]?.text || "";
    const lastText = activeLines[activeLines.length - 1]?.text || "";
    const trackSig = `${activeLines.length}:${firstText}:${lastText}`;
    const trackChanged = trackSig !== this.lastTrackSig;
    if (trackChanged) {
      this.lastTrackSig = trackSig;
      this.flatWords = flattenTrackWords(activeLines);
      this.activeIdx = -1;
      this.prevIdx = -1;
      this.isAnimating = false;
      this.fitCache.clear();
    }

    if (!this.flatWords.length) return;

    // Locate current global word index
    let nextGlobalIdx = 0;
    for (let i = 0; i < this.flatWords.length; i++) {
      if (this.flatWords[i].start_ms <= positionMs + 60) {
        nextGlobalIdx = i;
      } else {
        break;
      }
    }

    if (this.activeIdx === -1 || trackChanged) {
      this.activeIdx = nextGlobalIdx;
      this.prevIdx = nextGlobalIdx;
      this.isAnimating = false;
    } else if (nextGlobalIdx !== this.activeIdx) {
      const continuousStep =
        nextGlobalIdx > this.activeIdx && nextGlobalIdx - this.activeIdx <= 2;
      const loopRestart =
        nextGlobalIdx === 0 && this.activeIdx >= Math.max(0, this.flatWords.length - 2);
      this.prevIdx = this.activeIdx;
      this.activeIdx = nextGlobalIdx;
      if (continuousStep || loopRestart) {
        const wordStart = this.flatWords[nextGlobalIdx]?.start_ms ?? positionMs;
        const headStart = clamp(positionMs + 60 - wordStart, 14, 34);
        this.animStartMs = nowMs - headStart;
        this.isAnimating = true;
      } else {
        this.isAnimating = false;
      }
    }

    let rawT = 1;
    if (this.isAnimating) {
      rawT = clamp((nowMs - this.animStartMs) / TRANSITION_MS, 0, 1);
      if (rawT >= 1) {
        this.isAnimating = false;
        rawT = 1;
      }
    }

    const scatterPct = Number(config.lyrics_scatter ?? 40) / 100;
    const tiltPct = Number(config.lyrics_tilt ?? 35) / 100;
    const showPics = Boolean(config.lyrics_pictures);

    const staticSig = `${targetW}x${targetH}|${perfMode}|${textColor}|${isLightBg}|${this.activeIdx}|${scatterPct}|${tiltPct}|${showPics}|${coverInsideActive}`;
    if (!this.isAnimating && !coverInsideActive && staticSig === this.lastDrawSig) {
      return;
    }
    this.lastDrawSig = this.isAnimating || coverInsideActive ? "" : staticSig;
    this.lastRenderAt = nowMs;

    const outCtx = canvas.getContext("2d");
    if (!outCtx) return;

    const maskCtx = coverInsideActive
      ? this.coverMask.prepareMaskCanvas(targetW, targetH, dpr)
      : null;
    const ctx = maskCtx || outCtx;

    if (!maskCtx) {
      outCtx.save();
      outCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      outCtx.clearRect(0, 0, w, h);
    }

    // Base geometry sizing matching vertical 3-word hierarchy
    const textScale = getLyricsTextScale(config);
    const activeFontStack = resolveLyricsFontStack(config?.lyrics_font);
    const heroRefPx = clamp(
      Math.min(w * 0.175, h * 0.34),
      this.isPreview ? 22 : 52,
      this.isPreview ? 50 : 210
    ) * textScale;
    const centerY = h * 0.5;
    const topY = centerY - heroRefPx * 0.86;
    const botY = centerY + heroRefPx * 0.88;
    const whipOutY = topY - heroRefPx * 0.82;
    const whipInY = botY + heroRefPx * 0.82;

    const maxCenterWidth = w * 0.82;
    const maxSideWidth = w * 0.78;
    const maxScatterSide = (this.isPreview ? 38 : w * 0.15) * scatterPct;
    const maxScatterCenter = (this.isPreview ? 7 : w * 0.025) * scatterPct;

    const slotOffsetX = (wordIdx, role) => {
      if (scatterPct <= 0.001) return 0;
      const altSign = wordIdx % 2 === 0 ? -1 : 1;
      const jitter = 0.45 + Math.abs(hashSigned(wordIdx + 3)) * 0.55;
      if (role === 0) {
        return hashSigned(wordIdx * 13.7) * maxScatterCenter;
      }
      // Opposite alternating stagger between Top (-1) and Bottom (+1) for editorial rhythm
      return altSign * jitter * maxScatterSide;
    };

    const slotTiltDeg = (wordIdx, role) => {
      if (tiltPct <= 0.001) return 0;
      const base = hashSigned(wordIdx * 7.31) * 3.8 * tiltPct;
      if (role === 0) return base * 0.25;
      if (role === 1) return base * 0.9;
      return base * 0.7;
    };

    const dimKey = `${w}x${h}|${activeFontStack}`;
    if (dimKey !== this.fitCacheDim) {
      this.fitCacheDim = dimKey;
      this.fitCache.clear();
    }

    const fitWordSize = (wordStr, desiredPx, fontWeight, isItalic, maxW) => {
      if (!wordStr) return desiredPx;
      const key = `${wordStr}|${desiredPx.toFixed(1)}|${fontWeight}|${isItalic ? 1 : 0}|${maxW.toFixed(0)}`;
      const cached = this.fitCache.get(key);
      if (cached !== undefined) return cached;
      ctx.font = `${isItalic ? "italic " : ""}${fontWeight} ${desiredPx.toFixed(1)}px ${activeFontStack}`;
      const width = ctx.measureText(wordStr).width;
      const fitted = width <= maxW || width <= 1 ? desiredPx : desiredPx * (maxW / width);
      if (this.fitCache.size > 240) this.fitCache.clear();
      this.fitCache.set(key, fitted);
      return fitted;
    };

    const displayLabel = (idx) => {
      if (idx < 0 || idx >= this.flatWords.length) return "";
      const raw = this.flatWords[idx].word;
      if (!showPics) return raw;
      const pic = getPic(raw);
      return pic ? `${raw} ${pic}` : raw;
    };

    const s = whipSpring(rawT);
    const v = this.isAnimating ? whipVelocity(rawT) : 0;

    // Ghost layer setup per Performance Mode (zero expensive Skia ctx.filter stalls)
    const ghostAlphas =
      perfMode === "light"
        ? []
        : perfMode === "balanced"
        ? GHOST_ALPHAS_BALANCED
        : GHOST_ALPHAS_BEST;

    const drawStyledWord = ({
      text,
      x,
      y,
      pxSize,
      weight,
      italicSkew,
      alpha,
      tiltDeg,
      vyDir,
      vxDir,
    }) => {
      if (!text || alpha <= 0.01) return;

      ctx.font = `${Math.round(weight)} ${pxSize.toFixed(1)}px ${activeFontStack}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = coverInsideActive ? "#ffffff" : textColor;

      // Clamp X cleanly after measuring width so staggered words never clip edges
      const measuredW = ctx.measureText(text).width;
      const halfW = measuredW * 0.5;
      const safeX = clamp(x, halfW + 10, Math.max(halfW + 10, w - halfW - 10));

      const dynamicLean = v * 2.6 * tiltPct * (hashSigned(text.length * 5.1) >= 0 ? 1 : -1);
      const totalRad = ((tiltDeg + dynamicLean) * Math.PI) / 180;

      // Fast GPU-friendly ghost echoes during peak launch speed (no filter allocation stalls)
      if (v > 0.06 && ghostAlphas.length > 0) {
        const trailScale = (this.isPreview ? 3.5 : 8) * v;
        for (let g = ghostAlphas.length - 1; g >= 0; g--) {
          const step = g + 1;
          const gx = safeX - vxDir * trailScale * step * 0.35;
          const gy = y - vyDir * trailScale * step * 0.65;
          const gAlpha = clamp(alpha * ghostAlphas[g] * v, 0, 0.13);
          if (gAlpha <= 0.01) continue;

          ctx.save();
          ctx.globalAlpha = gAlpha;
          ctx.translate(gx, gy);
          if (totalRad !== 0) ctx.rotate(totalRad);
          if (italicSkew !== 0) ctx.transform(1, 0, italicSkew, 1, 0, 0);
          ctx.fillText(text, 0, 0);
          ctx.restore();
        }
      }

      // Always keep primary text razor-crisp; avoid expensive shadowBlur passes during active motion
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      if (!isLightBg && !coverInsideActive && !this.isAnimating) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
        ctx.shadowBlur = this.isPreview ? 6 : 12;
        ctx.shadowOffsetY = this.isPreview ? 1.5 : 3;
      }
      ctx.fillStyle = coverInsideActive ? "#ffffff" : textColor;
      ctx.translate(safeX, y);
      if (totalRad !== 0) ctx.rotate(totalRad);
      if (italicSkew !== 0) ctx.transform(1, 0, italicSkew, 1, 0, 0);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };

    const prevAlpha = coverInsideActive ? 0.55 : isLightBg ? 0.5 : 0.48;
    const nextAlpha = coverInsideActive ? 0.85 : 0.92;
    const topTargetPx = heroRefPx * 0.34;
    const botTargetPx = heroRefPx * 0.38;

    const currIdx = this.activeIdx;
    const stepForward = this.isAnimating && currIdx !== this.prevIdx;

    if (!stepForward) {
      // Settled 3-word stack (0px blur, razor sharp)
      const prevStr = displayLabel(currIdx - 1);
      const currStr = displayLabel(currIdx);
      const nextStr = displayLabel(currIdx + 1);

      drawStyledWord({
        text: prevStr,
        x: w * 0.5 + slotOffsetX(currIdx - 1, -1),
        y: topY,
        pxSize: fitWordSize(prevStr, topTargetPx, 800, false, maxSideWidth),
        weight: 800,
        italicSkew: 0,
        alpha: prevAlpha,
        tiltDeg: slotTiltDeg(currIdx - 1, -1),
        vyDir: 0,
        vxDir: 0,
      });

      drawStyledWord({
        text: currStr,
        x: w * 0.5 + slotOffsetX(currIdx, 0),
        y: centerY,
        pxSize: fitWordSize(currStr, heroRefPx, 900, false, maxCenterWidth),
        weight: 900,
        italicSkew: 0,
        alpha: 1,
        tiltDeg: slotTiltDeg(currIdx, 0),
        vyDir: 0,
        vxDir: 0,
      });

      drawStyledWord({
        text: nextStr,
        x: w * 0.5 + slotOffsetX(currIdx + 1, 1),
        y: botY,
        pxSize: fitWordSize(nextStr, botTargetPx, 800, true, maxSideWidth),
        weight: 800,
        italicSkew: -0.18,
        alpha: nextAlpha,
        tiltDeg: slotTiltDeg(currIdx + 1, 1),
        vyDir: 0,
        vxDir: 0,
      });
    } else {
      // Continuous Upward Whip Promotion across 4 words:
      // 1) currIdx - 2: Old Top -> whips out upward
      // 2) currIdx - 1: Old Center -> whips into Top
      // 3) currIdx:     Old Bottom -> whips UP into Center (scales up, un-italicizes)
      // 4) currIdx + 1: New Upcoming -> whips in into Bottom (bold italic)
      const outIdx = currIdx - 2;
      const toTopIdx = currIdx - 1;
      const toCenterIdx = currIdx;
      const inBotIdx = currIdx + 1;

      const sOut = displayLabel(outIdx);
      if (sOut) {
        const startX = w * 0.5 + slotOffsetX(outIdx, -1);
        const tPxOut = fitWordSize(sOut, topTargetPx, 800, false, maxSideWidth);
        drawStyledWord({
          text: sOut,
          x: startX,
          y: lerp(topY, whipOutY, s),
          pxSize: tPxOut * lerp(1, 0.78, s),
          weight: 800,
          italicSkew: 0,
          alpha: lerp(prevAlpha, 0, clamp(s * 1.25, 0, 1)),
          tiltDeg: slotTiltDeg(outIdx, -1),
          vyDir: -1,
          vxDir: 0,
        });
      }

      const sToTop = displayLabel(toTopIdx);
      if (sToTop) {
        const x0 = w * 0.5 + slotOffsetX(toTopIdx, 0);
        const x1 = w * 0.5 + slotOffsetX(toTopIdx, -1);
        const cPx = fitWordSize(sToTop, heroRefPx, 900, false, maxCenterWidth);
        const tPx = fitWordSize(sToTop, topTargetPx, 800, false, maxSideWidth);
        drawStyledWord({
          text: sToTop,
          x: lerp(x0, x1, s),
          y: lerp(centerY, topY, s),
          pxSize: lerp(cPx, tPx, s),
          weight: lerp(900, 800, s),
          italicSkew: 0,
          alpha: lerp(1.0, prevAlpha, s),
          tiltDeg: lerp(slotTiltDeg(toTopIdx, 0), slotTiltDeg(toTopIdx, -1), s),
          vyDir: -1,
          vxDir: Math.sign(x1 - x0) * 0.35,
        });
      }

      const sToCenter = displayLabel(toCenterIdx);
      if (sToCenter) {
        const x0 = w * 0.5 + slotOffsetX(toCenterIdx, 1);
        const x1 = w * 0.5 + slotOffsetX(toCenterIdx, 0);
        const bPx = fitWordSize(sToCenter, botTargetPx, 800, true, maxSideWidth);
        const cPx = fitWordSize(sToCenter, heroRefPx, 900, false, maxCenterWidth);
        drawStyledWord({
          text: sToCenter,
          x: lerp(x0, x1, s),
          y: lerp(botY, centerY, s),
          pxSize: lerp(bPx, cPx, s),
          weight: lerp(800, 900, s),
          italicSkew: lerp(-0.18, 0, clamp(s * 1.1, 0, 1)),
          alpha: lerp(nextAlpha, 1.0, s),
          tiltDeg: lerp(slotTiltDeg(toCenterIdx, 1), slotTiltDeg(toCenterIdx, 0), s),
          vyDir: -1,
          vxDir: Math.sign(x1 - x0) * 0.35,
        });
      }

      const sInBot = displayLabel(inBotIdx);
      if (sInBot) {
        const xEnd = w * 0.5 + slotOffsetX(inBotIdx, 1);
        const bPxIn = fitWordSize(sInBot, botTargetPx, 800, true, maxSideWidth);
        drawStyledWord({
          text: sInBot,
          x: xEnd,
          y: lerp(whipInY, botY, s),
          pxSize: bPxIn * lerp(0.84, 1, s),
          weight: 800,
          italicSkew: -0.18,
          alpha: lerp(0, nextAlpha, clamp(s * 1.15, 0, 1)),
          tiltDeg: slotTiltDeg(inBotIdx, 1),
          vyDir: -1,
          vxDir: 0,
        });
      }
    }

    if (maskCtx && coverSrc) {
      this.coverMask.applyAlbumCoverMask(maskCtx, coverSrc, w, h, nowMs);
      outCtx.save();
      outCtx.setTransform(1, 0, 0, 1, 0, 0);
      outCtx.clearRect(0, 0, targetW, targetH);
      if (!this.isAnimating) {
        outCtx.shadowColor = isLightBg ? "rgba(0, 0, 0, 0.14)" : "rgba(0, 0, 0, 0.32)";
        outCtx.shadowBlur = this.isPreview ? 4 : 8;
      }
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = "high";
      outCtx.drawImage(this.coverMask.maskCanvas, 0, 0);
      outCtx.restore();
    } else {
      outCtx.restore();
    }
  }
}
