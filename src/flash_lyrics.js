// High-Contrast Beat-Invert Kinetic Serif synced lyrics renderer ("Flash" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_FLASH_RAW = [
  { time_ms: 0, end_ms: 1500, text: "SHADOWS FALL" },
  { time_ms: 1500, end_ms: 3000, text: "CRIMSON LIGHT" },
  { time_ms: 3000, end_ms: 4600, text: "THROUGH THE NIGHT" },
  { time_ms: 4800, end_ms: 5600, text: "VAI" },
  { time_ms: 5600, end_ms: 6400, text: "TOMA" },
  { time_ms: 6400, end_ms: 7300, text: "RAJADAO" },
  { time_ms: 7300, end_ms: 8400, text: "DROP" },
];

export const SAMPLE_FLASH_DURATION_MS = 9200;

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

function isDropLine(line, words, bass) {
  const dur = Math.max(100, (Number(line.end_ms) || 0) - (Number(line.time_ms) || 0));
  if (words.length === 1 && dur <= 1250) return true;
  if (words.length <= 2 && dur <= 950) return true;
  return bass > 0.68 && words.length <= 2;
}

export class FlashEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.stageEl = null;
    this.verseEl = null;
    this.dropEl = null;
    this.wipeEl = null;
    this.renderedMode = "";
    this.renderedKey = "";
    this.inverted = false;
    this.lastFlipAt = 0;
    this.lastMode = "verse";
    this.lastDropKey = "";
    this.lastDropWord = "";
    this.wipeStartMs = 0;
    this.wipeUntil = 0;
    this.wipeWord = "";
    this.lastFrameMs = 0;
    this.punchScale = 1;
    this.shakeX = 0;
    this.shakeY = 0;
    this.driftZ = 0;
  }

  reset() {
    this.stageEl = null;
    this.verseEl = null;
    this.dropEl = null;
    this.wipeEl = null;
    this.renderedMode = "";
    this.renderedKey = "";
    this.inverted = false;
    this.lastFlipAt = 0;
    this.lastMode = "verse";
    this.lastDropKey = "";
    this.lastDropWord = "";
    this.wipeStartMs = 0;
    this.wipeUntil = 0;
    this.wipeWord = "";
    this.lastFrameMs = 0;
    this.punchScale = 1;
    this.shakeX = 0;
    this.shakeY = 0;
    this.driftZ = 0;
  }

  ensureStage() {
    if (!this.stageEl || !this.contentEl.contains(this.stageEl)) {
      this.contentEl.innerHTML = `<div class="le-flash-stage ${this.isPreview ? "is-preview" : ""}"></div>`;
      this.stageEl = this.contentEl.querySelector(".le-flash-stage");
      this.renderedMode = "";
      this.renderedKey = "";
    }
    return this.stageEl;
  }

  render({ activeLines, positionMs, nowMs = performance.now(), config, textColor, albumRgb, bg = "black", isLightBg, hasArtwork, fft }) {
    if (!activeLines || activeLines.length === 0) return;
    const stage = this.ensureStage();
    if (!stage) return;

    const perfMode = config.performance_mode || "best";
    if (perfMode === "light" && this.lastFrameMs && nowMs - this.lastFrameMs < 32) {
      return;
    }
    const dt = this.lastFrameMs ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000)) : 0.016;
    this.lastFrameMs = nowMs;

    const intensity = Math.max(0, Math.min(100, Number(config.lyrics_intensity ?? 70))) / 100;
    const beatInvert = config.lyrics_beat_invert !== false;
    const isTranslucentBg = bg === "cover" || bg === "aura" || bg === "live";
    const bass = Number(fft?.bass || 0);

    // Find active line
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

    const dropMode = isDropLine(currLine, words, bass);

    // Trigger giant letter fly-through wipe when transitioning from drop -> verse
    if (this.lastMode === "drop" && !dropMode && this.lastDropWord) {
      this.wipeWord = this.lastDropWord;
      this.wipeStartMs = nowMs;
      this.wipeUntil = nowMs + 240;
      this.inverted = false;
    }

    // Vivid accent for middle verse line
    let accentHex = "#ff1e2d";
    if (config.lyrics_color && config.lyrics_color !== "album") {
      accentHex = textColor;
    } else if (hasArtwork && albumRgb) {
      const [r, g, b] = albumRgb;
      accentHex = `rgb(${Math.min(255, r + 45)}, ${Math.min(255, g + 15)}, ${Math.min(255, b + 25)})`;
    }

    stage.style.setProperty("--flash-accent", accentHex);
    stage.classList.toggle("is-translucent-bg", isTranslucentBg);

    const springK = 1 - Math.exp(-16 * dt);

    if (dropMode) {
      const currWord = words[wordIdx]?.word || currLine.text || "";
      const prevLine = lineIdx > 0 ? activeLines[lineIdx - 1] : null;
      const echo1 = wordIdx > 0 ? words[wordIdx - 1].word : prevLine ? (prevLine.text || "").split(/\s+/).slice(-1)[0] || "" : "";
      const prevPrev = lineIdx > 1 ? activeLines[lineIdx - 2] : null;
      const echo2 = prevPrev ? (prevPrev.text || "").split(/\s+/).slice(-1)[0] || "" : "";

      const dropKey = `${lineIdx}:${wordIdx}:${currWord}`;
      if (dropKey !== this.lastDropKey) {
        this.lastDropKey = dropKey;
        this.punchScale = 1 + intensity * 0.16;
        const mag = intensity * (this.isPreview ? 2.5 : 8) * (0.45 + bass * 0.55);
        this.shakeX = (Math.random() > 0.5 ? 1 : -1) * mag;
        this.shakeY = (Math.random() > 0.5 ? 1 : -1) * mag * 0.55;
        if (beatInvert && nowMs - this.lastFlipAt >= 330) {
          this.inverted = !this.inverted;
          this.lastFlipAt = nowMs;
        }
      } else if (beatInvert && bass > 0.72 && nowMs - this.lastFlipAt >= 340) {
        this.inverted = !this.inverted;
        this.lastFlipAt = nowMs;
        this.punchScale = Math.max(this.punchScale, 1 + intensity * 0.11);
      }

      this.lastMode = "drop";
      this.lastDropWord = currWord;

      const isLightPolarity = beatInvert ? this.inverted : isLightBg;
      stage.classList.toggle("polarity-light", isLightPolarity);
      stage.classList.toggle("polarity-dark", !isLightPolarity);

      if (this.renderedMode !== "drop" || this.renderedKey !== dropKey) {
        this.renderedMode = "drop";
        this.renderedKey = dropKey;
        this.verseEl = null;
        this.wipeEl = null;
        stage.innerHTML = `
          <div class="le-flash-drop-scene">
            ${echo2 ? `<div class="le-flash-echo e2">${escapeHtml(echo2)}</div>` : ""}
            ${echo1 ? `<div class="le-flash-echo e1">${escapeHtml(echo1)}</div>` : ""}
            <div class="le-flash-hero">${escapeHtml(currWord)}</div>
          </div>
        `;
        this.dropEl = stage.querySelector(".le-flash-drop-scene");
      }

      // Smooth spring settle toward 1.0
      this.punchScale += (1 - this.punchScale) * springK;
      this.shakeX += (0 - this.shakeX) * springK;
      this.shakeY += (0 - this.shakeY) * springK;
      if (this.dropEl) {
        this.dropEl.style.transform = `translate3d(${this.shakeX.toFixed(2)}px, ${this.shakeY.toFixed(2)}px, 0) scale(${this.punchScale.toFixed(4)})`;
      }
      return;
    }

    this.lastMode = "verse";
    this.lastDropKey = "";
    const isLightPolarity = isLightBg;
    stage.classList.toggle("polarity-light", isLightPolarity);
    stage.classList.toggle("polarity-dark", !isLightPolarity);

    const blockIdx = Math.floor(lineIdx / 3);
    const blockStart = blockIdx * 3;
    const blockLines = activeLines.slice(blockStart, blockStart + 3);
    const localActive = lineIdx - blockStart;

    const verseKey = `verse:${blockStart}`;
    if (this.renderedMode !== "verse" || this.renderedKey !== verseKey) {
      this.renderedMode = "verse";
      this.renderedKey = verseKey;
      this.dropEl = null;
      this.driftZ = 0;

      const rowsHtml = blockLines
        .map((ln, idx) => {
          const lWords = buildWordsForLine(ln);
          const isEmphatic = idx === 1;
          const wordsHtml = lWords
            .map((w, wi) => `<span class="le-flash-word" data-w="${wi}">${escapeHtml(w.word)}</span>`)
            .join(" ");
          return `<div class="le-flash-verse-row ${isEmphatic ? "is-accent" : ""}" data-r="${idx}">${wordsHtml}</div>`;
        })
        .join("");

      stage.innerHTML = `
        <div class="le-flash-verse-stack">${rowsHtml}</div>
        <div class="le-flash-wipe" style="opacity:0;pointer-events:none;"></div>
      `;
      this.verseEl = stage.querySelector(".le-flash-verse-stack");
      this.wipeEl = stage.querySelector(".le-flash-wipe");
    }

    // Reveal words cleanly without destroying DOM
    if (this.verseEl) {
      const rowEls = this.verseEl.querySelectorAll(".le-flash-verse-row");
      blockLines.forEach((ln, idx) => {
        const rowEl = rowEls[idx];
        if (!rowEl) return;
        const lWords = buildWordsForLine(ln);
        const revCount =
          idx < localActive
            ? lWords.length
            : idx === localActive
            ? lWords.filter((w) => w.start_ms <= positionMs + 40).length
            : 0;
        rowEl.classList.toggle("is-active", revCount > 0);
        const wordEls = rowEl.querySelectorAll(".le-flash-word");
        wordEls.forEach((wEl, wi) => {
          wEl.classList.toggle("is-revealed", wi < revCount);
        });
      });

      this.driftZ += (26 - this.driftZ) * (1 - Math.exp(-0.75 * dt));
      this.verseEl.style.transform = `translate3d(0, 0, ${this.driftZ.toFixed(2)}px)`;
    }

    // Smooth 240ms exponential fly-through wipe
    if (this.wipeEl) {
      if (nowMs < this.wipeUntil && this.wipeWord) {
        const p = Math.max(0, Math.min(1, (nowMs - this.wipeStartMs) / 240));
        const expScale = Math.pow(14, p);
        const rot = -8 * p;
        const op = Math.max(0, 1 - p);
        if (this.wipeEl.textContent !== this.wipeWord) {
          this.wipeEl.textContent = this.wipeWord;
        }
        this.wipeEl.style.opacity = op.toFixed(3);
        this.wipeEl.style.transform = `translate3d(0, 0, 0) scale(${expScale.toFixed(3)}) rotateZ(${rot.toFixed(2)}deg)`;
      } else {
        this.wipeEl.style.opacity = "0";
      }
    }
  }
}
