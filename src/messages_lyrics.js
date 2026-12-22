// Native iMessage-style synced lyrics renderer ("Messages" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_MESSAGES_RAW = [
  { time_ms: 0, end_ms: 3400, text: "Streetlights hum when you walk in" },
  { time_ms: 3400, end_ms: 6800, text: "Every clock in the city slows down" },
  { time_ms: 6800, end_ms: 10200, text: "I keep your name like a lucky coin" },
  { time_ms: 10200, end_ms: 13800, text: "Dance with me till the morning sun" },
];

export const SAMPLE_MESSAGES_DURATION_MS = 14400;

const LEFT_TAIL_SVG = `<svg class="le-msg-tail left" viewBox="0 0 11 20" width="11" height="20" aria-hidden="true"><path d="M11 0v14c0 3.5-3.2 5.6-11 6 4.4-2.1 5.6-5.2 5.8-9.5V0H11z" fill="currentColor"/></svg>`;
const RIGHT_TAIL_SVG = `<svg class="le-msg-tail right" viewBox="0 0 11 20" width="11" height="20" aria-hidden="true"><path d="M0 0v14c0 3.5 3.2 5.6 11 6-4.4-2.1-5.6-5.2-5.8-9.5V0H0z" fill="currentColor"/></svg>`;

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

function groupIntoExchanges(lines) {
  if (!lines || lines.length === 0) return [];
  const exchanges = [];
  let bucket = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prev = bucket.length > 0 ? bucket[bucket.length - 1] : null;
    const prevEnd = prev
      ? Number(prev.end_ms) || (Number(prev.time_ms) || 0) + 3000
      : 0;
    const gapMs = prev ? (Number(line.time_ms) || 0) - prevEnd : 0;

    // Split on instrumental gaps > 2.2s, or keep 4-5 lines per exchange
    // (avoiding a 1-line orphan at the end when 5 fits cleanly).
    const nextIsGap =
      i + 1 < lines.length &&
      (Number(lines[i + 1].time_ms) || 0) -
        (Number(line.end_ms) || (Number(line.time_ms) || 0) + 3000) >
        2200;
    const isLastLine = i + 1 === lines.length;
    const allowFive = bucket.length === 4 && (isLastLine || nextIsGap);

    if (bucket.length > 0 && (gapMs > 2200 || (bucket.length >= 4 && !allowFive))) {
      exchanges.push(bucket);
      bucket = [];
    }
    bucket.push(line);
  }

  if (bucket.length > 0) {
    exchanges.push(bucket);
  }
  return exchanges;
}

function parseHexRgb(hex) {
  if (!hex || typeof hex !== "string") return null;
  const clean = hex.trim().replace("#", "");
  if (clean.length !== 6) return null;
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function boostAccentRgb([r, g, b]) {
  // Keep vibrant readable saturation for outgoing bubble background
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 18) {
    // Low-saturation album cover -> crisp iMessage blue fallback
    return [10, 132, 255];
  }
  const boost = 215 / Math.max(max, 1);
  const nr = Math.min(245, Math.max(24, Math.round(r * Math.min(1.8, boost))));
  const ng = Math.min(245, Math.max(24, Math.round(g * Math.min(1.8, boost))));
  const nb = Math.min(245, Math.max(24, Math.round(b * Math.min(1.8, boost))));
  return [nr, ng, nb];
}

function resolveOutgoingStyle(config, albumRgb, thumbnailUrl) {
  const chosen = (config.lyrics_color || "#ffffff").toLowerCase();
  let rgb = [10, 132, 255]; // crisp iMessage Blue #0a84ff

  if (chosen === "album") {
    rgb = thumbnailUrl && albumRgb ? boostAccentRgb(albumRgb) : [10, 132, 255];
  } else if (chosen !== "#ffffff" && chosen !== "#000000") {
    const parsed = parseHexRgb(chosen);
    if (parsed) rgb = parsed;
  }

  const [r, g, b] = rgb;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const textColor = lum > 0.72 ? "#111113" : "#ffffff";
  const topColor = `rgb(${Math.min(255, Math.round(r + 16))}, ${Math.min(
    255,
    Math.round(g + 16)
  )}, ${Math.min(255, Math.round(b + 16))})`;
  const baseColor = `rgb(${r}, ${g}, ${b})`;

  return { baseColor, topColor, textColor };
}

