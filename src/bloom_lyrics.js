// Dreamy Halation-Glow Justified Block synced lyrics renderer ("Bloom" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_BLOOM_RAW = [
  { time_ms: 0, end_ms: 950, text: "meri" },
  { time_ms: 950, end_ms: 2100, text: "zindagi" },
  { time_ms: 2100, end_ms: 3300, text: "hai tu" },
  // > 1.2s pause triggers glowing pause dots (▪ ▪ ▪)
  { time_ms: 5000, end_ms: 6000, text: "aankhon" },
  { time_ms: 6000, end_ms: 7100, text: "ki nami" },
  { time_ms: 7100, end_ms: 8400, text: "hai tu" },
  { time_ms: 8700, end_ms: 9700, text: "sab hai" },
  { time_ms: 9700, end_ms: 10900, text: "par kami" },
  { time_ms: 10900, end_ms: 12300, text: "hai tu" },
];

export const SAMPLE_BLOOM_DURATION_MS = 13200;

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

function buildStanzas(lines) {
  const stanzas = [];
  let cur = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const words = buildWordsForLine(l);
    if (!words.length) continue;
    const startMs = Number(l.time_ms) || words[0].start_ms || 0;
    const endMs = Math.max(startMs + 400, Number(l.end_ms) || words[words.length - 1].end_ms || startMs + 2500);
    const prevEnd = cur.length ? cur[cur.length - 1].endMs : startMs;
    const gap = startMs - prevEnd;
    if (cur.length > 0 && (gap > 1200 || cur.length >= 3)) {
      stanzas.push({
        lines: cur,
        startMs: cur[0].startMs,
        endMs: cur[cur.length - 1].endMs,
      });
      cur = [];
    }
    cur.push({ text: l.text || "", words, startMs, endMs });
  }
  if (cur.length) {
    stanzas.push({
      lines: cur,
      startMs: cur[0].startMs,
      endMs: cur[cur.length - 1].endMs,
    });
  }
  return stanzas;
}

function parseHexToRgb(hex) {
  const clean = String(hex || "").trim().replace("#", "");
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 253,
      g: parseInt(clean.slice(2, 4), 16) || 224,
      b: parseInt(clean.slice(4, 6), 16) || 71,
    };
  }
  return { r: 253, g: 224, b: 71 };
}

function pastelizeRgb(rgb) {
  return {
    r: Math.round(rgb.r * 0.55 + 255 * 0.45),
    g: Math.round(rgb.g * 0.55 + 243 * 0.45),
    b: Math.round(rgb.b * 0.55 + 161 * 0.45),
  };
}

