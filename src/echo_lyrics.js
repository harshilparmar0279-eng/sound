// Dual-Layer Zooming Serif with Sweeping Metallic Sheen synced lyrics renderer ("Echo" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_ECHO_RAW = [
  { time_ms: 0, end_ms: 1500, text: "I'M HOLDIN'" },
  { time_ms: 1500, end_ms: 3100, text: "TIGHT," },
  { time_ms: 3250, end_ms: 4800, text: "WANT YOU" },
  { time_ms: 4800, end_ms: 6400, text: "TO TAKE ME" },
  { time_ms: 6550, end_ms: 8200, text: "FOR A RI-IDE," },
  { time_ms: 8200, end_ms: 9800, text: "RIDE" },
];

export const SAMPLE_ECHO_DURATION_MS = 10400;

const INDIC_RE = /[\u0900-\u0D7F]/;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildWordsForLine(line, nextLineStartMs) {
  if (line.words && line.words.length > 0) return line.words;
  const tokens = String(line.text || "").split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const start = Number(line.time_ms) || 0;
  const rawEnd = Number(line.end_ms) || (nextLineStartMs ? Math.min(start + 3200, nextLineStartMs - 60) : start + 2400);
  const dur = Math.max(320, rawEnd - start);
  const totalWeight = tokens.reduce((acc, w) => acc + Math.max(1, w.length) + 1, 0) || 1;
  let acc = 0;
  return tokens.map((w, idx) => {
    const start_ms = start + Math.round((dur * acc) / totalWeight);
    acc += Math.max(1, w.length) + 1;
    const w_end = idx + 1 === tokens.length ? start + dur : start + Math.round((dur * acc) / totalWeight);
    return { word: w, start_ms, end_ms: Math.max(start_ms + 90, w_end) };
  });
}

function splitLineIntoBalancedRows(words) {
  if (words.length <= 2) return [words];
  const fullLen = words.reduce((s, w) => s + w.word.length + 1, 0);
  if (words.length <= 3 && fullLen <= 16) return [words];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid), words.slice(mid)];
}

function parseHexToRgb(hex) {
  const clean = String(hex || "").trim().replace("#", "");
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 236,
      g: parseInt(clean.slice(2, 4), 16) || 72,
      b: parseInt(clean.slice(4, 6), 16) || 153,
    };
  }
  return { r: 236, g: 72, b: 153 };
}

function buildGradientStops(config, textColor, albumRgb, isLightBg, hasArtwork) {
  if (config.lyrics_color && config.lyrics_color !== "album") {
    const c = parseHexToRgb(textColor);
    if (isLightBg) {
      return [
        `rgb(${Math.round(c.r * 0.35)}, ${Math.round(c.g * 0.35)}, ${Math.round(c.b * 0.35)})`,
        `rgb(${Math.round(c.r * 0.6)}, ${Math.round(c.g * 0.6)}, ${Math.round(c.b * 0.6)})`,
        `rgb(${Math.round(c.r * 0.25)}, ${Math.round(c.g * 0.25)}, ${Math.round(c.b * 0.25)})`,
      ];
    }
    return [
      `rgb(${Math.round(c.r * 0.65)}, ${Math.round(c.g * 0.55)}, ${Math.round(c.b * 0.65)})`,
      `rgb(${c.r}, ${c.g}, ${c.b})`,
      `rgb(${Math.min(255, c.r + 60)}, ${Math.min(255, c.g + 60)}, ${Math.min(255, c.b + 60)})`,
    ];
  }
  if (hasArtwork && albumRgb) {
    const [r, g, b] = albumRgb;
    if (isLightBg) {
      return [
        `rgb(${Math.round(r * 0.38)}, ${Math.round(g * 0.3)}, ${Math.round(b * 0.42)})`,
        `rgb(${Math.round(r * 0.55)}, ${Math.round(g * 0.45)}, ${Math.round(b * 0.55)})`,
        `rgb(${Math.round(r * 0.3)}, ${Math.round(g * 0.25)}, ${Math.round(b * 0.38)})`,
      ];
    }
    return [
      `rgb(${Math.min(255, r + 20)}, ${Math.max(25, Math.round(g * 0.65))}, ${Math.max(40, Math.round(b * 0.7))})`,
      `rgb(${Math.min(255, r + 55)}, ${Math.min(255, g + 25)}, ${Math.min(255, b + 55)})`,
      `rgb(${Math.max(60, Math.round(r * 0.7))}, ${Math.max(40, Math.round(g * 0.5))}, ${Math.min(255, b + 75)})`,
    ];
  }
  if (isLightBg) {
    return ["#4c1d95", "#9d174d", "#1e1b4b"];
  }
  return ["#991b1b", "#ec4899", "#6d28d9"];
}