function formatTodayTime() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `Today ${hh}:${mm}`;
}

export class MessagesEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.rootEl = null;
    this.timeEl = null;
    this.threadEl = null;
    this.activeExchangeEl = null;
    this.lastTimeText = "";
    this.lastLinesSig = "";
    this.exchanges = [];
    this.currentExchangeIdx = -1;
    this.bubbleNodes = [];
    this.lastPositionMs = -1;
    this.lastStylingSig = "";
  }

  ensureDom() {
    if (this.rootEl && this.contentEl.contains(this.rootEl)) return;
    this.contentEl.innerHTML = `
      <div class="le-msg-root ${this.isPreview ? "is-preview" : ""}">
        <div class="le-msg-time"></div>
        <div class="le-msg-thread"></div>
      </div>
    `;
    this.rootEl = this.contentEl.querySelector(".le-msg-root");
    this.timeEl = this.contentEl.querySelector(".le-msg-time");
    this.threadEl = this.contentEl.querySelector(".le-msg-thread");
    this.activeExchangeEl = null;
    this.currentExchangeIdx = -1;
    this.bubbleNodes = [];
    this.lastTimeText = "";
    this.lastStylingSig = "";
  }

  reset() {
    this.rootEl = null;
    this.timeEl = null;
    this.threadEl = null;
    this.activeExchangeEl = null;
    this.exchanges = [];
    this.currentExchangeIdx = -1;
    this.bubbleNodes = [];
    this.lastLinesSig = "";
    this.lastPositionMs = -1;
    this.lastStylingSig = "";
  }

  updateColors(config, isLightBg, albumRgb, thumbnailUrl) {
    const out = resolveOutgoingStyle(config, albumRgb, thumbnailUrl);
    const sig = `${isLightBg}|${out.baseColor}|${out.topColor}|${out.textColor}`;
    if (sig === this.lastStylingSig) return;
    this.lastStylingSig = sig;

    this.rootEl.classList.toggle("is-light", Boolean(isLightBg));
    this.rootEl.style.setProperty("--le-msg-out-bg", out.baseColor);
    this.rootEl.style.setProperty("--le-msg-out-top", out.topColor);
    this.rootEl.style.setProperty("--le-msg-out-text", out.textColor);
  }

  spawnExchange(exIdx, animateTurnover) {
    const prevEl = this.activeExchangeEl;
    if (prevEl) {
      if (animateTurnover) {
        prevEl.classList.add("is-exiting");
        setTimeout(() => {
          if (prevEl.parentNode) prevEl.parentNode.removeChild(prevEl);
        }, 420);
      } else if (prevEl.parentNode) {
        prevEl.parentNode.removeChild(prevEl);
      }
    }

    const exEl = document.createElement("div");
    exEl.className = "le-msg-exchange";
    this.threadEl.appendChild(exEl);
    this.activeExchangeEl = exEl;
    this.currentExchangeIdx = exIdx;
    this.bubbleNodes = [];

    const exLines = this.exchanges[exIdx] || [];
    for (let i = 0; i < exLines.length; i++) {
      const line = exLines[i];
      const words = buildWordsForLine(line);
      const isIncoming = i === 0;

      const rowEl = document.createElement("div");
      rowEl.className = `le-msg-row ${isIncoming ? "incoming" : "outgoing"} is-pending`;

      const bubbleEl = document.createElement("div");
      bubbleEl.className = `le-msg-bubble ${isIncoming ? "incoming" : "outgoing"}`;
      if (isIncoming) {
        bubbleEl.classList.add("has-tail");
      }

      const textEl = document.createElement("div");
      textEl.className = "le-msg-text";
      bubbleEl.appendChild(textEl);

      bubbleEl.insertAdjacentHTML("beforeend", isIncoming ? LEFT_TAIL_SVG : RIGHT_TAIL_SVG);
      rowEl.appendChild(bubbleEl);
      exEl.appendChild(rowEl);

      this.bubbleNodes.push({
        line,
        words,
        isIncoming,
        rowEl,
        bubbleEl,
        textEl,
        shown: false,
        typingDotsShown: false,
        revealedCount: 0,
      });
    }
  }

  render({
    activeLines,
    positionMs,
    config,
    isLightBg,
    albumRgb,
    thumbnailUrl,
  }) {
    this.ensureDom();
    this.updateColors(config, isLightBg, albumRgb, thumbnailUrl);

    const timeText = formatTodayTime();
    if (timeText !== this.lastTimeText) {
      this.lastTimeText = timeText;
      this.timeEl.textContent = timeText;
    }

    const linesSig = `${activeLines.length}|${activeLines[0]?.text || ""}|${
      activeLines[activeLines.length - 1]?.text || ""
    }`;
    if (linesSig !== this.lastLinesSig) {
      this.lastLinesSig = linesSig;
      this.exchanges = groupIntoExchanges(activeLines);
      this.currentExchangeIdx = -1;
    }

    if (this.exchanges.length === 0) return;

    // Locate which exchange is active for positionMs
    let targetExIdx = 0;
    for (let i = 0; i < this.exchanges.length; i++) {
      const first = this.exchanges[i][0];
      const leadMs = i > 0 ? 220 : 0;
      if ((Number(first.time_ms) || 0) - leadMs <= positionMs + 60) {
        targetExIdx = i;
      } else {
        break;
      }
    }

    const seekedBackward = this.lastPositionMs >= 0 && positionMs + 600 < this.lastPositionMs;
    this.lastPositionMs = positionMs;

    if (targetExIdx !== this.currentExchangeIdx || seekedBackward) {
      const animateTurnover =
        !seekedBackward &&
        this.currentExchangeIdx >= 0 &&
        targetExIdx === this.currentExchangeIdx + 1;
      this.spawnExchange(targetExIdx, animateTurnover);
    }

    let lastVisibleOutgoingIdx = -1;

    for (let i = 0; i < this.bubbleNodes.length; i++) {
      const node = this.bubbleNodes[i];
      const lineStart = Number(node.line.time_ms) || 0;
      const firstWordStart =
        node.words.length > 0 ? Number(node.words[0].start_ms) || lineStart : lineStart;
      const typingLeadMs = node.isIncoming ? 240 : 0;

      if (positionMs + 40 < lineStart - typingLeadMs) {
        continue;
      }

      // Reveal bubble with spring entrance
      if (!node.shown) {
        node.shown = true;
        void node.rowEl.offsetWidth;
        node.rowEl.classList.remove("is-pending");
        node.rowEl.classList.add("is-visible");
      }

      if (!node.isIncoming) {
        lastVisibleOutgoingIdx = i;
      }

      // Count how many words should be visible at positionMs
      let targetWords = 0;
      for (let w = 0; w < node.words.length; w++) {
        if ((Number(node.words[w].start_ms) || lineStart) <= positionMs + 50) {
          targetWords = w + 1;
        } else {
          break;
        }
      }

      if (targetWords === 0 && node.isIncoming) {
        if (!node.typingDotsShown) {
          node.typingDotsShown = true;
          node.textEl.innerHTML = `<span class="le-msg-typing" aria-hidden="true"><i></i><i></i><i></i></span>`;
        }
      } else {
        if (node.typingDotsShown) {
          node.typingDotsShown = false;
          node.textEl.textContent = "";
          node.revealedCount = 0;
        }

        if (targetWords < node.revealedCount) {
          node.textEl.textContent = "";
          node.revealedCount = 0;
        }

        while (node.revealedCount < targetWords && node.revealedCount < node.words.length) {
          const wObj = node.words[node.revealedCount];
          if (node.revealedCount > 0) {
            node.textEl.appendChild(document.createTextNode(" "));
          }
          const span = document.createElement("span");
          span.className = "le-msg-word";
          span.textContent = wObj.word;
          node.textEl.appendChild(span);
          node.revealedCount += 1;
        }
      }
    }

    // Only the bottom-most visible outgoing bubble displays the bottom-right speech tail
    for (let i = 0; i < this.bubbleNodes.length; i++) {
      const node = this.bubbleNodes[i];
      if (!node.isIncoming) {
        node.bubbleEl.classList.toggle("has-tail", i === lastVisibleOutgoingIdx);
      }
    }
  }
}
