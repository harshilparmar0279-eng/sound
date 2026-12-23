// 3D Architectural Corner-Fold Kinetic Typography synced lyrics renderer ("Pillar" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_PILLAR_RAW = [
  { time_ms: 0, end_ms: 1100, text: "DAMN!" },
  { time_ms: 1350, end_ms: 2150, text: "Kaand," },
  { time_ms: 2150, end_ms: 3000, text: "Bomb" },
  { time_ms: 3000, end_ms: 4000, text: "balidaan" },
  { time_ms: 4000, end_ms: 4750, text: "me bhi" },
  { time_ms: 4750, end_ms: 5800, text: "katleaam" },
  { time_ms: 5800, end_ms: 7100, text: "dere wo bhi" },
];

export const SAMPLE_PILLAR_DURATION_MS = 8200;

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
  const end = Math.max(start + 400, Number(line.end_ms) || start + 2200);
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

function isSlamDropLine(line, words) {
  const txt = String(line.text || "").trim();
  const dur = Math.max(100, (Number(line.end_ms) || 0) - (Number(line.time_ms) || 0));
  return words.length === 1 && (txt.endsWith("!") || (txt === txt.toUpperCase() && txt.length >= 3 && dur <= 1400));
}

function classifyWordRole(word, idx, lineIdx) {
  const clean = word.toLowerCase().replace(/[^a-z0-9]/g, "");
  const connectors = new Set(["me", "bhi", "wo", "dere", "the", "a", "an", "in", "on", "of", "to", "and", "or", "is", "ki", "ka", "ke", "se", "par"]);
  if (connectors.has(clean) || clean.length <= 2) return "small";
  if (word.endsWith(",") || word.length >= 7 || (idx === 0 && lineIdx % 2 === 1) || clean === "bomb" || clean === "jaan" || clean === "kaand") {
    return "punch";
  }
  return "normal";
}

