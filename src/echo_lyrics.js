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
      r: parseInt(clean.slice(0, 2), 16) || 219,
      g: parseInt(clean.slice(2, 4), 16) || 39,
      b: parseInt(clean.slice(4, 6), 16) || 119,
    };
  }
  return { r: 219, g: 39, b: 119 };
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
  return ["#b91c1c", "#db2777", "#6d28d9"];
}

export class EchoEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.lastSig = "";
    this.lastStanzaIdx = -1;
  }

  reset() {
    this.lastSig = "";
    this.lastStanzaIdx = -1;
  }

  render({ activeLines, positionMs, timeSec, config, textColor, albumRgb, isLightBg, hasArtwork, fft }) {
    if (!activeLines || activeLines.length === 0) return;

    const perfMode = config.performance_mode || "best";
    const sheenPct = Math.max(0, Math.min(100, Number(config.lyrics_sheen ?? 75))) / 100;
    const lightLeaksOn = config.lyrics_light_leaks !== false;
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
    const stanzaLines = activeLines.slice(stanzaStart, stanzaStart + 2);
    const localActive = lineIdx - stanzaStart;

    const stStartMs = Number(stanzaLines[0]?.time_ms) || 0;
    const stEndMs = Math.max(stStartMs + 800, Number(stanzaLines[stanzaLines.length - 1]?.end_ms) || stStartMs + 3200);
    const stanzaProg = Math.max(0, Math.min(1, (positionMs - stStartMs) / Math.max(400, stEndMs - stStartMs)));

    const revCounts = stanzaLines.map((ln, idx) => {
      const ws = buildWordsForLine(ln);
      if (idx < localActive) return ws.length;
      return ws.filter((w) => w.start_ms <= positionMs + 40).length;
    });

    const stops = buildGradientStops(config, textColor, albumRgb, isLightBg, hasArtwork);
    const fgScale = 0.98 + stanzaProg * 0.08;
    const bgScale = 0.94 + stanzaProg * 0.24;

    // Sweeping metallic highlight position (0..100%)
    const sweepPos = ((timeSec * (28 + sheenPct * 34)) % 140) - 20;
    const echoSweepPos = ((timeSec * (28 + sheenPct * 34) + 28) % 140) - 20;
    const sheenAlpha = (0.95 * sheenPct).toFixed(2);

    const fgGrad = `linear-gradient(110deg, ${stops[0]} 0%, ${stops[1]} ${Math.max(0, sweepPos - 11)}%, rgba(255,255,255,${sheenAlpha}) ${sweepPos}%, ${stops[2]} ${Math.min(100, sweepPos + 11)}%, ${stops[2]} 100%)`;
    const bgGrad = `linear-gradient(110deg, ${stops[0]} 0%, ${stops[1]} ${Math.max(0, echoSweepPos - 13)}%, rgba(255,255,255,${(sheenPct * 0.85).toFixed(2)}) ${echoSweepPos}%, ${stops[2]} ${Math.min(100, echoSweepPos + 13)}%, ${stops[2]} 100%)`;

    const isWhip = stanzaIdx !== this.lastStanzaIdx;
    if (isWhip) this.lastStanzaIdx = stanzaIdx;

    const sig = `${stanzaIdx}|${revCounts.join(",")}|${stops.join(",")}|${lightLeaksOn ? 1 : 0}|${sheenPct.toFixed(2)}|${perfMode}`;
    if (sig !== this.lastSig || !this.contentEl.querySelector(".le-echo-stage")) {
      this.lastSig = sig;

      const buildRows = (isEcho) =>
        stanzaLines
          .map((ln, idx) => {
            const ws = buildWordsForLine(ln);
            const rev = revCounts[idx];
            if (rev <= 0) return "";
            const wordsHtml = ws
              .slice(0, rev)
              .map((wObj) => `<span class="le-echo-word">${escapeHtml(wObj.word)}</span>`)
              .join(" ");
            return `<div class="le-echo-row">${wordsHtml}</div>`;
          })
          .filter(Boolean)
          .join("");

      const leakAlpha = (0.14 + bass * 0.2).toFixed(2);

      this.contentEl.innerHTML = `
        <div class="le-echo-stage ${this.isPreview ? "is-preview" : ""} ${perfMode === "light" ? "is-light-perf" : ""} ${isWhip ? "whip-in" : ""}" style="--echo-leak-a:${leakAlpha};--echo-leak-c1:${stops[0]};--echo-leak-c2:${stops[1]};">
          ${lightLeaksOn ? '<div class="le-echo-leak left"></div><div class="le-echo-leak right"></div>' : ""}
          <div class="le-echo-layer is-bg" style="transform:scale(${bgScale.toFixed(3)});background-image:${bgGrad};">${buildRows(true)}</div>
          <div class="le-echo-layer is-fg" style="transform:scale(${fgScale.toFixed(3)});background-image:${fgGrad};">${buildRows(false)}</div>
        </div>
      `;
    } else {
      const bgEl = this.contentEl.querySelector(".le-echo-layer.is-bg");
      const fgEl = this.contentEl.querySelector(".le-echo-layer.is-fg");
      if (bgEl) {
        bgEl.style.transform = `scale(${bgScale.toFixed(3)})`;
        bgEl.style.backgroundImage = bgGrad;
      }
      if (fgEl) {
        fgEl.style.transform = `scale(${fgScale.toFixed(3)})`;
        fgEl.style.backgroundImage = fgGrad;
      }
    }
  }
}
