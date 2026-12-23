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
    this.stageEl = null;
    this.lastSceneKey = "";
    this.lastWordIdx = -1;
    this.lastFrameMs = 0;
    this.marqueePhase = 0;
    this.heroPunch = 1;
    this.diagBgScale = 1;
  }

  reset() {
    this.stageEl = null;
    this.lastSceneKey = "";
    this.lastWordIdx = -1;
    this.lastFrameMs = 0;
    this.marqueePhase = 0;
    this.heroPunch = 1;
    this.diagBgScale = 1;
  }

  fitDiagBackdrop() {
    if (!this.stageEl) return;
    const bgEl = this.stageEl.querySelector(".le-k2-diag-bg");
    if (!bgEl) return;
    const sw = this.stageEl.clientWidth || window.innerWidth || 1920;
    const bw = bgEl.scrollWidth || bgEl.offsetWidth || 0;
    this.diagBgScale = bw > 0 ? Math.min(1.0, (sw * 0.84) / bw) : 1.0;
    bgEl.style.transform = `translate3d(0, 0, 0) rotateZ(18deg) scale(${this.diagBgScale.toFixed(3)})`;
  }

  render({ activeLines, positionMs, nowMs = performance.now(), config, textColor, albumRgb, bg = "black", isLightBg, hasArtwork, fft }) {
    if (!activeLines || activeLines.length === 0) return;

    const perfMode = config.performance_mode || "best";
    if (perfMode === "light" && this.lastFrameMs && nowMs - this.lastFrameMs < 32) {
      return;
    }
    const dt = this.lastFrameMs ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000)) : 0.016;
    this.lastFrameMs = nowMs;

    const energy = Math.max(0, Math.min(100, Number(config.lyrics_energy ?? 75))) / 100;
    const lightFlashes = config.lyrics_light_flashes !== false;
    const isTranslucentBg = bg === "cover" || bg === "aura" || bg === "live";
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

    const tiltDeg = ((lineIdx % 2 === 0 ? -1 : 1) * (1.8 + energy * 2.4 + bass * 1.5)).toFixed(2);

    // NEVER paint opaque #efefef / #c8c8cc boxes when Cover / Aura / Live background is active
    const flashClass =
      isTranslucentBg
        ? "is-translucent-bg"
        : sceneIdx === 2
        ? "is-flash-light"
        : sceneIdx === 3
        ? "is-flash-silver"
        : sceneIdx === 4 && lightFlashes
        ? "is-flash-light"
        : "";

    const sceneKey = `${lineIdx}|${sceneIdx}|${isTranslucentBg ? 1 : 0}|${lightFlashes ? 1 : 0}|${isLightBg ? 1 : 0}`;
    if (sceneKey !== this.lastSceneKey || !this.stageEl || !this.contentEl.contains(this.stageEl)) {
      this.lastSceneKey = sceneKey;
      this.lastWordIdx = -1;
      this.heroPunch = 1 + energy * 0.18;

      if (sceneIdx === 0) {
        const rowsHtml = words
          .map((wObj, idx) => `<div class="le-k2-outline-row" data-w="${idx}">${escapeHtml(wObj.word)}</div>`)
          .join("");
        this.contentEl.innerHTML = `
          <div class="le-k2-stage ${this.isPreview ? "is-preview" : ""} ${isLightBg ? "is-light" : ""} ${flashClass}">
            <div class="le-k2-outline-stack">${rowsHtml}</div>
          </div>
        `;
      } else if (sceneIdx === 1) {
        const sideWords = words.slice(0, 2);
        const mainWords = words.slice(2);
        const sideHtml = sideWords
          .map((w, i) => `<span class="le-k2-side-word ${i === 1 ? "is-sec" : ""}">${escapeHtml(w.word)}</span>`)
          .join(" ");
        const mainHtml = (mainWords.length ? mainWords : [words[2] || words[0]])
          .map((w, i) => `<div class="le-k2-main-row" data-w="${i + 2}">${escapeHtml(w.word)}</div>`)
          .join("");
        this.contentEl.innerHTML = `
          <div class="le-k2-stage ${this.isPreview ? "is-preview" : ""} ${isLightBg ? "is-light" : ""} ${flashClass}">
            <div class="le-k2-puzzle">
              <div class="le-k2-side-col">${sideHtml}</div>
              <div class="le-k2-main-col">${mainHtml}</div>
            </div>
          </div>
        `;
      } else if (sceneIdx === 2) {
        const bgWord = (words[0]?.word || "FREEZING").toUpperCase();
        const heroWord = (words[words.length - 1]?.word || "DEATH").toUpperCase();
        const rowText = `${bgWord}   ${bgWord}   ${bgWord}`;
        const rows = Array.from({ length: 5 }, (_, i) => `<div class="le-k2-mq-row ${i % 2 === 0 ? "dir-l" : "dir-r"}">${escapeHtml(rowText)}</div>`).join("");
        this.contentEl.innerHTML = `
          <div class="le-k2-stage ${flashClass} ${this.isPreview ? "is-preview" : ""} ${isLightBg ? "is-light" : ""}">
            <div class="le-k2-marquee-wall">${rows}</div>
            <div class="le-k2-marquee-hero">${escapeHtml(heroWord)}</div>
          </div>
        `;
      } else if (sceneIdx === 3) {
        const keyWord = (words[words.length - 1]?.word || "SNOW").toUpperCase();
        const fgWordsHtml = words
          .map((w, wi) => `<span class="le-k2-diag-word" data-w="${wi}">${escapeHtml(w.word)}</span>`)
          .join(" ");
        this.contentEl.innerHTML = `
          <div class="le-k2-stage ${flashClass} ${this.isPreview ? "is-preview" : ""} ${isLightBg ? "is-light" : ""}">
            <div class="le-k2-diag-bg">${escapeHtml(keyWord)}</div>
            <div class="le-k2-diag-fg">${fgWordsHtml}</div>
          </div>
        `;
      } else {
        const topPhrase = words.slice(0, Math.max(1, words.length - 1)).map((w) => w.word).join(" ");
        const hero = words[words.length - 1]?.word || "FOREVER";
        this.contentEl.innerHTML = `
          <div class="le-k2-stage ${flashClass} ${this.isPreview ? "is-preview" : ""} ${isLightBg ? "is-light" : ""}">
            <div class="le-k2-mixed">
              <div class="le-k2-mx-row solid">${escapeHtml(topPhrase)}</div>
              <div class="le-k2-mx-row accent">${escapeHtml(topPhrase)}</div>
              <div class="le-k2-mx-row outline">${escapeHtml(topPhrase)}</div>
              <div class="le-k2-mx-cursive">${escapeHtml(hero)}</div>
            </div>
          </div>
        `;
      }
      this.stageEl = this.contentEl.querySelector(".le-k2-stage");
      if (sceneIdx === 3) this.fitDiagBackdrop();
    }

    if (!this.stageEl) return;

    this.stageEl.style.setProperty("--k2-p", colors.primary);
    this.stageEl.style.setProperty("--k2-b", colors.blush);
    this.stageEl.style.setProperty("--k2-s", colors.secondary);
    this.stageEl.style.setProperty("--k2-tilt", `${tiltDeg}deg`);

    if (wordIdx !== this.lastWordIdx) {
      this.lastWordIdx = wordIdx;
      this.heroPunch = 1 + energy * 0.14;
    }
    this.heroPunch += (1 - this.heroPunch) * (1 - Math.exp(-16 * dt));

    if (sceneIdx === 0) {
      this.stageEl.querySelectorAll(".le-k2-outline-row").forEach((el, idx) => {
        el.classList.toggle("is-solid", idx === wordIdx);
      });
    } else if (sceneIdx === 1) {
      const mainRows = this.stageEl.querySelectorAll(".le-k2-main-row");
      mainRows.forEach((el) => {
        const w = Number(el.dataset.w || 0);
        const shown = w <= wordIdx || (wordIdx < 2 && w === 2);
        const isLastLit = w === Math.max(2, wordIdx);
        el.classList.toggle("is-revealed", shown);
        el.classList.toggle("is-accent", isLastLit);
      });
    } else if (sceneIdx === 2) {
      // Constant-velocity opposing marquee rows via dt (zero hitching)
      this.marqueePhase = (this.marqueePhase + dt * (2.6 + energy * 2.0)) % 14;
      this.stageEl.querySelectorAll(".le-k2-mq-row").forEach((el, idx) => {
        const dir = idx % 2 === 0 ? -this.marqueePhase : -14 + this.marqueePhase;
        el.style.transform = `translate3d(${dir.toFixed(3)}%, 0, 0)`;
      });
      const heroEl = this.stageEl.querySelector(".le-k2-marquee-hero");
      if (heroEl) heroEl.style.transform = `translate3d(0, 0, 0) scale(${this.heroPunch.toFixed(4)})`;
    } else if (sceneIdx === 3) {
      this.stageEl.querySelectorAll(".le-k2-diag-word").forEach((el, idx) => {
        el.classList.toggle("is-revealed", idx <= wordIdx);
      });
    }
  }
}