export class PillarEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.stageEl = null;
    this.rigEl = null;
    this.leftFaceEl = null;
    this.rightFaceEl = null;
    this.renderedMode = "";
    this.renderedKey = "";
    this.camYaw = 0;
    this.camPitch = 0;
    this.camZ = 0;
    this.camY = 0;
    this.lastFrameMs = 0;
  }

  reset() {
    this.stageEl = null;
    this.rigEl = null;
    this.leftFaceEl = null;
    this.rightFaceEl = null;
    this.renderedMode = "";
    this.renderedKey = "";
    this.camYaw = 0;
    this.camPitch = 0;
    this.camZ = 0;
    this.camY = 0;
    this.lastFrameMs = 0;
  }

  ensureStage() {
    if (!this.stageEl || !this.contentEl.contains(this.stageEl)) {
      this.contentEl.innerHTML = `<div class="le-pillar-stage ${this.isPreview ? "is-preview" : ""}"></div>`;
      this.stageEl = this.contentEl.querySelector(".le-pillar-stage");
      this.renderedMode = "";
      this.renderedKey = "";
    }
    return this.stageEl;
  }

  render({ activeLines, positionMs, nowMs = performance.now(), config, textColor, albumRgb, bg, isLightBg, hasArtwork, fft }) {
    if (!activeLines || activeLines.length === 0) return;
    const stage = this.ensureStage();
    if (!stage) return;

    const perfMode = config.performance_mode || "best";
    if (perfMode === "light" && this.lastFrameMs && nowMs - this.lastFrameMs < 32) {
      return;
    }
    const dt = this.lastFrameMs ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000)) : 0.016;
    this.lastFrameMs = nowMs;

    const orbitPct = Math.max(0, Math.min(100, Number(config.lyrics_orbit ?? 70))) / 100;
    const bass = Number(fft?.bass || 0);
    const isTranslucentBg = bg === "cover" || bg === "aura" || bg === "live";

    let accentColor = "#dc2626";
    if (config.lyrics_color && config.lyrics_color !== "album") {
      accentColor = textColor;
    } else if (hasArtwork && albumRgb) {
      const [r, g, b] = albumRgb;
      accentColor = `rgb(${Math.min(255, r + 40)}, ${Math.min(255, g + 10)}, ${Math.min(255, b + 15)})`;
    }

    const stdColor = isLightBg ? "#111113" : "#f4f4f5";
    const showCornerGlow = bg === "black";

    stage.style.setProperty("--pillar-accent", accentColor);
    stage.style.setProperty("--pillar-std", stdColor);
    stage.classList.toggle("has-glow", showCornerGlow);
    stage.classList.toggle("is-translucent-bg", isTranslucentBg);

    // Locate active line
    let lineIdx = 0;
    for (let i = 0; i < activeLines.length; i++) {
      if ((Number(activeLines[i].time_ms) || 0) <= positionMs + 60) {
        lineIdx = i;
      } else {
        break;
      }
    }

    const currLine = activeLines[lineIdx] || activeLines[0];
    const currWords = buildWordsForLine(currLine);

    // Full-Screen Skewed Drop-Word Slam
    if (isSlamDropLine(currLine, currWords)) {
      const word = (currWords[0]?.word || currLine.text || "").toUpperCase();
      const slamKey = `slam|${lineIdx}|${word}`;
      if (this.renderedMode !== "slam" || this.renderedKey !== slamKey) {
        this.renderedMode = "slam";
        this.renderedKey = slamKey;
        this.rigEl = null;
        this.leftFaceEl = null;
        this.rightFaceEl = null;
        stage.innerHTML = `<div class="le-pillar-slam">${escapeHtml(word)}</div>`;
      }
      return;
    }

    // Build tower lines starting after the most recent slam line
    let towerStart = 0;
    for (let i = lineIdx; i >= 0; i--) {
      const ws = buildWordsForLine(activeLines[i]);
      if (isSlamDropLine(activeLines[i], ws)) {
        towerStart = i + 1;
        break;
      }
    }
    const winStart = Math.max(towerStart, lineIdx - 7);
    const towerLines = activeLines.slice(winStart, lineIdx + 1);
    const activeInTower = towerLines.length - 1;
    const activeSide = activeInTower % 2 === 0 ? "left" : "right";

    // Frame-rate independent exponential spring camera orbit
    const k = 1 - Math.exp(-(perfMode === "light" ? 6.5 : 8.5) * dt);
    const targetYaw = (activeSide === "left" ? 28 : -28) * orbitPct;
    const targetPitch = (activeInTower % 3 === 2 ? -7 : 5) * orbitPct;
    const targetZ = (activeInTower >= 4 ? -95 : 20 + bass * 26) * orbitPct;
    const targetY = -Math.max(0, activeInTower - 2) * (this.isPreview ? 9 : 22);

    this.camYaw += (targetYaw - this.camYaw) * k;
    this.camPitch += (targetPitch - this.camPitch) * k;
    this.camZ += (targetZ - this.camZ) * k;
    this.camY += (targetY - this.camY) * k;

    const towerKey = `tower|${winStart}|${towerLines.length}`;
    if (this.renderedMode !== "tower" || this.renderedKey !== towerKey || !this.rigEl) {
      this.renderedMode = "tower";
      this.renderedKey = towerKey;

      const leftRows = [];
      const rightRows = [];
      towerLines.forEach((ln, idx) => {
        const ws = buildWordsForLine(ln);
        const side = idx % 2 === 0 ? "left" : "right";
        const rowHtml = `<div class="le-pillar-row" data-r="${idx}">${ws
          .map((wObj, wi) => {
            const role = classifyWordRole(wObj.word, wi, idx);
            return `<span class="le-pillar-word role-${role}" data-w="${wi}">${escapeHtml(wObj.word)}</span>`;
          })
          .join(" ")}</div>`;
        if (side === "left") {
          leftRows.push(rowHtml);
          rightRows.push(`<div class="le-pillar-row is-spacer">&nbsp;</div>`);
        } else {
          rightRows.push(rowHtml);
          leftRows.push(`<div class="le-pillar-row is-spacer">&nbsp;</div>`);
        }
      });

      stage.innerHTML = `
        <div class="le-pillar-rig">
          <div class="le-pillar-face face-left">${leftRows.join("")}</div>
          <div class="le-pillar-face face-right">${rightRows.join("")}</div>
        </div>
      `;
      this.rigEl = stage.querySelector(".le-pillar-rig");
      this.leftFaceEl = stage.querySelector(".face-left");
      this.rightFaceEl = stage.querySelector(".face-right");
    }

    // Toggle word visibility cleanly without rebuilding DOM
    towerLines.forEach((ln, idx) => {
      const ws = buildWordsForLine(ln);
      const rev = idx < activeInTower ? ws.length : ws.filter((w) => w.start_ms <= positionMs + 40).length;
      const side = idx % 2 === 0 ? this.leftFaceEl : this.rightFaceEl;
      const rowEl = side?.querySelector(`.le-pillar-row[data-r="${idx}"]`);
      if (!rowEl) return;
      rowEl.querySelectorAll(".le-pillar-word").forEach((wEl, wi) => {
        wEl.classList.toggle("is-revealed", wi < rev);
      });
    });

    if (this.leftFaceEl) this.leftFaceEl.style.filter = `brightness(${activeSide === "left" ? 1 : 0.76})`;
    if (this.rightFaceEl) this.rightFaceEl.style.filter = `brightness(${activeSide === "right" ? 1 : 0.76})`;
    if (this.rigEl) {
      this.rigEl.style.transform = `translate3d(0, ${this.camY.toFixed(2)}px, ${this.camZ.toFixed(2)}px) rotateX(${this.camPitch.toFixed(2)}deg) rotateY(${this.camYaw.toFixed(2)}deg)`;
    }
  }
}
