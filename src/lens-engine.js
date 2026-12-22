import { CoverMaskCache } from "./cover-mask-helper.js";
import { getLyricsTextScale, resolveLyricsFontStack } from "./lyrics-font.js";

const FONT_STACK = `"Inter", "SF Pro Display", "Segoe UI Variable", "Segoe UI", "Nirmala UI", system-ui, -apple-system, sans-serif`;
const TRANSITION_MS = 175;
const GHOST_ALPHAS_BEST = [0.09, 0.03];
const GHOST_ALPHAS_BALANCED = [0.055];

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
  const s = Math.sin(seed * 73.156 + 19.37) * 43758.5453;
  const f = s - Math.floor(s);
  return f * 2 - 1;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Fast responsive cubic-like whip with immediate launch & zero sticky tail
function whipEase(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.pow(1 - t, 3.1);
}

// Launch-only velocity window fading cleanly before deceleration so trails never stick
function whipVelocity(t) {
  if (t <= 0.01 || t >= 0.40) return 0;
  return clamp(Math.sin(((t - 0.01) / 0.39) * Math.PI), 0, 1);
}

function flattenLensWords(lines) {
  const flat = [];
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const words = line.words && line.words.length > 0 ? line.words : [];
    for (let wi = 0; wi < words.length; wi++) {
      const wordText = words[wi].word || "";
      const cleanLen = wordText.replace(/[^\p{L}\p{N}]/gu, "").length;
      const isSpotlight = wi === 0 || cleanLen >= 7;
      flat.push({
        globalIdx: flat.length,
        word: wordText,
        start_ms: words[wi].start_ms ?? line.time_ms ?? 0,
        isSpotlight,
      });
    }
  }
  return flat;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Fast GPU barrel distortion + zero-cost optical edge/transit softness
const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_k;
uniform float u_motion_blur;
varying vec2 v_uv;

