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
    this.lastSig = "";
    this.camYaw = 0;
    this.camPitch = 0;
    this.camZ = 0;
    this.camY = 0;
    this.lastFrameMs = 0;
  }

  reset() {
    this.lastSig = "";
    this.camYaw = 0;
    this.camPitch = 0;
    this.camZ = 0;
    this.camY = 0;
  }

  render({ activeLines, positionMs, nowMs, config, textColor, albumRgb, bg, isLightBg, hasArtwork, fft }) {
    if (!activeLines || activeLines.length === 0) return;

    const perfMode = config.performance_mode || "best";
    const orbitPct = Math.max(0, Math.min(100, Number(config.lyrics_orbit ?? 70))) / 100;
    const bass = Number(fft?.bass || 0);

    // Resolve accent color
    let accentColor = "#dc2626";
    if (config.lyrics_color && config.lyrics_color !== "album") {
      accentColor = textColor;
    } else if (hasArtwork && albumRgb) {
      const [r, g, b] = albumRgb;
      accentColor = `rgb(${Math.min(255, r + 40)}, ${Math.min(255, g + 10)}, ${Math.min(255, b + 15)})`;
    }

    const stdColor = isLightBg ? "#111113" : "#f4f4f5";
    const showCornerGlow = bg === "black";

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

    // Check Full-Screen Skewed Drop-Word Slam
    if (isSlamDropLine(currLine, currWords)) {
      const word = (currWords[0]?.word || currLine.text || "").toUpperCase();
      const sig = `slam|${lineIdx}|${word}|${accentColor}|${stdColor}|${showCornerGlow ? 1 : 0}`;
      if (sig === this.lastSig) return;
      this.lastSig = sig;
      this.contentEl.innerHTML = `
        <div class="le-pillar-stage ${this.isPreview ? "is-preview" : ""} ${showCornerGlow ? "has-glow" : ""}" style="--pillar-accent:${accentColor};--pillar-std:${stdColor};">
          <div class="le-pillar-slam">${escapeHtml(word)}</div>
        </div>
      `;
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
    const towerLines = activeLines.slice(Math.max(towerStart, lineIdx - 7), lineIdx + 1);
    const activeInTower = towerLines.length - 1;
    const activeSide = activeInTower % 2 === 0 ? "left" : "right";

    // Smooth camera spring lerp
    const dt = this.lastFrameMs ? Math.min(0.05, (nowMs - this.lastFrameMs) * 0.001) : 0.016;
    this.lastFrameMs = nowMs;
    const lerpRate = perfMode === "light" ? 0.28 : Math.min(1, dt * 8.5);

    const targetYaw = (activeSide === "left" ? 28 : -28) * orbitPct;
    const targetPitch = (activeInTower % 3 === 2 ? -7 : 5) * orbitPct;
    const targetZ = (activeInTower >= 4 ? -95 : 20 + bass * 24) * orbitPct;
    const targetY = -Math.max(0, activeInTower - 2) * (this.isPreview ? 9 : 22);

    this.camYaw += (targetYaw - this.camYaw) * lerpRate;
    this.camPitch += (targetPitch - this.camPitch) * lerpRate;
    this.camZ += (targetZ - this.camZ) * lerpRate;
    this.camY += (targetY - this.camY) * lerpRate;

    const revCounts = towerLines.map((ln, idx) => {
      const ws = buildWordsForLine(ln);
      if (idx < activeInTower) return ws.length;
      return ws.filter((w) => w.start_ms <= positionMs + 40).length;
    });

    const sig = `tower|${towerStart}|${activeInTower}|${revCounts.join(",")}|${accentColor}|${stdColor}|${showCornerGlow ? 1 : 0}`;
    if (sig !== this.lastSig || !this.contentEl.querySelector(".le-pillar-rig")) {
      this.lastSig = sig;
      const leftRows = [];
      const rightRows = [];

      towerLines.forEach((ln, idx) => {
        const ws = buildWordsForLine(ln);
        const rev = revCounts[idx];
        const side = idx % 2 === 0 ? "left" : "right";
        const visible = ws.slice(0, rev);
        const rowHtml = visible.length
          ? `<div class="le-pillar-row">${visible
              .map((wObj, wi) => {
                const role = classifyWordRole(wObj.word, wi, idx);
                return `<span class="le-pillar-word role-${role}">${escapeHtml(wObj.word)}</span>`;
              })
              .join(" ")}</div>`
          : `<div class="le-pillar-row is-empty">&nbsp;</div>`;

        if (side === "left") {
          leftRows.push(rowHtml);
          rightRows.push(`<div class="le-pillar-row is-spacer">&nbsp;</div>`);
        } else {
          rightRows.push(rowHtml);
          leftRows.push(`<div class="le-pillar-row is-spacer">&nbsp;</div>`);
        }
      });

      const leftShade = activeSide === "left" ? 1.0 : 0.76;
      const rightShade = activeSide === "right" ? 1.0 : 0.76;

      this.contentEl.innerHTML = `
        <div class="le-pillar-stage ${this.isPreview ? "is-preview" : ""} ${showCornerGlow ? "has-glow" : ""}" style="--pillar-accent:${accentColor};--pillar-std:${stdColor};">
          <div class="le-pillar-rig" style="transform: translate3d(0, ${this.camY.toFixed(1)}px, ${this.camZ.toFixed(1)}px) rotateX(${this.camPitch.toFixed(2)}deg) rotateY(${this.camYaw.toFixed(2)}deg);">
            <div class="le-pillar-face face-left" style="filter:brightness(${leftShade});">${leftRows.join("")}</div>
            <div class="le-pillar-face face-right" style="filter:brightness(${rightShade});">${rightRows.join("")}</div>
          </div>
        </div>
      `;
    } else {
      const rig = this.contentEl.querySelector(".le-pillar-rig");
      if (rig) {
        rig.style.transform = `translate3d(0, ${this.camY.toFixed(1)}px, ${this.camZ.toFixed(1)}px) rotateX(${this.camPitch.toFixed(2)}deg) rotateY(${this.camYaw.toFixed(2)}deg)`;
      }
    }
  }
}
