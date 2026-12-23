// High-Energy Kinetic Typography synced lyrics renderer ("Kinetic" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_KINETIC_RAW = [
  { time_ms: 0, end_ms: 2100, text: "YOU ARE MY HOME" },
  { time_ms: 2200, end_ms: 4800, text: "SO COME ON LET'S GO" },
  { time_ms: 4950, end_ms: 7000, text: "FREEZING DEATH" },
  { time_ms: 7150, end_ms: 9800, text: "FROM HIDE AND LET'S GO BELOW ZERO" },
];

export const SAMPLE_KINETIC_DURATION_MS = 10400;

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

function deriveKineticColors(config, textColor, albumRgb, hasArtwork) {
  if (config.lyrics_color && config.lyrics_color !== "album") {
    return { primary: textColor, blush: textColor, secondary: "#3b82f6" };
  }
  if (hasArtwork && albumRgb) {
    const [r, g, b] = albumRgb;
    return {
      primary: `rgb(${Math.min(255, r + 45)}, ${Math.min(255, g + 15)}, ${Math.min(255, b + 35)})`,
      blush: `rgb(${Math.min(255, r + 85)}, ${Math.min(255, g + 55)}, ${Math.min(255, b + 75)})`,
      secondary: `rgb(${Math.max(40, 255 - r)}, ${Math.min(255, g + 40)}, 246)`,
    };
  }
  return { primary: "#f43f5e", blush: "#fb7185", secondary: "#3b82f6" };
}