vec4 sampleSafe(vec2 uv) {
  if (uv.x < 0.001 || uv.x > 0.999 || uv.y < 0.001 || uv.y > 0.999) {
    return vec4(0.0);
  }
  return texture2D(u_tex, uv);
}

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float r2 = dot(p, p);
  vec2 distorted_p = p * (1.0 + u_k * r2);
  vec2 sampleUv = distorted_p * 0.5 + 0.5;

  vec4 col = sampleSafe(sampleUv);
  float r = sqrt(r2);

  // Subtle GPU-accelerated optical softness near edges or peak launch (0px locked in center)
  float edgeT = smoothstep(0.76, 1.36, r) * step(0.01, u_k);
  float centerProtect = smoothstep(0.18, 0.62, abs(p.y));
  float blurAmt = max(edgeT * 0.0028 * (u_k * 6.25), u_motion_blur * centerProtect * 0.0032);

  if (blurAmt > 0.0002) {
    vec2 stepV = vec2(0.0, blurAmt);
    vec2 stepH = vec2(blurAmt * 0.6, 0.0);
    vec4 s1 = sampleSafe(sampleUv - stepV);
    vec4 s2 = sampleSafe(sampleUv + stepV);
    vec4 s3 = sampleSafe(sampleUv - stepH);
    vec4 s4 = sampleSafe(sampleUv + stepH);
    col = col * 0.48 + (s1 + s2 + s3 + s4) * 0.13;
  }

  col *= (1.0 - 0.11 * smoothstep(0.9, 1.42, r) * step(0.01, u_k));
  gl_FragColor = col;
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export class LensEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.coverMask = new CoverMaskCache(isPreview);

    this.outCanvas = null;
    this.canvasMode = "";
    this.offCanvas = document.createElement("canvas");
    this.gl = null;
    this.glProgram = null;
    this.glTex = null;
    this.texAllocW = 0;
    this.texAllocH = 0;
    this.uTexLoc = null;
    this.uKLoc = null;
    this.uBlurLoc = null;
    this.useWebGL = false;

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

  ensureCanvas(allowWebGL) {
    const desiredMode = allowWebGL ? "webgl" : "2d";
    if (
      !this.outCanvas ||
      !this.contentEl.contains(this.outCanvas) ||
      this.canvasMode !== desiredMode
    ) {
      this.contentEl.innerHTML = `<canvas class="le-lens-canvas"></canvas>`;
      this.outCanvas = this.contentEl.querySelector(".le-lens-canvas");
      this.canvasMode = desiredMode;
      this.gl = null;
      this.glProgram = null;
      this.glTex = null;
      this.texAllocW = 0;
      this.texAllocH = 0;
      this.useWebGL = false;
      this.lastDrawSig = "";
    }
    if (!this.outCanvas) return null;

    if (allowWebGL && !this.gl && !this.useWebGL) {
      const ctx =
        this.outCanvas.getContext("webgl2", {
          alpha: true,
          premultipliedAlpha: true,
          antialias: true,
        }) ||
        this.outCanvas.getContext("webgl", {
          alpha: true,
          premultipliedAlpha: true,
          antialias: true,
        });

      if (ctx) {
        const ok = this.initWebGL(ctx);
        if (ok) {
          this.gl = ctx;
          this.useWebGL = true;
        } else {
          this.contentEl.innerHTML = `<canvas class="le-lens-canvas"></canvas>`;
          this.outCanvas = this.contentEl.querySelector(".le-lens-canvas");
          this.canvasMode = "2d";
        }
      }
    }

    return this.outCanvas;
  }

  initWebGL(gl) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return false;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      return false;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.glProgram = prog;
    this.glTex = tex;
    this.uTexLoc = gl.getUniformLocation(prog, "u_tex");
    this.uKLoc = gl.getUniformLocation(prog, "u_k");
    this.uBlurLoc = gl.getUniformLocation(prog, "u_motion_blur");
    return true;
  }

  reset() {
    this.outCanvas = null;
    this.canvasMode = "";
    this.gl = null;
    this.glProgram = null;
    this.glTex = null;
    this.texAllocW = 0;
    this.texAllocH = 0;
    this.useWebGL = false;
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

    const wantWebGL = perfMode !== "light";
    const canvas = this.ensureCanvas(wantWebGL);
    if (!canvas) return;

    const w = Math.max(160, Math.round(stageRect.width));
    const h = Math.max(80, Math.round(stageRect.height));
    // Cap DPR cleanly to prevent 4K texture upload stalls while keeping crisp text
    const rawDpr = window.devicePixelRatio || 1;
    const maxDpr = this.isPreview ? 2 : 1.35;
    const baseDpr = Math.min(rawDpr, maxDpr);
    const dpr =
      perfMode === "light"
        ? Math.max(0.65, baseDpr * 0.6)
        : perfMode === "balanced"
        ? Math.max(0.75, baseDpr * 0.75)
        : baseDpr;

    const targetW = Math.max(1, Math.round(w * dpr));
    const targetH = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      this.lastDrawSig = "";
    }
    if (this.offCanvas.width !== targetW || this.offCanvas.height !== targetH) {
      this.offCanvas.width = targetW;
      this.offCanvas.height = targetH;
      this.texAllocW = 0;
      this.texAllocH = 0;
    }

    const firstText = activeLines[0]?.text || "";
    const lastText = activeLines[activeLines.length - 1]?.text || "";
    const trackSig = `${activeLines.length}:${firstText}:${lastText}`;
    const trackChanged = trackSig !== this.lastTrackSig;
    if (trackChanged) {
      this.lastTrackSig = trackSig;
      this.flatWords = flattenLensWords(activeLines);
      this.activeIdx = -1;
      this.prevIdx = -1;
      this.isAnimating = false;
      this.fitCache.clear();
    }

    if (!this.flatWords.length) return;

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
        const headStart = clamp(positionMs + 60 - wordStart, 14, 32);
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
    const glassPct = Number(config.lyrics_glass ?? 50) / 100;
    const showPics = Boolean(config.lyrics_pictures);

    if (perfMode === "light") {
      const deg = (glassPct * 4).toFixed(1);
      canvas.style.transform = `perspective(680px) scale(${(1 + glassPct * 0.04).toFixed(3)}) rotateX(${deg}deg)`;
    } else {
      canvas.style.transform = "";
    }

    const staticSig = `${targetW}x${targetH}|${perfMode}|${textColor}|${isLightBg}|${this.activeIdx}|${scatterPct}|${tiltPct}|${glassPct}|${showPics}|${coverInsideActive}`;
    if (!this.isAnimating && !coverInsideActive && staticSig === this.lastDrawSig) {
      return;
    }
    this.lastDrawSig = this.isAnimating || coverInsideActive ? "" : staticSig;
    this.lastRenderAt = nowMs;

    // 1. Fast CPU 2D Canvas pass (ZERO slow ctx.filter blurs so frame time stays <1.5ms!)
    const drawTarget = wantWebGL && this.useWebGL ? this.offCanvas : canvas;
    const ctx = drawTarget.getContext("2d");
    if (!ctx) return;

    const maskCtx = coverInsideActive
      ? this.coverMask.prepareMaskCanvas(targetW, targetH, dpr)
      : null;
    const wordCtx = maskCtx || ctx;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const textScale = getLyricsTextScale(config);
    const activeFontStack = resolveLyricsFontStack(config?.lyrics_font);
    const heroRefPx = clamp(
      Math.min(w * 0.17, h * 0.32),
      this.isPreview ? 21 : 50,
      this.isPreview ? 46 : 196
    ) * textScale;
    const centerY = h * 0.5;
    const topY = centerY - heroRefPx * 0.86;
    const botY = centerY + heroRefPx * 0.9;
    const whipOutY = topY - heroRefPx * 0.78;
    const whipInY = botY + heroRefPx * 0.78;

    const maxCenterWidth = w * 0.84;
    const maxSideWidth = w * 0.78;
    const maxScatterSide = (this.isPreview ? 34 : w * 0.14) * scatterPct;
    const maxScatterCenter = (this.isPreview ? 6 : w * 0.022) * scatterPct;

    const slotOffsetX = (wordIdx, role) => {
      if (scatterPct <= 0.001) return 0;
      const altSign = wordIdx % 2 === 0 ? -1 : 1;
      const jitter = 0.45 + Math.abs(hashSigned(wordIdx + 5)) * 0.55;
      if (role === 0) {
        return hashSigned(wordIdx * 11.3) * maxScatterCenter;
      }
      return altSign * jitter * maxScatterSide;
    };

    const slotTiltDeg = (wordIdx, role) => {
      if (tiltPct <= 0.001) return 0;
      const base = hashSigned(wordIdx * 5.71) * 3.2 * tiltPct;
      if (role === 0) return base * 0.25;
      return base * 0.8;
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

    const s = whipEase(rawT);
    const v = this.isAnimating ? whipVelocity(rawT) : 0;

    const ghostAlphas =
      perfMode === "light"
        ? []
        : perfMode === "balanced"
        ? GHOST_ALPHAS_BALANCED
        : GHOST_ALPHAS_BEST;

    const spotBg = isLightBg ? "rgba(0, 0, 0, 0.07)" : "rgba(255, 255, 255, 0.12)";
    const spotBorder = isLightBg ? "rgba(0, 0, 0, 0.06)" : "rgba(255, 255, 255, 0.18)";
    const nextBoxBg = isLightBg ? "rgba(0, 0, 0, 0.08)" : "rgba(255, 255, 255, 0.14)";

    const drawRoundRect = (x, y, rw, rh, rad) => {
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, rw, rh, rad);
      } else {
        ctx.rect(x, y, rw, rh);
      }
      ctx.closePath();
    };

    const drawLensWord = ({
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
      spotCardAlpha = 0,
      nextBoxAlpha = 0,
    }) => {
      if (!text || alpha <= 0.01) return;

      ctx.font = `${Math.round(weight)} ${pxSize.toFixed(1)}px ${activeFontStack}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const metrics = ctx.measureText(text);
      const textW = metrics.width;
      const boxPadX =
        spotCardAlpha > nextBoxAlpha
          ? (this.isPreview ? 10 : 26)
          : (this.isPreview ? 5 : 12);
      const halfTotalW = textW * 0.5 + boxPadX;
      const safeX = clamp(x, halfTotalW + 8, Math.max(halfTotalW + 8, w - halfTotalW - 8));

      const dynamicLean = v * 2.8 * tiltPct * (hashSigned(text.length * 4.3) >= 0 ? 1 : -1);
      const totalRad = ((tiltDeg + dynamicLean) * Math.PI) / 180;

      // Crisp, tight whisper ghost echoes ONLY at peak launch speed (no blur smudge)
      if (v > 0.08 && ghostAlphas.length > 0) {
        const trailScale = (this.isPreview ? 3.5 : 7.5) * v;
        for (let g = ghostAlphas.length - 1; g >= 0; g--) {
          const step = g + 1;
          const gx = safeX - vxDir * trailScale * step * 0.35;
          const gy = y - vyDir * trailScale * step * 0.65;
          const gAlpha = clamp(alpha * ghostAlphas[g] * v, 0, 0.12);
          if (gAlpha <= 0.01) continue;

          wordCtx.save();
          wordCtx.font = `${Math.round(weight)} ${pxSize.toFixed(1)}px ${activeFontStack}`;
          wordCtx.textAlign = "center";
          wordCtx.textBaseline = "middle";
          wordCtx.globalAlpha = gAlpha;
          wordCtx.fillStyle = coverInsideActive ? "#ffffff" : textColor;
          wordCtx.translate(gx, gy);
          if (totalRad !== 0) wordCtx.rotate(totalRad);
          if (italicSkew !== 0) wordCtx.transform(1, 0, italicSkew, 1, 0, 0);
          wordCtx.fillText(text, 0, 0);
          wordCtx.restore();
        }
      }

      // Highlight card / Tinted upcoming badge (always drawn cleanly onto offCanvas behind masked words)
      if (spotCardAlpha > 0.01 || nextBoxAlpha > 0.01) {
        const useSpot = spotCardAlpha >= nextBoxAlpha;
        const boxAlpha = Math.max(spotCardAlpha, nextBoxAlpha) * alpha;
        const padX = lerp(this.isPreview ? 5 : 12, this.isPreview ? 10 : 26, spotCardAlpha);
        const padY = lerp(this.isPreview ? 2 : 4, this.isPreview ? 4 : 12, spotCardAlpha);
        const radius = lerp(this.isPreview ? 2.5 : 4, this.isPreview ? 7 : 14, spotCardAlpha);
        const bw = textW + padX * 2;
        const bh = pxSize * 1.05 + padY * 2;

        ctx.save();
        ctx.globalAlpha = clamp(boxAlpha, 0, 1);
        ctx.translate(safeX, y);
        if (totalRad !== 0) ctx.rotate(totalRad);
        ctx.fillStyle = useSpot ? spotBg : nextBoxBg;
        drawRoundRect(-bw * 0.5, -bh * 0.5, bw, bh, radius);
        ctx.fill();
        if (useSpot && spotCardAlpha > 0.15) {
          ctx.strokeStyle = spotBorder;
          ctx.lineWidth = this.isPreview ? 0.8 : 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Crisp foreground word (optical softness handled on GPU for zero CPU lag)
      wordCtx.save();
      wordCtx.font = `${Math.round(weight)} ${pxSize.toFixed(1)}px ${activeFontStack}`;
      wordCtx.textAlign = "center";
      wordCtx.textBaseline = "middle";
      wordCtx.globalAlpha = clamp(alpha, 0, 1);
      wordCtx.fillStyle = coverInsideActive ? "#ffffff" : textColor;
      wordCtx.translate(safeX, y);
      if (totalRad !== 0) wordCtx.rotate(totalRad);
      if (italicSkew !== 0) wordCtx.transform(1, 0, italicSkew, 1, 0, 0);
      wordCtx.fillText(text, 0, 0);
      wordCtx.restore();
    };

    const prevAlpha = coverInsideActive ? 0.55 : isLightBg ? 0.5 : 0.48;
    const nextAlpha = coverInsideActive ? 0.85 : 0.92;
    const topTargetPx = heroRefPx * 0.34;
    const botTargetPx = heroRefPx * 0.38;

    const currIdx = this.activeIdx;
    const stepForward = this.isAnimating && currIdx !== this.prevIdx;

    if (!stepForward) {
      const prevStr = displayLabel(currIdx - 1);
      const currStr = displayLabel(currIdx);
      const nextStr = displayLabel(currIdx + 1);
      const currSpot = this.flatWords[currIdx]?.isSpotlight ? 1 : 0;

      drawLensWord({
        text: prevStr,
        x: w * 0.5 + slotOffsetX(currIdx - 1, -1),
        y: topY,
        pxSize: fitWordSize(prevStr, topTargetPx, 800, true, maxSideWidth),
        weight: 800,
        italicSkew: -0.12,
        alpha: prevAlpha,
        tiltDeg: slotTiltDeg(currIdx - 1, -1),
        vyDir: 0,
        vxDir: 0,
      });

      drawLensWord({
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
        spotCardAlpha: currSpot,
      });

      drawLensWord({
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
        nextBoxAlpha: 1,
      });
    } else {
      const outIdx = currIdx - 2;
      const toTopIdx = currIdx - 1;
      const toCenterIdx = currIdx;
      const inBotIdx = currIdx + 1;

      const sOut = displayLabel(outIdx);
      if (sOut) {
        const tPxOut = fitWordSize(sOut, topTargetPx, 800, true, maxSideWidth);
        drawLensWord({
          text: sOut,
          x: w * 0.5 + slotOffsetX(outIdx, -1),
          y: lerp(topY, whipOutY, s),
          pxSize: tPxOut * lerp(1, 0.82, s),
          weight: 800,
          italicSkew: -0.12,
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
        const tPx = fitWordSize(sToTop, topTargetPx, 800, true, maxSideWidth);
        const wasSpot = this.flatWords[toTopIdx]?.isSpotlight ? 1 : 0;
        drawLensWord({
          text: sToTop,
          x: lerp(x0, x1, s),
          y: lerp(centerY, topY, s),
          pxSize: lerp(cPx, tPx, s),
          weight: lerp(900, 800, s),
          italicSkew: lerp(0, -0.12, s),
          alpha: lerp(1.0, prevAlpha, s),
          tiltDeg: lerp(slotTiltDeg(toTopIdx, 0), slotTiltDeg(toTopIdx, -1), s),
          vyDir: -1,
          vxDir: Math.sign(x1 - x0) * 0.35,
          spotCardAlpha: wasSpot * lerp(1, 0, clamp(s * 1.35, 0, 1)),
        });
      }

      const sToCenter = displayLabel(toCenterIdx);
      if (sToCenter) {
        const x0 = w * 0.5 + slotOffsetX(toCenterIdx, 1);
        const x1 = w * 0.5 + slotOffsetX(toCenterIdx, 0);
        const bPx = fitWordSize(sToCenter, botTargetPx, 800, true, maxSideWidth);
        const cPx = fitWordSize(sToCenter, heroRefPx, 900, false, maxCenterWidth);
        const willSpot = this.flatWords[toCenterIdx]?.isSpotlight ? 1 : 0;
        drawLensWord({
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
          spotCardAlpha: willSpot * s,
          nextBoxAlpha: lerp(1, 0, clamp(s * 1.2, 0, 1)),
        });
      }

      const sInBot = displayLabel(inBotIdx);
      if (sInBot) {
        const bPxIn = fitWordSize(sInBot, botTargetPx, 800, true, maxSideWidth);
        drawLensWord({
          text: sInBot,
          x: w * 0.5 + slotOffsetX(inBotIdx, 1),
          y: lerp(whipInY, botY, s),
          pxSize: bPxIn * lerp(0.86, 1, s),
          weight: 800,
          italicSkew: -0.18,
          alpha: lerp(0, nextAlpha, clamp(s * 1.15, 0, 1)),
          tiltDeg: slotTiltDeg(inBotIdx, 1),
          vyDir: -1,
          vxDir: 0,
          nextBoxAlpha: clamp(s * 1.15, 0, 1),
        });
      }
    }

    if (maskCtx && coverSrc) {
      this.coverMask.applyAlbumCoverMask(maskCtx, coverSrc, w, h, nowMs);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.coverMask.maskCanvas, 0, 0);
      ctx.restore();
    }

    ctx.restore();

    // 2. GPU WebGL barrel lens + optical focus-pull shader
    if (wantWebGL && this.useWebGL && this.gl) {
      this.renderWebGLBarrel(targetW, targetH, glassPct, v * (0.4 + glassPct * 0.6));
    }
  }

  renderWebGLBarrel(w, h, glassPct, motionBlur) {
    const gl = this.gl;
    if (!gl || !this.glProgram || !this.glTex) return;

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.glProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    if (this.texAllocW !== w || this.texAllocH !== h) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.offCanvas);
      this.texAllocW = w;
      this.texAllocH = h;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.offCanvas);
    }

    const k = clamp(glassPct, 0, 1) * 0.16;
    gl.uniform1i(this.uTexLoc, 0);
    gl.uniform1f(this.uKLoc, k);
    gl.uniform1f(this.uBlurLoc, clamp(motionBlur, 0, 1));
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
}
