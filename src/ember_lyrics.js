// Dark Film-Noir Glow & Giant Serif Backdrop Slam synced lyrics renderer ("Ember" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_EMBER_RAW = [
  { time_ms: 0, end_ms: 1700, text: "WHAT YOU WANT" },
  { time_ms: 1750, end_ms: 3300, text: "FROM ME" },
  { time_ms: 3450, end_ms: 5800, text: "I KNOW WHAT YOU THINK" },
  { time_ms: 5950, end_ms: 7600, text: "BUT I'M COMPLETE" },
  { time_ms: 7750, end_ms: 8300, text: "BUT" },
  { time_ms: 8300, end_ms: 8850, text: "WON'T" },
  { time_ms: 8850, end_ms: 9400, text: "BE" },
  { time_ms: 9400, end_ms: 10300, text: "ME" },
];

export const SAMPLE_EMBER_DURATION_MS = 10900;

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
  const end = Math.max(start + 400, Number(line.end_ms) || start + 2400);
  const dur = Math.max(300, end - start);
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
      r: parseInt(clean.slice(0, 2), 16) || 217,
      g: parseInt(clean.slice(2, 4), 16) || 38,
      b: parseInt(clean.slice(4, 6), 16) || 38,
    };
  }
  return { r: 217, g: 38, b: 38 };
}

function deriveEmberPalette(config, textColor, albumRgb, hasArtwork) {
  let rgb = { r: 217, g: 38, b: 38 }; // #d92626
  if (config.lyrics_color && config.lyrics_color !== "album") {
    rgb = parseHexToRgb(textColor);
  } else if (hasArtwork && albumRgb) {
    rgb = {
      r: Math.min(255, Math.max(90, albumRgb[0] + 35)),
      g: Math.max(15, Math.round(albumRgb[1] * 0.72)),
      b: Math.max(15, Math.round(albumRgb[2] * 0.72)),
    };
  }
  const accent = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
  const darkCenter = `rgb(${Math.round(rgb.r * 0.42)}, ${Math.round(rgb.g * 0.14)}, ${Math.round(rgb.b * 0.14)})`;
  const darkEdge = `rgb(${Math.round(rgb.r * 0.12)}, ${Math.round(rgb.g * 0.03)}, ${Math.round(rgb.b * 0.03)})`;
  return { rgb, accent, darkCenter, darkEdge };
}

