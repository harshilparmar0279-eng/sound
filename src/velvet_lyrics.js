// Dreamy Duotone Editorial & Heart-Iris Kinetic Type synced lyrics renderer ("Velvet" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_VELVET_RAW = [
  { time_ms: 0, end_ms: 2100, text: "Saanwali Si Soorat" },
  { time_ms: 2250, end_ms: 3650, text: "Thumak" },
  // > 1.4s pause triggers Concentric Heart Iris Wipe + polarity flip
  { time_ms: 5300, end_ms: 7100, text: "billori" },
  { time_ms: 7250, end_ms: 9800, text: "Wo Lage Manne Bhaave Khoob" },
];

export const SAMPLE_VELVET_DURATION_MS = 10400;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildWordsForLine(line) {
  if (line.words && line.words.length > 0) return line.words;
  const tokens = String(line.text || "").split(/\s+/).filter(Boolean);
  const start = Number(line.time_ms) || 0;
  const end = Math.max(start + 450, Number(line.end_ms) || start + 2600);
  const dur = Math.max(350, end - start);
  const totalWeight = tokens.reduce((acc, w) => acc + w.length + 1, 0) || 1;
  let acc = 0;
  return tokens.map((w, idx) => {
    const start_ms = start + Math.round((dur * acc) / totalWeight);
    acc += w.length + 1;
    const w_end = idx + 1 === tokens.length ? end : start + Math.round((dur * acc) / totalWeight);
    return { word: w, start_ms, end_ms: Math.max(start_ms + 70, w_end) };
  });
}

function parseHexToRgb(hex) {
  const clean = String(hex || "").trim().replace("#", "");
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 212,
      g: parseInt(clean.slice(2, 4), 16) || 180,
      b: parseInt(clean.slice(4, 6), 16) || 190,
    };
  }
  return { r: 212, g: 180, b: 190 };
}

function deriveDuotonePair(config, textColor, albumRgb, hasArtwork) {
  if (config.lyrics_color && config.lyrics_color !== "album") {
    const c = parseHexToRgb(textColor);
    return {
      dark: `rgb(${Math.round(c.r * 0.14)}, ${Math.round(c.g * 0.12)}, ${Math.round(c.b * 0.16)})`,
      light: `rgb(${Math.round(c.r * 0.65 + 90)}, ${Math.round(c.g * 0.65 + 85)}, ${Math.round(c.b * 0.65 + 90)})`,
    };
  }
  if (hasArtwork && albumRgb) {
    const [r, g, b] = albumRgb;
    return {
      dark: `rgb(${Math.round(r * 0.15 + 10)}, ${Math.round(g * 0.13 + 8)}, ${Math.round(b * 0.17 + 12)})`,
      light: `rgb(${Math.round(r * 0.48 + 130)}, ${Math.round(g * 0.48 + 118)}, ${Math.round(b * 0.48 + 124)})`,
    };
  }
  return { dark: "#141016", light: "#d4b4be" };
}

function replaceLatinDots(text) {
  // Replace lowercase i/j with dotless forms + crisp 4-point sparkle in sculptural mode
  return String(text || "").replace(/i/g, "ı✦").replace(/j/g, "ȷ✦");
}

function drawHeartPath(ctx, cx, cy, scale) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + 5.5 * scale);
  ctx.bezierCurveTo(cx - 11 * scale, cy - 2 * scale, cx - 10.5 * scale, cy - 11 * scale, cx, cy - 5.2 * scale);
  ctx.bezierCurveTo(cx + 10.5 * scale, cy - 11 * scale, cx + 11 * scale, cy - 2 * scale, cx, cy + 5.5 * scale);
  ctx.closePath();
}