export class BloomEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.lastSig = "";
    this.stanzas = [];
    this.lastLinesRef = null;
  }

  reset() {
    this.lastSig = "";
    this.lastLinesRef = null;
    this.stanzas = [];
  }

  render({ activeLines, positionMs, config, textColor, albumRgb, isLightBg, hasArtwork }) {
    if (!activeLines || activeLines.length === 0) return;
    if (this.lastLinesRef !== activeLines) {
      this.lastLinesRef = activeLines;
      this.stanzas = buildStanzas(activeLines);
    }
    if (!this.stanzas.length) return;

    const glowPct = Math.max(0, Math.min(100, Number(config.lyrics_glow ?? 65))) / 100;
    const perfMode = config.performance_mode || "best";

    // Determine bloom text & halo color
    let inkColor = textColor;
    let haloRgb;
    if (isLightBg) {
      inkColor = "#111113";
      haloRgb = config.lyrics_color === "album" ? { r: 245, g: 158, b: 11 } : parseHexToRgb(textColor);
    } else if (config.lyrics_color === "album") {
      const base = hasArtwork && albumRgb ? pastelizeRgb(albumRgb) : { r: 253, g: 224, b: 71 };
      inkColor = `rgb(${base.r}, ${base.g}, ${base.b})`;
      haloRgb = base;
    } else {
      haloRgb = parseHexToRgb(textColor);
    }

    const r1 = (6 * glowPct * (this.isPreview ? 0.65 : 1)).toFixed(1);
    const r2 = (18 * glowPct * (this.isPreview ? 0.65 : 1)).toFixed(1);
    const r3 = (38 * glowPct * (this.isPreview ? 0.65 : 1)).toFixed(1);
    const haloCss =
      glowPct <= 0.01
        ? "none"
        : `0 0 ${r1}px rgba(${haloRgb.r}, ${haloRgb.g}, ${haloRgb.b}, ${(0.75 * glowPct).toFixed(2)}), 0 0 ${r2}px rgba(${haloRgb.r}, ${haloRgb.g}, ${haloRgb.b}, ${(0.48 * glowPct).toFixed(2)}), 0 0 ${r3}px rgba(${haloRgb.r}, ${haloRgb.g}, ${haloRgb.b}, ${(0.24 * glowPct).toFixed(2)})`;

    // Locate active stanza or inter-stanza pause
    let stanzaIdx = -1;
    let isPauseDots = false;
    let isFadingOut = false;

    for (let i = 0; i < this.stanzas.length; i++) {
      const st = this.stanzas[i];
      if (positionMs >= st.startMs - 80 && positionMs <= st.endMs + 530) {
        stanzaIdx = i;
        if (positionMs > st.endMs + 250) isFadingOut = true;
        break;
      }
      if (positionMs < st.startMs - 80) {
        const prevEnd = i > 0 ? this.stanzas[i - 1].endMs : 0;
        if (st.startMs - prevEnd > 1200) {
          isPauseDots = true;
        } else {
          stanzaIdx = Math.max(0, i - 1);
        }
        break;
      }
    }

    if (stanzaIdx === -1 && !isPauseDots) {
      const last = this.stanzas[this.stanzas.length - 1];
      if (positionMs > last.endMs + 530) {
        isPauseDots = true;
      } else {
        stanzaIdx = 0;
      }
    }

    const st = stanzaIdx >= 0 ? this.stanzas[stanzaIdx] : null;
    const revealedCounts = st
      ? st.lines.map((ln) => ln.words.filter((w) => w.start_ms <= positionMs + 40).length)
      : [];
    const sig = `${stanzaIdx}|${isPauseDots ? 1 : 0}|${isFadingOut ? 1 : 0}|${revealedCounts.join(",")}|${inkColor}|${glowPct.toFixed(2)}|${perfMode}`;
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    const opticalBlur = perfMode === "best" && glowPct > 0.05 ? "0.3px" : "0px";

    if (isPauseDots || !st) {
      this.contentEl.innerHTML = `
        <div class="le-bloom-stage ${this.isPreview ? "is-preview" : ""}" style="--bloom-color:${inkColor};--bloom-shadow:${haloCss};--bloom-blur:${opticalBlur};">
          <div class="le-bloom-dots" aria-hidden="true">
            <span class="le-bloom-dot"></span>
            <span class="le-bloom-dot"></span>
            <span class="le-bloom-dot"></span>
          </div>
        </div>
      `;
      return;
    }

    const activeLinesCount = revealedCounts.filter((c) => c > 0).length;
    const rowsHtml = st.lines
      .map((ln, idx) => {
        const rev = revealedCounts[idx];
        if (rev <= 0) return "";
        const visibleWords = ln.words.slice(0, rev);
        const rowMode =
          visibleWords.length === 1
            ? activeLinesCount <= 1
              ? "single-center"
              : "single-left"
            : "justified";
        const wordsHtml = visibleWords
          .map((w) => `<span class="le-bloom-word">${escapeHtml(w.word)}</span>`)
          .join("");
        return `<div class="le-bloom-row ${rowMode}">${wordsHtml}</div>`;
      })
      .filter(Boolean)
      .join("");

    this.contentEl.innerHTML = `
      <div class="le-bloom-stage ${this.isPreview ? "is-preview" : ""}" style="--bloom-color:${inkColor};--bloom-shadow:${haloCss};--bloom-blur:${opticalBlur};">
        <div class="le-bloom-block ${isFadingOut ? "is-fading" : ""}">
          ${rowsHtml}
        </div>
      </div>
    `;
  }
}