export class EchoEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.stageEl = null;
    this.bgEl = null;
    this.fgEl = null;
    this.lastStanzaKey = "";
    this.lastGradKey = "";
    this.lastStanzaIdx = -1;
    this.lastFrameMs = 0;
    this.smoothFgScale = 1.0;
    this.smoothBgScale = 2.35;
    this.fgFitScale = 1.0;
    this.whipUntil = 0;
  }

  reset() {
    this.stageEl = null;
    this.bgEl = null;
    this.fgEl = null;
    this.lastStanzaKey = "";
    this.lastGradKey = "";
    this.lastStanzaIdx = -1;
    this.lastFrameMs = 0;
    this.smoothFgScale = 1.0;
    this.smoothBgScale = 2.35;
    this.fgFitScale = 1.0;
    this.whipUntil = 0;
  }

  computeFgFitScale() {
    if (!this.stageEl || !this.fgEl) return 1.0;
    const sw = this.stageEl.clientWidth || window.innerWidth || 1920;
    const fw = this.fgEl.scrollWidth || this.fgEl.offsetWidth || 0;
    if (fw <= 0) return 1.0;
    return Math.min(1.0, (sw * 0.86) / fw);
  }

  render({ activeLines, positionMs, nowMs = performance.now(), timeSec, config, textColor, albumRgb, bg = "black", isLightBg, hasArtwork, fft }) {
    if (!activeLines || activeLines.length === 0) return;

    const perfMode = config.performance_mode || "best";
    if (perfMode === "light" && this.lastFrameMs && nowMs - this.lastFrameMs < 32) {
      return;
    }
    const dt = this.lastFrameMs ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000)) : 0.016;
    this.lastFrameMs = nowMs;

    const sheenPct = Math.max(0, Math.min(100, Number(config.lyrics_sheen ?? 75))) / 100;
    const lightLeaksOn = config.lyrics_light_leaks !== false;
    const isTranslucentBg = bg === "cover" || bg === "aura" || bg === "live";
    const bass = Number(fft?.bass || 0);

    // Locate active line -> 2-line stanza
    let lineIdx = 0;
    for (let i = 0; i < activeLines.length; i++) {
      if ((Number(activeLines[i].time_ms) || 0) <= positionMs + 60) {
        lineIdx = i;
      } else {
        break;
      }
    }

    const stanzaIdx = Math.floor(lineIdx / 2);
    const stanzaStart = stanzaIdx * 2;
    const rawStanzaLines = activeLines.slice(stanzaStart, stanzaStart + 2);
    const localActive = lineIdx - stanzaStart;

    const stanzaData = rawStanzaLines.map((ln, idx) => {
      const nextStart =
        stanzaStart + idx + 1 < activeLines.length ? Number(activeLines[stanzaStart + idx + 1].time_ms) || 0 : 0;
      const ws = buildWordsForLine(ln, nextStart);
      return { line: ln, words: ws };
    });

    // Build max-2-row visual display
    const visualRows = [];
    stanzaData.forEach((item, sIdx) => {
      const chunks = stanzaData.length === 1 ? splitLineIntoBalancedRows(item.words) : [item.words];
      chunks.forEach((chunk) => {
        visualRows.push({
          words: chunk,
          lineOrder: sIdx,
        });
      });
    });
    const cappedRows = visualRows.slice(0, 2);
    const stanzaText = cappedRows.map((r) => r.words.map((w) => w.word).join(" ")).join(" ");
    const isIndic = INDIC_RE.test(stanzaText);

    const stStartMs = Number(rawStanzaLines[0]?.time_ms) || 0;
    const stEndMs = Math.max(
      stStartMs + 800,
      Number(rawStanzaLines[rawStanzaLines.length - 1]?.end_ms) || stStartMs + 3200
    );
    const stanzaProg = Math.max(0, Math.min(1, (positionMs - stStartMs) / Math.max(400, stEndMs - stStartMs)));

    const stops = buildGradientStops(config, textColor, albumRgb, isLightBg, hasArtwork);

    // Smooth dt-damped zoom: foreground gentle 0.98->1.04, giant background echo 2.35->2.65
    const targetFgScale = 0.98 + stanzaProg * 0.06;
    const targetBgScale = 2.35 + stanzaProg * 0.3;
    const k = 1 - Math.exp(-8 * dt);
    if (stanzaIdx !== this.lastStanzaIdx) {
      this.lastStanzaIdx = stanzaIdx;
      this.whipUntil = nowMs + 160;
      this.smoothFgScale = 0.96;
      this.smoothBgScale = 2.3;
    } else {
      this.smoothFgScale += (targetFgScale - this.smoothFgScale) * k;
      this.smoothBgScale += (targetBgScale - this.smoothBgScale) * k;
    }

    const stanzaKey = `${stanzaIdx}|${lightLeaksOn ? 1 : 0}|${perfMode}|${isIndic ? 1 : 0}`;
    if (stanzaKey !== this.lastStanzaKey || !this.stageEl || !this.contentEl.contains(this.stageEl)) {
      this.lastStanzaKey = stanzaKey;
      this.lastGradKey = "";

      const buildStanzaHtml = () => {
        const rowsHtml = cappedRows
          .map((row, rIdx) => {
            const wordsHtml = row.words
              .map((wObj, wi) => `<span class="le-echo-word" data-w="${wi}">${escapeHtml(wObj.word)}</span>`)
              .join("");
            return `<div class="le-echo-row" data-r="${rIdx}">${wordsHtml}</div>`;
          })
          .join("");
        return `<div class="le-echo-stanza">${rowsHtml}</div>`;
      };

      const stanzaMarkup = buildStanzaHtml();
      this.contentEl.innerHTML = `
        <div class="le-echo-stage ${this.isPreview ? "is-preview" : ""} ${perfMode === "light" ? "is-light-perf" : ""} ${isIndic ? "is-indic" : ""} ${nowMs < this.whipUntil ? "whip-in" : ""}">
          ${lightLeaksOn ? '<div class="le-echo-leak left"></div><div class="le-echo-leak right"></div>' : ""}
          <div class="le-echo-layer is-bg">${stanzaMarkup}</div>
          <div class="le-echo-layer is-fg">${stanzaMarkup}</div>
        </div>
      `;
      this.stageEl = this.contentEl.querySelector(".le-echo-stage");
      this.bgEl = this.contentEl.querySelector(".le-echo-layer.is-bg");
      this.fgEl = this.contentEl.querySelector(".le-echo-layer.is-fg");
      this.fgFitScale = this.computeFgFitScale();
    }

    if (!this.stageEl) return;

    // Clipped metallic sheen gradient STRICTLY inside letterforms (animated via background-position)
    const sheenAlpha = (0.96 * sheenPct).toFixed(2);
    const gradKey = `${stops.join("|")}|${sheenAlpha}`;
    if (gradKey !== this.lastGradKey) {
      this.lastGradKey = gradKey;
      const clippedGrad = `linear-gradient(110deg, ${stops[0]} 0%, ${stops[1]} 36%, rgba(255,255,255,${sheenAlpha}) 48%, ${stops[2]} 60%, ${stops[0]} 100%)`;
      if (this.fgEl) this.fgEl.style.backgroundImage = clippedGrad;
      if (this.bgEl) this.bgEl.style.backgroundImage = clippedGrad;
      this.stageEl.style.setProperty("--echo-leak-c1", stops[0]);
      this.stageEl.style.setProperty("--echo-leak-c2", stops[1]);
    }

    const leakAlpha = (0.14 + bass * 0.14).toFixed(2);
    this.stageEl.classList.toggle("is-translucent-bg", isTranslucentBg);
    this.stageEl.style.setProperty("--echo-leak-a", leakAlpha);

    // Word-by-word reveal without changing layout/position
    cappedRows.forEach((row, rIdx) => {
      const rev =
        row.lineOrder < localActive
          ? row.words.length
          : row.lineOrder === localActive
          ? row.words.filter((w) => w.start_ms <= positionMs + 40).length
          : 0;
      [this.bgEl, this.fgEl].forEach((layer) => {
        const rowEl = layer?.querySelector(`.le-echo-row[data-r="${rIdx}"]`);
        if (!rowEl) return;
        rowEl.querySelectorAll(".le-echo-word").forEach((wEl, wi) => {
          wEl.classList.toggle("is-revealed", wi < rev);
        });
      });
    });

    // Dead-center anchoring: translate3d(-50%, -50%, 0) scale(...)
    const sweepFg = ((timeSec * (26 + sheenPct * 32)) % 100);
    const sweepBg = ((timeSec * (26 + sheenPct * 32) + 22) % 100);
    if (this.bgEl) {
      this.bgEl.style.transform = `translate3d(-50%, -50%, 0) scale(${(this.smoothBgScale * this.fgFitScale).toFixed(4)})`;
      this.bgEl.style.backgroundPosition = `${(100 - sweepBg).toFixed(1)}% 50%`;
    }
    if (this.fgEl) {
      this.fgEl.style.transform = `translate3d(-50%, -50%, 0) scale(${(this.smoothFgScale * this.fgFitScale).toFixed(4)})`;
      this.fgEl.style.backgroundPosition = `${(100 - sweepFg).toFixed(1)}% 50%`;
    }
  }
}
