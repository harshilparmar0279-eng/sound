// Magazine / Zine Cutout Kinetic Type synced lyrics renderer ("Collage" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_COLLAGE_RAW = [
  { time_ms: 0, end_ms: 1850, text: "Legend of the fall" },
  { time_ms: 1850, end_ms: 3800, text: "took the year like" },
  { time_ms: 3800, end_ms: 5800, text: "now she hit the grocery" },
  { time_ms: 5800, end_ms: 7800, text: "shop looking lavish" },
];

export const SAMPLE_COLLAGE_DURATION_MS = 8200;

const CONNECTORS = new Set([
  "a", "an", "of", "in", "on", "at", "to", "the", "and", "or", "is", "it",
  "for", "by", "my", "me", "we", "he", "she", "you", "now", "like", "with",
]);

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hashFloat(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function parseHexRgb(hex) {
  if (!hex || typeof hex !== "string") return null;
  const clean = hex.trim().replace("#", "");
  if (clean.length !== 6) return null;
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function boostAlbumStripRgb([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 16) {
    // Low-saturation album cover -> vibrant Rose/Pink fallback #ec4899
    return [236, 72, 153];
  }
  const scale = Math.min(2.0, 225 / Math.max(max, 1));
  return [
    clamp(Math.round(r * scale + 12), 24, 248),
    clamp(Math.round(g * scale + 12), 24, 248),
    clamp(Math.round(b * scale + 12), 24, 248),
  ];
}

function resolveAccentStrip(config, albumRgb, thumbnailUrl) {
  const chosen = (config.lyrics_color || "#ffffff").toLowerCase();
  let rgb = [236, 72, 153]; // Vibrant Rose/Pink #ec4899 default/idle

  if (chosen === "album") {
    rgb = thumbnailUrl && albumRgb ? boostAlbumStripRgb(albumRgb) : [236, 72, 153];
  } else if (chosen !== "#ffffff" && chosen !== "#000000") {
    const parsed = parseHexRgb(chosen);
    if (parsed) rgb = parsed;
  }

  const [r, g, b] = rgb;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const textColor = lum > 0.68 ? "#111113" : "#ffffff";
  return {
    bgColor: `rgb(${r}, ${g}, ${b})`,
    textColor,
  };
}

function buildWordsForLine(line) {
  if (line.words && line.words.length > 0) return line.words;
  const tokens = String(line.text || "")
    .split(/\s+/)
    .filter(Boolean);
  const start = Number(line.time_ms) || 0;
  const end = Math.max(start + 400, Number(line.end_ms) || start + 2800);
  const dur = Math.max(350, end - start);
  const totalWeight = tokens.reduce((acc, w) => acc + w.length + 1, 0) || 1;
  let acc = 0;
  return tokens.map((w, idx) => {
    const start_ms = start + Math.round((dur * acc) / totalWeight);
    acc += w.length + 1;
    const w_end =
      idx + 1 === tokens.length
        ? end
        : start + Math.round((dur * acc) / totalWeight);
    return { word: w, start_ms, end_ms: Math.max(start_ms + 70, w_end) };
  });
}

function groupIntoStanzas(lines) {
  if (!lines || lines.length === 0) return [];
  const stanzas = [];
  let bucket = [];
  let wordCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const words = buildWordsForLine(line);
    const prev = bucket.length > 0 ? bucket[bucket.length - 1] : null;
    const prevEnd = prev
      ? Number(prev.end_ms) || (Number(prev.time_ms) || 0) + 2800
      : 0;
    const gapMs = prev ? (Number(line.time_ms) || 0) - prevEnd : 0;

    if (
      bucket.length > 0 &&
      (gapMs > 2000 || bucket.length >= 2 && wordCount + words.length > 14 || bucket.length >= 3)
    ) {
      stanzas.push(bucket);
      bucket = [];
      wordCount = 0;
    }

    bucket.push({ ...line, words });
    wordCount += words.length;
  }

  if (bucket.length > 0) {
    stanzas.push(bucket);
  }
  return stanzas;
}

function pickFontTreatment(wordStr, seed) {
  const clean = wordStr.replace(/[.,!?;:'"()[\]]/g, "").toLowerCase();
  if (CONNECTORS.has(clean) && clean.length <= 4) {
    return hashFloat(seed + 3) < 0.52 ? "serif" : "small";
  }
  const h = hashFloat(seed);
  if (h < 0.36) return "impact";
  if (h < 0.64) return "serif";
  if (h < 0.88) return "condensed";
  return "impact";
}

function pickStripStyle(seed, prev1, prev2) {
  const styles = ["floating", "paper", "accent"];
  let idx = Math.floor(hashFloat(seed + 19) * 3) % 3;
  // Never place more than 2 identical strip styles side-by-side
  if (styles[idx] === prev1 && styles[idx] === prev2) {
    idx = (idx + 1) % 3;
  }
  return styles[idx];
}

export class CollageEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.stageEl = null;
    this.activeStanzaEl = null;
    this.stanzas = [];
    this.wordNodes = [];
    this.lastLinesSig = "";
    this.lastStyleSig = "";
    this.currentStanzaIdx = -1;
    this.lastPositionMs = -1;
  }

  ensureDom() {
    if (this.stageEl && this.contentEl.contains(this.stageEl)) return;
    this.contentEl.innerHTML = `
      <div class="le-collage-stage ${this.isPreview ? "is-preview" : ""}"></div>
    `;
    this.stageEl = this.contentEl.querySelector(".le-collage-stage");
    this.activeStanzaEl = null;
    this.wordNodes = [];
    this.currentStanzaIdx = -1;
    this.lastStyleSig = "";
  }

  reset() {
    this.stageEl = null;
    this.activeStanzaEl = null;
    this.stanzas = [];
    this.wordNodes = [];
    this.lastLinesSig = "";
    this.lastStyleSig = "";
    this.currentStanzaIdx = -1;
    this.lastPositionMs = -1;
  }

  spawnStanza(stanzaIdx, animateDissolve, trackSeed) {
    const prevEl = this.activeStanzaEl;
    if (prevEl) {
      if (animateDissolve) {
        prevEl.classList.add("is-dissolving");
        setTimeout(() => {
          if (prevEl.parentNode) prevEl.parentNode.removeChild(prevEl);
        }, 420);
      } else if (prevEl.parentNode) {
        prevEl.parentNode.removeChild(prevEl);
      }
    }

    const stanzaEl = document.createElement("div");
    stanzaEl.className = "le-collage-stanza";
    this.stageEl.appendChild(stanzaEl);
    this.activeStanzaEl = stanzaEl;
    this.currentStanzaIdx = stanzaIdx;
    this.wordNodes = [];

    const lines = this.stanzas[stanzaIdx] || [];
    let prevStrip1 = "";
    let prevStrip2 = "";
    let globalWordOffset = 0;

    for (let l = 0; l < lines.length; l++) {
      const line = lines[l];
      const lineRowEl = document.createElement("div");
      lineRowEl.className = "le-collage-line";

      for (let w = 0; w < line.words.length; w++) {
        const wObj = line.words[w];
        const seed = trackSeed + stanzaIdx * 101 + globalWordOffset * 17;
        globalWordOffset += 1;

        const fontStyle = pickFontTreatment(wObj.word, seed);
        const stripStyle = pickStripStyle(seed, prevStrip1, prevStrip2);
        prevStrip2 = prevStrip1;
        prevStrip1 = stripStyle;

        const tiltDeg = (hashFloat(seed + 43) * 2 - 1) * 4.0; // [-4, +4] deg
        const jitterY = (hashFloat(seed + 71) * 2 - 1) * (this.isPreview ? 1.5 : 4.0);

        const el = document.createElement("span");
        el.className = `le-collage-word font-${fontStyle} strip-${stripStyle} is-pending`;
        el.style.setProperty("--c-tilt-base", tiltDeg.toFixed(2));
        el.style.setProperty("--c-jitter-y", `${jitterY.toFixed(1)}px`);
        el.textContent = wObj.word;

        lineRowEl.appendChild(el);
        this.wordNodes.push({
          wordObj: wObj,
          el,
          stamped: false,
        });
      }

      stanzaEl.appendChild(lineRowEl);
    }
  }

  render({
    activeLines,
    positionMs,
    config,
    isLightBg,
    albumRgb,
    thumbnailUrl,
    trackTitle = "",
  }) {
    this.ensureDom();
    if (!activeLines || activeLines.length === 0) return;

    const perfMode = config.performance_mode || "best";
    const tiltRatio = clamp(Number(config.lyrics_tilt ?? 35), 0, 100) / 100;
    const accent = resolveAccentStrip(config, albumRgb, thumbnailUrl);
    const styleSig = `${isLightBg}|${perfMode}|${tiltRatio.toFixed(2)}|${accent.bgColor}|${accent.textColor}`;

    if (styleSig !== this.lastStyleSig) {
      this.lastStyleSig = styleSig;
      this.stageEl.classList.toggle("is-light", Boolean(isLightBg));
      this.stageEl.classList.toggle("perf-balanced", perfMode === "balanced");
      this.stageEl.classList.toggle("perf-light", perfMode === "light");
      this.stageEl.style.setProperty("--collage-tilt-scale", tiltRatio.toFixed(3));
      this.stageEl.style.setProperty("--collage-accent-bg", accent.bgColor);
      this.stageEl.style.setProperty("--collage-accent-fg", accent.textColor);
    }

    const linesSig = `${trackTitle}|${activeLines.length}|${activeLines[0]?.text || ""}|${
      activeLines[activeLines.length - 1]?.text || ""
    }`;
    if (linesSig !== this.lastLinesSig) {
      this.lastLinesSig = linesSig;
      this.stanzas = groupIntoStanzas(activeLines);
      this.currentStanzaIdx = -1;
    }

    if (this.stanzas.length === 0) return;

    let targetStanzaIdx = 0;
    for (let i = 0; i < this.stanzas.length; i++) {
      const firstLine = this.stanzas[i][0];
      if ((Number(firstLine.time_ms) || 0) <= positionMs + 80) {
        targetStanzaIdx = i;
      } else {
        break;
      }
    }

    const seekedBackward = this.lastPositionMs >= 0 && positionMs + 500 < this.lastPositionMs;
    this.lastPositionMs = positionMs;

    if (targetStanzaIdx !== this.currentStanzaIdx || seekedBackward) {
      const animateDissolve =
        !seekedBackward &&
        this.currentStanzaIdx >= 0 &&
        targetStanzaIdx === this.currentStanzaIdx + 1;
      let trackSeed = 0;
      for (let i = 0; i < trackTitle.length; i++) {
        trackSeed += trackTitle.charCodeAt(i) * (i + 1);
      }
      this.spawnStanza(targetStanzaIdx, animateDissolve, trackSeed);
    }

    for (let i = 0; i < this.wordNodes.length; i++) {
      const node = this.wordNodes[i];
      const wStart = Number(node.wordObj.start_ms) || 0;
      if (positionMs + 45 >= wStart && !node.stamped) {
        node.stamped = true;
        void node.el.offsetWidth;
        node.el.classList.remove("is-pending");
        node.el.classList.add("is-stamped");
      }
    }
  }
}