export class VelvetEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.rootEl = null;
    this.canvas = null;
    this.ctx = null;
    this.typeHost = null;
    this.lastTypeSig = "";
    this.lastFrameMs = 0;
    this.wipeStartMs = -1;
    this.lastWipeKey = "";
    this.stars = Array.from({ length: 20 }, (_, i) => ({
      x: ((i * 73 + 17) % 100) / 100,
      y: ((i * 41 + 29) % 100) / 100,
      r: 1.2 + (i % 4) * 0.65,
      speed: 0.7 + (i % 5) * 0.35,
      phase: i * 0.9,
    }));
  }

  reset() {
    this.rootEl = null;
    this.canvas = null;
    this.ctx = null;
    this.typeHost = null;
    this.lastTypeSig = "";
    this.wipeStartMs = -1;
    this.lastWipeKey = "";
  }

  ensureDom(stageRect) {
    if (!this.rootEl || !this.contentEl.contains(this.rootEl)) {
      this.contentEl.innerHTML = `
        <div class="le-velvet-root ${this.isPreview ? "is-preview" : ""}">
          <canvas class="le-velvet-canvas"></canvas>
          <div class="le-velvet-type"></div>
        </div>
      `;
      this.rootEl = this.contentEl.querySelector(".le-velvet-root");
      this.canvas = this.contentEl.querySelector(".le-velvet-canvas");
      this.ctx = this.canvas?.getContext("2d") || null;
      this.typeHost = this.contentEl.querySelector(".le-velvet-type");
    }
    if (!this.canvas || !this.ctx || !this.rootEl) return null;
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

  render({ stageRect, activeLines, positionMs, nowMs, config, textColor, albumRgb, bg, hasArtwork, fft }) {
    const perfMode = config.performance_mode || "best";
    const minFrameMs = perfMode === "light" ? 32 : 14;
    if (nowMs - this.lastFrameMs < minFrameMs) return;
    this.lastFrameMs = nowMs;

    const dims = this.ensureDom(stageRect);
    if (!dims || !activeLines || activeLines.length === 0) return;
    const { w, h } = dims;
    const ctx = this.ctx;

    const pair = deriveDuotonePair(config, textColor, albumRgb, hasArtwork);
    const glitchPct = Math.max(0, Math.min(100, Number(config.lyrics_glitch ?? 55))) / 100;
    const heartWipeOn = config.lyrics_heart_wipe !== false;
    const bass = Number(fft?.bass || 0);

    // Find active line & detect inter-verse gap > 1.4s for Heart Iris Wipe
    let lineIdx = 0;
    let inPauseGap = false;
    for (let i = 0; i < activeLines.length; i++) {
      const tMs = Number(activeLines[i].time_ms) || 0;
      if (tMs <= positionMs + 60) {
        lineIdx = i;
      } else {
        const prevEnd = i > 0 ? Number(activeLines[i - 1].end_ms) || Number(activeLines[i - 1].time_ms) + 2200 : 0;
        if (tMs - prevEnd > 1400 && positionMs > prevEnd + 80) {
          inPauseGap = true;
        }
        break;
      }
    }

    const currLine = activeLines[lineIdx] || activeLines[0];
    const words = buildWordsForLine(currLine);
    const isDarkPhase = Math.floor(lineIdx / 2) % 2 === 0;
    const fg = isDarkPhase ? pair.light : pair.dark;
    const bgTone = isDarkPhase ? pair.dark : pair.light;

    const translucentBg = bg === "cover" || bg === "aura" || bg === "live";
    this.rootEl.style.background = translucentBg ? "transparent" : bgTone;
    this.rootEl.style.setProperty("--velvet-fg", fg);
    this.rootEl.style.setProperty("--velvet-bg", bgTone);
    this.rootEl.style.setProperty("--velvet-glitch", `${(glitchPct * (this.isPreview ? 3.5 : 8)).toFixed(1)}px`);

    // Trigger Concentric Heart Iris Wipe on pause > 1.4s
    const wipeKey = `wipe:${lineIdx}`;
    if (heartWipeOn && inPauseGap && this.lastWipeKey !== wipeKey) {
      this.lastWipeKey = wipeKey;
      this.wipeStartMs = nowMs;
    }

    // Draw Canvas layer: Twinkling Starfield + Bottom Anchor Star + Concentric Heart Wipe
    ctx.clearRect(0, 0, w, h);
    const tSec = nowMs * 0.001;
    const starCount = perfMode === "light" ? 12 : 20;

    for (let i = 0; i < starCount; i++) {
      const s = this.stars[i];
      const sx = ((s.x + tSec * 0.008 * s.speed) % 1) * w;
      const sy = ((s.y + Math.sin(tSec * 0.4 + s.phase) * 0.015 + 1) % 1) * h;
      const tw = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(tSec * s.speed * 2.2 + s.phase));
      const rad = s.r * (this.isPreview ? 0.7 : 1.15);
      const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 3);
      rg.addColorStop(0, fg);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save();
      ctx.globalAlpha = tw;
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(sx, sy, rad * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Bottom Anchor Star (★)
    const starScale = (this.isPreview ? 0.55 : 1) * (1 + bass * 0.28);
    const starTilt = Math.sin(tSec * 1.4) * 0.14;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.92);
    ctx.rotate(starTilt);
    ctx.scale(starScale, starScale);
    ctx.fillStyle = fg;
    ctx.font = `700 ${this.isPreview ? 14 : 20}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★", 0, 0);
    ctx.restore();

    // Concentric Heart Iris Wipe (4 nested rings)
    if (heartWipeOn && this.wipeStartMs >= 0) {
      const elapsed = nowMs - this.wipeStartMs;
      if (elapsed <= 650) {
        const p = elapsed / 650;
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const baseScale = 0.15 + ease * (this.isPreview ? 14 : 36);
        for (let r = 3; r >= 0; r--) {
          const ringScale = baseScale * (1 - r * 0.18);
          if (ringScale <= 0) continue;
          ctx.save();
          ctx.fillStyle = r % 2 === 0 ? pair.light : pair.dark;
          ctx.globalAlpha = Math.max(0, 1 - ease * 0.85);
          drawHeartPath(ctx, w * 0.5, h * 0.5, ringScale);
          ctx.fill();
          ctx.restore();
        }
      } else {
        this.wipeStartMs = -1;
      }
    }

    // Select one of the 4 editorial typography scenes deterministically
    const revWords = words.filter((wObj) => wObj.start_ms <= positionMs + 40);
    const sceneKind =
      words.length === 1
        ? lineIdx % 2 === 1
          ? "watermark"
          : "sculptural"
        : words.length >= 4 || lineIdx % 4 === 3
        ? "poster"
        : "serif";

    const typeSig = `${lineIdx}|${revWords.length}|${sceneKind}|${fg}|${glitchPct.toFixed(2)}`;
    if (typeSig === this.lastTypeSig) return;
    this.lastTypeSig = typeSig;

    const fullText = currLine.text || "";
    if (sceneKind === "sculptural") {
      const styled = replaceLatinDots(fullText);
      this.typeHost.innerHTML = `
        <div class="le-velvet-sculptural ${glitchPct > 0.05 ? "has-glitch" : ""}">
          <span>${escapeHtml(styled)}</span>
        </div>
      `;
    } else if (sceneKind === "watermark") {
      this.typeHost.innerHTML = `
        <div class="le-velvet-watermark-wrap">
          <div class="le-velvet-watermark">${escapeHtml(fullText.toUpperCase())}</div>
          <div class="le-velvet-watermark-slice"></div>
          <div class="le-velvet-cursive">${escapeHtml(fullText)}</div>
        </div>
      `;
    } else if (sceneKind === "poster") {
      const hero = (words[words.length - 1]?.word || "LOVE").toUpperCase();
      const tilesHtml = Array.from(hero)
        .slice(0, 6)
        .map((ch, idx) => {
          const rot = ((idx % 2 === 0 ? -1 : 1) * (2 + (idx % 3))).toFixed(1);
          return `<span class="le-velvet-tile" style="--tile-rot:${rot}deg;">${escapeHtml(ch)}</span>`;
        })
        .join("");
      const wordsHtml = revWords
        .map((wObj) => `<span class="le-velvet-word">${escapeHtml(wObj.word)}</span>`)
        .join(" ");
      this.typeHost.innerHTML = `
        <div class="le-velvet-poster-wrap">
          <div class="le-velvet-tiles">${tilesHtml}</div>
          <div class="le-velvet-serif">${wordsHtml}</div>
        </div>
      `;
    } else {
      const wordsHtml = revWords
        .map((wObj) => `<span class="le-velvet-word">${escapeHtml(wObj.word)}</span>`)
        .join(" ");
      this.typeHost.innerHTML = `<div class="le-velvet-serif">${wordsHtml}</div>`;
    }
  }
}
