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
    this.lastSig = "";
    this.inverted = false;
    this.lastFlipAt = 0;
    this.lastMode = "verse";
    this.lastDropWord = "";
    this.wipeUntil = 0;
    this.wipeWord = "";
  }

  reset() {
    this.lastSig = "";
    this.inverted = false;
    this.lastFlipAt = 0;
    this.lastMode = "verse";
    this.lastDropWord = "";
    this.wipeUntil = 0;
    this.wipeWord = "";
  }

  render({ activeLines, positionMs, nowMs, config, textColor, albumRgb, isLightBg, hasArtwork, fft }) {
    if (!activeLines || activeLines.length === 0) return;

    const intensity = Math.max(0, Math.min(100, Number(config.lyrics_intensity ?? 70))) / 100;
    const beatInvert = config.lyrics_beat_invert !== false;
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
      this.wipeUntil = nowMs + 250;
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

    if (dropMode) {
      const currWord = words[wordIdx]?.word || currLine.text || "";
      const prevLine = lineIdx > 0 ? activeLines[lineIdx - 1] : null;
      const echo1 = wordIdx > 0 ? words[wordIdx - 1].word : prevLine ? (prevLine.text || "").split(/\s+/).slice(-1)[0] || "" : "";
      const prevPrev = lineIdx > 1 ? activeLines[lineIdx - 2] : null;
      const echo2 = prevPrev ? (prevPrev.text || "").split(/\s+/).slice(-1)[0] || "" : "";

      const dropKey = `${lineIdx}:${wordIdx}:${currWord}`;
      if (dropKey !== this.lastDropKey) {
        this.lastDropKey = dropKey;
        if (beatInvert && nowMs - this.lastFlipAt >= 330) {
          this.inverted = !this.inverted;
          this.lastFlipAt = nowMs;
        }
      } else if (beatInvert && bass > 0.72 && nowMs - this.lastFlipAt >= 340) {
        this.inverted = !this.inverted;
        this.lastFlipAt = nowMs;
      }

      this.lastMode = "drop";
      this.lastDropWord = currWord;

      const isLightPolarity = beatInvert ? this.inverted : isLightBg;
      const shakePx = (intensity * (this.isPreview ? 2.5 : 7) * (0.4 + bass * 0.6)).toFixed(1);
      const punchScale = (1 + intensity * 0.14).toFixed(3);
      const sig = `drop|${dropKey}|${isLightPolarity ? 1 : 0}|${intensity.toFixed(2)}`;
      if (sig === this.lastSig) return;
      this.lastSig = sig;

      this.contentEl.innerHTML = `
        <div class="le-flash-stage ${this.isPreview ? "is-preview" : ""} ${isLightPolarity ? "polarity-light" : "polarity-dark"}" style="--flash-accent:${accentHex};--flash-punch:${punchScale};--flash-shake:${shakePx}px;">
          <div class="le-flash-drop-scene">
            ${echo2 ? `<div class="le-flash-echo e2">${escapeHtml(echo2)}</div>` : ""}
            ${echo1 ? `<div class="le-flash-echo e1">${escapeHtml(echo1)}</div>` : ""}
            <div class="le-flash-hero">${escapeHtml(currWord)}</div>
          </div>
        </div>
      `;
      return;
    }

    this.lastMode = "verse";
    this.lastDropKey = "";
    const isLightPolarity = isLightBg;
    const blockIdx = Math.floor(lineIdx / 3);
    const blockStart = blockIdx * 3;
    const blockLines = activeLines.slice(blockStart, blockStart + 3);
    const localActive = lineIdx - blockStart;

    const rowsState = blockLines.map((ln, idx) => {
      if (idx > localActive) return "";
      const lWords = buildWordsForLine(ln);
      if (idx < localActive) return lWords.map((w) => w.word).join(" ");
      return lWords
        .filter((w) => w.start_ms <= positionMs + 40)
        .map((w) => w.word)
        .join(" ");
    });

    const showWipe = nowMs < this.wipeUntil && this.wipeWord;
    const sig = `verse|${blockStart}|${localActive}|${rowsState.join("|")}|${isLightPolarity ? 1 : 0}|${accentHex}|${showWipe ? 1 : 0}|${intensity.toFixed(2)}`;
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    const rowsHtml = rowsState
      .map((txt, idx) => {
        if (!txt) return "";
        const isEmphatic = idx === 1;
        return `<div class="le-flash-verse-row ${isEmphatic ? "is-accent" : ""}">${escapeHtml(txt)}</div>`;
      })
      .filter(Boolean)
      .join("");

    this.contentEl.innerHTML = `
      <div class="le-flash-stage ${this.isPreview ? "is-preview" : ""} ${isLightPolarity ? "polarity-light" : "polarity-dark"}" style="--flash-accent:${accentHex};">
        <div class="le-flash-verse-stack">
          ${rowsHtml}
        </div>
        ${showWipe ? `<div class="le-flash-wipe">${escapeHtml(this.wipeWord)}</div>` : ""}
      </div>
    `;
  }
}
