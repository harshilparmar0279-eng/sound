// 3D Kinetic Wall synced lyrics renderer ("Ship" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_SHIP_RAW = [
  { time_ms: 0, end_ms: 3800, text: "Streetlights hum when you walk in" },
  { time_ms: 3800, end_ms: 7600, text: "Every clock in the city slows down" },
];

export const SAMPLE_SHIP_DURATION_MS = 8000;

const STOP_WORDS = new Set([
  "a", "an", "the", "in", "on", "at", "to", "of", "for", "and", "or",
  "but", "is", "are", "was", "were", "you", "i", "me", "my", "we", "it",
  "so", "if", "as", "by", "be", "ka", "ki", "ke", "ko", "hai", "hain",
]);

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

function pickBoxedWordIndex(words, lineIdx) {
  if (!words || words.length < 2) return -1;
  // Prefer a strong word near the middle/later half of the phrase
  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 1; i < words.length; i++) {
    const clean = words[i].word.replace(/[.,!?;:'"()[\]]/g, "").toLowerCase();
    if (clean.length < 3 || STOP_WORDS.has(clean)) continue;
    const posWeight = i >= Math.floor(words.length * 0.45) && i < words.length - 1 ? 2.2 : 1.0;
    const score = clean.length * posWeight + hashFloat(lineIdx * 41 + i * 17);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function classifyWordSize(word, idx, total) {
  const clean = word.replace(/[.,!?;:'"()[\]]/g, "");
  if (idx === 0 || (idx === total - 1 && clean.length >= 4) || clean.length >= 7) {
    return "hero";
  }
  if (clean.length <= 3 || STOP_WORDS.has(clean.toLowerCase())) {
    return "conn";
  }
  return "mid";
}

export class ShipEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.viewportEl = null;
    this.planeEl = null;
    this.activePhraseEl = null;
    this.wordNodes = [];
    this.lastLineIdx = -1;
    this.lastWordIdx = -1;
    this.lastPositionMs = -1;
    this.lastLinesSig = "";
    this.lastColorSig = "";
    this.lastFrameMs = 0;
    this.currentCamY = 0;
    this.hasCamInit = false;
  }

  ensureDom() {
    if (this.viewportEl && this.contentEl.contains(this.viewportEl)) return;
    this.contentEl.innerHTML = `
      <div class="le-ship-viewport ${this.isPreview ? "is-preview" : ""}">
        <div class="le-ship-plane"></div>
      </div>
    `;
    this.viewportEl = this.contentEl.querySelector(".le-ship-viewport");
    this.planeEl = this.contentEl.querySelector(".le-ship-plane");
    this.activePhraseEl = null;
    this.wordNodes = [];
    this.lastLineIdx = -1;
    this.lastWordIdx = -1;
    this.lastColorSig = "";
    this.hasCamInit = false;
  }

  reset() {
    this.viewportEl = null;
    this.planeEl = null;
    this.activePhraseEl = null;
    this.wordNodes = [];
    this.lastLineIdx = -1;
    this.lastWordIdx = -1;
    this.lastPositionMs = -1;
    this.lastLinesSig = "";
    this.lastColorSig = "";
    this.currentCamY = 0;
    this.hasCamInit = false;
  }

  spawnPhrase(line, lineIdx, words, animatePrev) {
    const prevEl = this.activePhraseEl;
    if (prevEl) {
      if (animatePrev) {
        prevEl.classList.add("is-exiting");
        setTimeout(() => {
          if (prevEl.parentNode) prevEl.parentNode.removeChild(prevEl);
        }, 240);
      } else if (prevEl.parentNode) {
        prevEl.parentNode.removeChild(prevEl);
      }
    }

    const phraseEl = document.createElement("div");
    phraseEl.className = "le-ship-phrase";
    this.planeEl.appendChild(phraseEl);
    this.activePhraseEl = phraseEl;
    this.wordNodes = [];

    const boxedIdx = pickBoxedWordIndex(words, lineIdx);

    for (let i = 0; i < words.length; i++) {
      const wObj = words[i];
      const sizeCls = classifyWordSize(wObj.word, i, words.length);
      const isBoxed = i === boxedIdx;

      // Deterministic alternating horizontal stagger normalized in [-1, 1]
      const side = i === 0 ? 0 : i % 2 === 1 ? -1 : 1;
      const mag = 0.35 + hashFloat(lineIdx * 67 + i * 29) * 0.65;
      const normX = i === 0 ? (hashFloat(lineIdx * 19) - 0.5) * 0.25 : side * mag;

      const rowEl = document.createElement("div");
      rowEl.className = `le-ship-word size-${sizeCls}${isBoxed ? " is-boxed" : ""} is-pending`;
      rowEl.dataset.normX = normX.toFixed(3);
      rowEl.textContent = wObj.word;

      phraseEl.appendChild(rowEl);
      this.wordNodes.push({
        wordObj: wObj,
        el: rowEl,
        normX,
        landed: false,
      });
    }

    this.hasCamInit = false;
    this.currentCamY = 0;
  }

  render({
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
    if (nowMs - this.lastFrameMs < minFrameMs) return;
    this.lastFrameMs = nowMs;

    this.ensureDom();
    if (!activeLines || activeLines.length === 0) return;

    const ink = isLightBg ? "#111113" : textColor || "#ffffff";
    const boxBg = isLightBg ? "#111113" : ink;
    const boxFg = isLightBg ? "#ffffff" : "#0a0a0c";
    const colorSig = `${isLightBg}|${ink}|${boxBg}|${boxFg}`;
    if (colorSig !== this.lastColorSig) {
      this.lastColorSig = colorSig;
      this.viewportEl.classList.toggle("is-light", Boolean(isLightBg));
      this.viewportEl.style.setProperty("--le-ship-ink", ink);
      this.viewportEl.style.setProperty("--le-ship-box-bg", boxBg);
      this.viewportEl.style.setProperty("--le-ship-box-fg", boxFg);
    }

    const linesSig = `${activeLines.length}|${activeLines[0]?.text || ""}|${
      activeLines[activeLines.length - 1]?.text || ""
    }`;
    if (linesSig !== this.lastLinesSig) {
      this.lastLinesSig = linesSig;
      this.lastLineIdx = -1;
    }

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

    const seekedBackward = this.lastPositionMs >= 0 && positionMs + 500 < this.lastPositionMs;
    this.lastPositionMs = positionMs;

    if (lineIdx !== this.lastLineIdx || seekedBackward) {
      const animatePrev = !seekedBackward && this.lastLineIdx >= 0;
      this.lastLineIdx = lineIdx;
      this.lastWordIdx = -1;
      this.spawnPhrase(currLine, lineIdx, words, animatePrev);
    }

    let activeWordIdx = 0;
    for (let i = 0; i < words.length; i++) {
      if ((Number(words[i].start_ms) || 0) <= positionMs + 45) {
        activeWordIdx = i;
      } else {
        break;
      }
    }

    const scatterAmp =
      (clamp(Number(config.lyrics_scatter ?? 40), 0, 100) / 100) *
      (this.isPreview ? 48 : 135);

    for (let i = 0; i < this.wordNodes.length; i++) {
      const node = this.wordNodes[i];
      const wordStart = Number(node.wordObj.start_ms) || Number(currLine.time_ms) || 0;
      const shouldLand = i <= activeWordIdx || positionMs + 45 >= wordStart;

      const xPx = (node.normX * scatterAmp).toFixed(1);
      node.el.style.setProperty("--ship-x", `${xPx}px`);

      if (shouldLand && !node.landed) {
        node.landed = true;
        void node.el.offsetWidth;
        node.el.classList.remove("is-pending");
        node.el.classList.add("is-landed");
      }

      if (node.landed) {
        const isPast = i < activeWordIdx;
        node.el.classList.toggle("is-past-word", isPast);
        node.el.classList.toggle("is-curr-word", i === activeWordIdx);
      }
    }

    // Smoothly track active word vertically toward viewport center
    const activeNode = this.wordNodes[activeWordIdx];
    const vpH = this.viewportEl.clientHeight || 200;
    let targetCamY = 0;
    if (activeNode && this.activePhraseEl) {
      const activeCenter = activeNode.el.offsetTop + activeNode.el.offsetHeight * 0.5;
      targetCamY = vpH * 0.48 - activeCenter - this.activePhraseEl.offsetTop;
    }

    if (!this.hasCamInit || seekedBackward) {
      this.currentCamY = targetCamY;
      this.hasCamInit = true;
    } else {
      this.currentCamY = lerp(this.currentCamY, targetCamY, perfMode === "light" ? 0.25 : 0.14);
    }

    // Continuous calm oceanic 3D drift driven by Tilt slider (0-100%)
    const t = nowMs * 0.001;
    const tiltAmp = clamp(Number(config.lyrics_tilt ?? 35), 0, 100) / 100;
    const rx = (Math.sin(t * 0.62) * 5.5 + Math.cos(t * 0.29) * 2.5) * tiltAmp;
    const ry = (Math.cos(t * 0.48) * 8.5 + Math.sin(t * 0.23) * 3.5) * tiltAmp;
    const rz = (Math.sin(t * 0.37 + 1.1) * 4.2 + Math.cos(t * 0.19) * 1.8) * tiltAmp;
    const bassBoost = clamp(Number(fft?.bass ?? 0.12), 0, 1) * (this.isPreview ? 4 : 12);
    const tz = Math.sin(t * 0.85) * (this.isPreview ? 5 : 14) * (0.35 + tiltAmp * 0.65) + bassBoost;

    this.planeEl.style.transform = `translate3d(0, ${this.currentCamY.toFixed(
      2
    )}px, ${tz.toFixed(2)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(
      2
    )}deg) rotateZ(${rz.toFixed(2)}deg)`;

    this.lastWordIdx = activeWordIdx;
  }
}