export class KineticEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.lastSig = "";
  }

  reset() {
    this.lastSig = "";
  }

  render({ activeLines, positionMs, config, textColor, albumRgb, isLightBg, hasArtwork, fft }) {
    if (!activeLines || activeLines.length === 0) return;

    const perfMode = config.performance_mode || "best";
    const energy = Math.max(0, Math.min(100, Number(config.lyrics_energy ?? 75))) / 100;
    const lightFlashes = config.lyrics_light_flashes !== false;
    const bass = Number(fft?.bass || 0);
    const colors = deriveKineticColors(config, textColor, albumRgb, hasArtwork);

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

    // Deterministic 5-scene cycle
    const sceneIdx =
      words.length >= 6
        ? 1 // 90° Interlocking Puzzle Block
        : words.length === 2 && lightFlashes
        ? 2 // Repeating Brick-Marquee Wall
        : lineIdx % 5 === 3 && lightFlashes
        ? 3 // Diagonal Giant Backdrop Cut
        : lineIdx === 0 || lineIdx % 5 === 4
        ? 4 // Stacked Mixed-Layer Hero Title
        : 0; // Hollow-Outline Stack with Solid Accent Fill-In

    const sig = `${lineIdx}|${wordIdx}|${sceneIdx}|${lightFlashes ? 1 : 0}|${isLightBg ? 1 : 0}|${colors.primary}|${energy.toFixed(2)}`;
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    const tiltDeg = ((lineIdx % 2 === 0 ? -1 : 1) * (1.8 + energy * 2.4 + bass * 1.5)).toFixed(2);
    const whipBlur = perfMode === "light" ? "0px" : `${(energy * 6).toFixed(1)}px`;

    if (sceneIdx === 0) {
      // 1. Hollow-Outline Stack with Solid Accent Fill-In
      const rowsHtml = words
        .map((wObj, idx) => {
          const isLit = idx === wordIdx;
          return `<div class="le-k2-outline-row ${isLit ? "is-solid" : ""}">${escapeHtml(wObj.word)}</div>`;
        })
        .join("");
      this.contentEl.innerHTML = `
        <div class="le-k2-stage ${this.isPreview ? "is-preview" : ""} ${isLightBg ? "is-light" : ""}" style="--k2-p:${colors.primary};--k2-s:${colors.secondary};--k2-tilt:${tiltDeg}deg;--k2-blur:${whipBlur};">
          <div class="le-k2-outline-stack">${rowsHtml}</div>
        </div>
      `;
    } else if (sceneIdx === 1) {
      // 2. 90° Interlocking Puzzle Block
      const sideWords = words.slice(0, 2);
      const mainWords = words.slice(2, wordIdx + 1);
      const sideHtml = sideWords
        .map((w, i) => `<span class="le-k2-side-word ${i === 1 ? "is-sec" : ""}">${escapeHtml(w.word)}</span>`)
        .join(" ");
      const mainHtml = (mainWords.length ? mainWords : [words[2] || words[0]])
        .map((w, i, arr) => `<div class="le-k2-main-row ${i === arr.length - 1 ? "is-accent" : ""}">${escapeHtml(w.word)}</div>`)
        .join("");
      this.contentEl.innerHTML = `
        <div class="le-k2-stage ${this.isPreview ? "is-preview" : ""} ${isLightBg ? "is-light" : ""}" style="--k2-p:${colors.primary};--k2-s:${colors.secondary};--k2-tilt:${tiltDeg}deg;--k2-blur:${whipBlur};">
          <div class="le-k2-puzzle">
            <div class="le-k2-side-col">${sideHtml}</div>
            <div class="le-k2-main-col">${mainHtml}</div>
          </div>
        </div>
      `;
    } else if (sceneIdx === 2) {
      // 3. Repeating Brick-Marquee Wall
      const bgWord = (words[0]?.word || "FREEZING").toUpperCase();
      const heroWord = (words[words.length - 1]?.word || "DEATH").toUpperCase();
      const rowText = `${bgWord}   ${bgWord}   ${bgWord}   ${bgWord}`;
      const rows = Array.from({ length: 6 }, (_, i) => `<div class="le-k2-mq-row ${i % 2 === 0 ? "dir-l" : "dir-r"}">${escapeHtml(rowText)}</div>`).join("");
      this.contentEl.innerHTML = `
        <div class="le-k2-stage is-flash-light ${this.isPreview ? "is-preview" : ""}" style="--k2-p:${colors.primary};--k2-s:${colors.secondary};">
          <div class="le-k2-marquee-wall">${rows}</div>
          <div class="le-k2-marquee-hero">${escapeHtml(heroWord)}</div>
        </div>
      `;
    } else if (sceneIdx === 3) {
      // 4. Diagonal Giant Backdrop Cut
      const keyWord = (words[words.length - 1]?.word || "SNOW").toUpperCase();
      const fgPhrase = words.slice(0, wordIdx + 1).map((w) => w.word).join(" ");
      this.contentEl.innerHTML = `
        <div class="le-k2-stage is-flash-silver ${this.isPreview ? "is-preview" : ""}" style="--k2-p:${colors.primary};--k2-b:${colors.blush};">
          <div class="le-k2-diag-bg">${escapeHtml(keyWord)}</div>
          <div class="le-k2-diag-fg">${escapeHtml(fgPhrase)}</div>
        </div>
      `;
    } else {
      // 5. Stacked Mixed-Layer Hero Title
      const topPhrase = words.slice(0, Math.max(1, words.length - 1)).map((w) => w.word).join(" ");
      const hero = words[words.length - 1]?.word || "FOREVER";
      this.contentEl.innerHTML = `
        <div class="le-k2-stage ${lightFlashes ? "is-flash-light" : ""} ${this.isPreview ? "is-preview" : ""}" style="--k2-p:${colors.primary};--k2-s:${colors.secondary};--k2-blur:${whipBlur};">
          <div class="le-k2-mixed">
            <div class="le-k2-mx-row solid">${escapeHtml(topPhrase)}</div>
            <div class="le-k2-mx-row accent">${escapeHtml(topPhrase)}</div>
            <div class="le-k2-mx-row outline">${escapeHtml(topPhrase)}</div>
            <div class="le-k2-mx-cursive">${escapeHtml(hero)}</div>
          </div>
        </div>
      `;
    }
  }
}