export class EmberEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.rootEl = null;
    this.grainCanvas = null;
    this.grainCtx = null;
    this.fgHost = null;
    this.resizeObs = null;
    this.canvasDims = { w: 0, h: 0 };
    this.lastSceneKey = "";
    this.lastGrainMs = 0;
    this.lastFrameMs = 0;
  }

  reset() {
    if (this.resizeObs) {
      this.resizeObs.disconnect();
      this.resizeObs = null;
    }
    this.rootEl = null;
    this.grainCanvas = null;
    this.grainCtx = null;
    this.fgHost = null;
    this.canvasDims = { w: 0, h: 0 };
    this.lastSceneKey = "";
    this.lastGrainMs = 0;
    this.lastFrameMs = 0;
  }

  syncCanvasSize(rect, perfMode = "best") {
    if (!this.grainCanvas || !this.grainCtx || !rect) return null;
    const maxDpr = perfMode === "light" ? 1 : perfMode === "balanced" ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(160, Math.round(rect.width));
    const h = Math.max(90, Math.round(rect.height));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.grainCanvas.width !== pw || this.grainCanvas.height !== ph) {
      this.grainCanvas.width = pw;
      this.grainCanvas.height = ph;
    }
    this.grainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.canvasDims = { w, h };
    return this.canvasDims;
  }

  ensureDom(stageRect, perfMode) {
    if (!this.rootEl || !this.contentEl.contains(this.rootEl)) {
      if (this.resizeObs) {
        this.resizeObs.disconnect();
        this.resizeObs = null;
      }
      this.contentEl.innerHTML = `
        <div class="le-ember-root ${this.isPreview ? "is-preview" : ""}">
          <div class="le-ember-fg"></div>
          <canvas class="le-ember-grain"></canvas>
        </div>
      `;
      this.rootEl = this.contentEl.querySelector(".le-ember-root");
      this.fgHost = this.contentEl.querySelector(".le-ember-fg");
      this.grainCanvas = this.contentEl.querySelector(".le-ember-grain");
      this.grainCtx = this.grainCanvas?.getContext("2d") || null;
      this.lastSceneKey = "";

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
    if (!this.grainCanvas || !this.grainCtx || !this.rootEl) return null;
    const rect = this.rootEl.getBoundingClientRect();
    const useRect = rect.width > 0 && rect.height > 0 ? rect : stageRect;
    return this.syncCanvasSize(useRect, perfMode);
  }

  drawFilmScratches(w, h, grainPct, isFlash, isLightBg) {
    const ctx = this.grainCtx;
    ctx.clearRect(0, 0, w, h);
    if (grainPct <= 0.02) return;

    const alphaBoost = isFlash ? 1.35 : 0.75;
    const strokeCol = isLightBg
      ? `rgba(17, 17, 20, ${(0.22 * grainPct).toFixed(2)})`
      : `rgba(255, 240, 235, ${(0.26 * grainPct * alphaBoost).toFixed(2)})`;

    // Vertical 16mm film hairlines
    const hairCount = Math.round((this.isPreview ? 2 : 4) * grainPct);
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = this.isPreview ? 0.6 : 0.9;
    for (let i = 0; i < hairCount; i++) {
      if (Math.random() > 0.55) continue;
      const x = Math.random() * w;
      const y0 = Math.random() * h * 0.4;
      const y1 = y0 + h * (0.35 + Math.random() * 0.65);
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + (Math.random() - 0.5) * 3, y1);
      ctx.stroke();
    }

    // Dust specks & emulsion flecks
    const speckCount = Math.round((this.isPreview ? 10 : 24) * grainPct);
    ctx.fillStyle = strokeCol;
    for (let i = 0; i < speckCount; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 0.6 + Math.random() * (this.isPreview ? 1.1 : 1.8);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  render({ stageRect, activeLines, positionMs, nowMs = performance.now(), config, textColor, albumRgb, bg, isLightBg, hasArtwork, fft }) {
    const perfMode = config.performance_mode || "best";
    if (perfMode === "light" && this.lastFrameMs && nowMs - this.lastFrameMs < 32) {
      return;
    }
    this.lastFrameMs = nowMs;

    const dims = this.ensureDom(stageRect, perfMode);
    if (!dims || !activeLines || activeLines.length === 0) return;

    const grainPct = Math.max(0, Math.min(100, Number(config.lyrics_grain ?? 65))) / 100;
    const colorFlash = config.lyrics_color_flash !== false;
    const bass = Number(fft?.bass || 0);
    const pal = deriveEmberPalette(config, textColor, albumRgb, hasArtwork);

    // Locate active line
    let lineIdx = 0;
    for (let i = 0; i < activeLines.length; i++) {
      if ((Number(activeLines[i].time_ms) || 0) <= positionMs + 60) {
        lineIdx = i;
      } else {
        break;
      }
    }

    const currLine = activeLines[lineIdx] || activeLines[0];
    const words = buildWordsForLine(currLine);
    let wordIdx = 0;
    for (let i = 0; i < words.length; i++) {
      if (words[i].start_ms <= positionMs + 40) {
        wordIdx = i;
      } else {
        break;
      }
    }

    const isFinalWord = wordIdx === words.length - 1;
    const isClimaxSlam =
      words.length >= 2 &&
      words.length <= 3 &&
      isFinalWord &&
      words[words.length - 1].word.length <= 8 &&
      lineIdx % 2 === 1;

    const isStackMode = words.length >= 4;
    const isStaccato = words.length === 1;

    let isFlashFrame = false;
    let climaxPhase = 0;

    if (isClimaxSlam) {
      const climaxElapsed = Math.max(0, positionMs - (words[wordIdx].start_ms || 0));
      if (climaxElapsed < 240) {
        climaxPhase = 1;
        isFlashFrame = colorFlash;
      } else {
        climaxPhase = 2;
        isFlashFrame = false;
      }
    } else if (isStackMode) {
      isFlashFrame = colorFlash && (bass > 0.56 || wordIdx % 2 === 1);
    } else if (!isStaccato && isFinalWord) {
      isFlashFrame = colorFlash;
    }

    // Authentic ~14fps analog 16mm grain/scratches
    const grainInterval = perfMode === "light" ? 110 : 70;
    if (nowMs - this.lastGrainMs >= grainInterval) {
      this.lastGrainMs = nowMs;
      this.drawFilmScratches(dims.w, dims.h, grainPct, isFlashFrame, isLightBg);
    }

    const translucent = bg === "cover" || bg === "aura" || bg === "live";
    this.rootEl.classList.toggle("is-translucent-bg", translucent);
    this.rootEl.style.setProperty("--ember-accent", pal.accent);
    this.rootEl.classList.toggle("is-flash", isFlashFrame && !isLightBg);
    this.rootEl.classList.toggle("is-light-bg", isLightBg);

    if (translucent || isLightBg) {
      this.rootEl.style.background = "transparent";
    } else if (isFlashFrame) {
      this.rootEl.style.background = `radial-gradient(circle at 50% 50%, ${pal.darkCenter} 0%, ${pal.darkEdge} 100%)`;
    } else {
      this.rootEl.style.background = "#000000";
    }

    const modeKey = climaxPhase > 0 ? `climax:${climaxPhase}` : isStackMode ? "stack" : isStaccato ? "staccato" : "sweep";
    const sceneKey = `${lineIdx}|${modeKey}`;

    if (sceneKey !== this.lastSceneKey) {
      this.lastSceneKey = sceneKey;
      if (climaxPhase > 0) {
        const leadPhrase = words.slice(0, -1).map((w) => w.word).join(" ");
        const climaxWord = words[words.length - 1].word;
        this.fgHost.innerHTML = `
          <div class="le-ember-climax phase-${climaxPhase}">
            <div class="le-ember-climax-serif">${escapeHtml(climaxWord)}</div>
            <div class="le-ember-climax-lead">${escapeHtml(leadPhrase)}</div>
          </div>
        `;
      } else if (isStackMode) {
        this.fgHost.innerHTML = `
          <div class="le-ember-stack">
            ${words.map((w, wi) => `<div class="le-ember-stack-row" data-w="${wi}">${escapeHtml(w.word)}</div>`).join("")}
          </div>
        `;
      } else if (isStaccato) {
        this.fgHost.innerHTML = `<div class="le-ember-staccato">${escapeHtml(words[0]?.word || "")}</div>`;
      } else {
        this.fgHost.innerHTML = `
          <div class="le-ember-sweep">
            ${words.map((w, wi) => `<span class="le-ember-sweep-word" data-w="${wi}">${escapeHtml(w.word)}</span>`).join(" ")}
          </div>
        `;
      }
    }

    // Reveal word elements smoothly via class toggle without rebuilding DOM
    if (climaxPhase === 0 && !isStaccato) {
      const sel = isStackMode ? ".le-ember-stack-row" : ".le-ember-sweep-word";
      this.fgHost.querySelectorAll(sel).forEach((el, idx) => {
        el.classList.toggle("is-revealed", idx <= wordIdx);
      });
    }
  }
}
