// Kinetic Rising Typography Wall synced lyrics renderer ("Wall" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_WALL_RAW = [
  { time_ms: 0, end_ms: 2600, text: "I keep your name like a lucky coin" },
  { time_ms: 2600, end_ms: 4400, text: "Dance with me" },
  { time_ms: 4400, end_ms: 6600, text: "Till the morning sun" },
  { time_ms: 6600, end_ms: 9200, text: "Is it you I hear in the rain?" },
  { time_ms: 9200, end_ms: 11400, text: "Gold on the water" },
  { time_ms: 11400, end_ms: 13600, text: "Fire in the sky" },
  { time_ms: 13600, end_ms: 15400, text: "Call me up" },
  { time_ms: 15400, end_ms: 18200, text: "When the stars come out" },
];

export const SAMPLE_WALL_DURATION_MS = 18600;

const graphemeSegmenter =
  typeof Intl !== "undefined" && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function splitGraphemes(word) {
  if (!word) return [];
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(word), (s) => s.segment);
  }
  return Array.from(word);
}

function buildWordsForLine(line) {
  if (line.words && line.words.length > 0) return line.words;
  const tokens = String(line.text || "")
    .split(/\s+/)
    .filter(Boolean);
  const start = Number(line.time_ms) || 0;
  const end = Math.max(start + 500, Number(line.end_ms) || start + 3000);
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

function pickLineAlignment(lineIdx, wordCount, text) {
  const lower = (text || "").trim().toLowerCase();
  // Curated alignments for sample preview lines
  if (lower === "i keep your name like a lucky coin") return "right";
  if (lower === "dance with me") return "right";
  if (lower === "till the morning sun") return "justify";
  if (lower === "is it you i hear in the rain?") return "left";
  if (lower === "gold on the water") return "left";
  if (lower === "fire in the sky") return "justify";
  if (lower === "call me up") return "right";
  if (lower === "when the stars come out") return "justify";

  // Deterministic editorial poster rhythm for any track
  const seed = (lineIdx * 7 + wordCount * 13) % 10;
  if (wordCount >= 4 && wordCount <= 7) {
    if (seed < 5) return "justify";
    return seed < 8 ? "left" : "right";
  }
  if (wordCount <= 3) {
    if (seed < 4) return "right";
    if (seed < 7) return "center";
    return "left";
  }
  return seed % 2 === 0 ? "left" : "right";
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class WallEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.viewportEl = null;
    this.trackEl = null;
    this.lastLinesSig = "";
    this.lastColorSig = "";
    this.lineEntries = [];
    this.currentY = 0;
    this.hasInitScroll = false;
    this.lastFrameMs = 0;
    this.lastLineIdx = -1;
    this.lastPositionMs = -1;
  }

  ensureDom() {
    if (this.viewportEl && this.contentEl.contains(this.viewportEl)) return;
    this.contentEl.innerHTML = `
      <div class="le-wall-viewport ${this.isPreview ? "is-preview" : ""}">
        <div class="le-wall-track"></div>
      </div>
    `;
    this.viewportEl = this.contentEl.querySelector(".le-wall-viewport");
    this.trackEl = this.contentEl.querySelector(".le-wall-track");
    this.lastLinesSig = "";
    this.lastColorSig = "";
    this.hasInitScroll = false;
  }

  reset() {
    this.viewportEl = null;
    this.trackEl = null;
    this.lastLinesSig = "";
    this.lastColorSig = "";
    this.lineEntries = [];
    this.currentY = 0;
    this.hasInitScroll = false;
    this.lastLineIdx = -1;
    this.lastPositionMs = -1;
  }

  buildWall(activeLines) {
    this.trackEl.innerHTML = "";
    this.lineEntries = [];

    for (let i = 0; i < activeLines.length; i++) {
      const line = activeLines[i];
      const words = buildWordsForLine(line);
      const prev = i > 0 ? activeLines[i - 1] : null;
      const prevEnd = prev
        ? Number(prev.end_ms) || (Number(prev.time_ms) || 0) + 3000
        : 0;
      const gapMs = prev ? (Number(line.time_ms) || 0) - prevEnd : 0;
      const hasStanzaGap = i > 0 && (gapMs > 2000 || i % 4 === 0);

      const align = pickLineAlignment(i, words.length, line.text);
      const lineEl = document.createElement("div");
      lineEl.className = `le-wall-line align-${align}${hasStanzaGap ? " stanza-gap" : ""}`;

      const wordItems = [];
      for (let w = 0; w < words.length; w++) {
        const wObj = words[w];
        const wordEl = document.createElement("span");
        wordEl.className = "le-wall-word";

        const chars = splitGraphemes(wObj.word);
        const charEls = [];
        for (let c = 0; c < chars.length; c++) {
          const ch = chars[c];
          const chEl = document.createElement("span");
          chEl.className = "le-wall-ch";
          chEl.dataset.ch = ch;
          chEl.textContent = ch;
          wordEl.appendChild(chEl);
          charEls.push(chEl);
        }

        lineEl.appendChild(wordEl);
        wordItems.push({
          start_ms: Number(wObj.start_ms) || Number(line.time_ms) || 0,
          end_ms: Number(wObj.end_ms) || (Number(wObj.start_ms) || 0) + 350,
          charEls,
          sungCount: 0,
        });
      }

      this.trackEl.appendChild(lineEl);
      this.lineEntries.push({
        line,
        lineEl,
        words: wordItems,
        state: "future", // "past" | "active" | "future"
      });
    }

    this.hasInitScroll = false;
    this.lastLineIdx = -1;
  }

  render({ activeLines, positionMs, nowMs, config, textColor, isLightBg }) {
    const perfMode = config.performance_mode || "best";
    const minFrameMs = perfMode === "light" ? 32 : 14;
    if (nowMs - this.lastFrameMs < minFrameMs) return;
    this.lastFrameMs = nowMs;

    this.ensureDom();

    const activeInk = isLightBg ? "#111113" : textColor || "#ffffff";
    const unsungInk = isLightBg
      ? "rgba(17, 17, 19, 0.28)"
      : textColor === "#ffffff" || !textColor
      ? "rgba(255, 255, 255, 0.31)"
      : activeInk;
    const colorSig = `${isLightBg}|${activeInk}|${unsungInk}`;
    if (colorSig !== this.lastColorSig) {
      this.lastColorSig = colorSig;
      this.viewportEl.classList.toggle("is-light", Boolean(isLightBg));
      this.viewportEl.style.setProperty("--le-wall-ink", activeInk);
      this.viewportEl.style.setProperty("--le-wall-unsung", unsungInk);
      this.viewportEl.style.setProperty(
        "--le-wall-unsung-opacity",
        textColor && textColor !== "#ffffff" && !isLightBg ? "0.32" : "1"
      );
    }

    const linesSig = `${activeLines.length}|${activeLines[0]?.text || ""}|${
      activeLines[activeLines.length - 1]?.text || ""
    }`;
    if (linesSig !== this.lastLinesSig) {
      this.lastLinesSig = linesSig;
      this.buildWall(activeLines);
    }

    if (this.lineEntries.length === 0) return;

    // Locate active line
    let activeIdx = 0;
    for (let i = 0; i < this.lineEntries.length; i++) {
      if ((Number(this.lineEntries[i].line.time_ms) || 0) <= positionMs + 80) {
        activeIdx = i;
      } else {
        break;
      }
    }

    const seekedBackward = this.lastPositionMs >= 0 && positionMs + 500 < this.lastPositionMs;
    this.lastPositionMs = positionMs;

    // Update past / active / future states & character-by-character bold pop
    for (let i = 0; i < this.lineEntries.length; i++) {
      const entry = this.lineEntries[i];
      const nextState = i < activeIdx ? "past" : i === activeIdx ? "active" : "future";

      if (nextState !== entry.state || seekedBackward) {
        entry.state = nextState;
        entry.lineEl.classList.toggle("is-past", nextState === "past");
        entry.lineEl.classList.toggle("is-active", nextState === "active");
        entry.lineEl.classList.toggle("is-future", nextState === "future");

        // Ensure all characters in past lines are marked sung, and future lines are reset
        if (nextState === "past") {
          for (const w of entry.words) {
            if (w.sungCount !== w.charEls.length) {
              for (const ch of w.charEls) ch.classList.add("is-sung");
              w.sungCount = w.charEls.length;
            }
          }
        } else if (nextState === "future") {
          for (const w of entry.words) {
            if (w.sungCount !== 0) {
              for (const ch of w.charEls) ch.classList.remove("is-sung");
              w.sungCount = 0;
            }
          }
        }
      }

      if (nextState === "active") {
        for (let wIdx = 0; wIdx < entry.words.length; wIdx++) {
          const w = entry.words[wIdx];
          const dur = Math.max(120, w.end_ms - w.start_ms);
          const totalChars = w.charEls.length;
          let targetChars = 0;

          if (positionMs >= w.start_ms) {
            // Ignite letters progressively across ~82% of word duration so closing letter lands crisply
            const prog = Math.min(1, Math.max(0.08, (positionMs - w.start_ms) / (dur * 0.82)));
            targetChars = Math.min(totalChars, Math.max(1, Math.ceil(prog * totalChars)));
          }

          if (targetChars !== w.sungCount) {
            for (let c = 0; c < totalChars; c++) {
              w.charEls[c].classList.toggle("is-sung", c < targetChars);
            }
            w.sungCount = targetChars;
          }
        }
      }
    }

    // Smoothly rise the wall so active line stays around ~45% vertical viewport height
    const vpH = this.viewportEl.clientHeight || 200;
    const activeEntry = this.lineEntries[activeIdx];
    const lineCenterY =
      activeEntry.lineEl.offsetTop + activeEntry.lineEl.offsetHeight * 0.5;
    const anchorY = vpH * (this.isPreview ? 0.48 : 0.45);
    const targetY = anchorY - lineCenterY;

    if (!this.hasInitScroll || seekedBackward || Math.abs(targetY - this.currentY) > vpH * 1.4) {
      this.currentY = targetY;
      this.hasInitScroll = true;
    } else {
      this.currentY = lerp(this.currentY, targetY, perfMode === "light" ? 0.24 : 0.14);
    }

    this.trackEl.style.transform = `translate3d(0, ${this.currentY.toFixed(2)}px, 0)`;
    this.lastLineIdx = activeIdx;
  }
}
