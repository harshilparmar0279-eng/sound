import { renderLiveSceneFrame } from "./live-scenes.js";
import { getLyricsTextScale, resolveLyricsFontStack } from "./lyrics-font.js";
import { BigWordsEngine } from "./big-words-engine.js";
import { LensEngine } from "./lens-engine.js";
import { CoverLiquidGlass } from "./cover_liquid_glass.js";
import { StarsEngine } from "./stars-engine.js";
import { MessagesEngine } from "./messages_lyrics.js";
import { SpiderEngine } from "./spider_lyrics.js";
import { WallEngine } from "./wall_lyrics.js";
import { ShipEngine } from "./ship_lyrics.js";
import { BranchEngine } from "./branch_lyrics.js";
import { CollageEngine } from "./collage_lyrics.js";
import { GlobeEngine } from "./globe_lyrics.js";
import { FlyThroughEngine } from "./flythrough_lyrics.js";
import { CodeEngine } from "./code_lyrics.js";
import { BloomEngine } from "./bloom_lyrics.js";
import { FlashEngine } from "./flash_lyrics.js";
import { VelvetEngine } from "./velvet_lyrics.js";
import { PillarEngine } from "./pillar_lyrics.js";
import { EmberEngine } from "./ember_lyrics.js";
import { EchoEngine } from "./echo_lyrics.js";
import { KineticEngine } from "./kinetic_lyrics.js";

const SAMPLE_LINES_RAW = [
  { time_ms: 0, end_ms: 3400, text: "Let the needle find the song" },
  { time_ms: 3400, end_ms: 6800, text: "Every word arrives on time" },
  { time_ms: 6800, end_ms: 10200, text: "Stay until the morning light" },
  { time_ms: 10200, end_ms: 13600, text: "Turn the lights down low" },
];

export function buildInterpolatedLine(timeMs, endMs, text) {
  const tokens = text.split(/\s+/).filter(Boolean);
  const totalWeight = tokens.reduce((acc, w) => acc + w.length + 1, 0) || 1;
  const dur = Math.max(400, endMs - timeMs);
  let acc = 0;
  const words = tokens.map((w, idx) => {
    const start_ms = timeMs + Math.round((dur * acc) / totalWeight);
    acc += w.length + 1;
    const w_end =
      idx + 1 === tokens.length
        ? endMs
        : timeMs + Math.round((dur * acc) / totalWeight);
    return { word: w, start_ms, end_ms: Math.max(start_ms + 80, w_end) };
  });
  return { time_ms: timeMs, end_ms: endMs, text, words };
}

export const SAMPLE_SYNCED_LYRICS = SAMPLE_LINES_RAW.map((l) =>
  buildInterpolatedLine(l.time_ms, l.end_ms, l.text)
);

export const SAMPLE_DURATION_MS = 13600;

const WORD_PICTURE_MAP = [
  [/^(down|low|fall|falling|drop|deep|neeche)$/i, "↓"],
  [/^(up|high|sky|rise|fly|heaven|upar|aasman)$/i, "↑"],
  [/^(sun|morning|light|bright|shine|glow|subah|roshni)$/i, "☀"],
  [/^(night|moon|midnight|dark|raat|chaand)$/i, "🌙"],
  [/^(star|stars|taara|taare)$/i, "★"],
  [/^(love|heart|soul|dil|pyaar|ishq)$/i, "♥"],
  [/^(song|music|sing|melody|tune|beat|needle|gaana)$/i, "♪"],
  [/^(rain|tears|drop|baarish)$/i, "💧"],
  [/^(fire|burn|flame|aag)$/i, "🔥"],
  [/^(time|clock|wait|waqt)$/i, "◷"],
];

function getPictureForWord(word) {
  const clean = word.replace(/[.,!?;:'"()[\]]/g, "");
  for (const [re, icon] of WORD_PICTURE_MAP) {
    if (re.test(clean)) return icon;
  }
  return "";
}

function hashFloat(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function sampleDominantRgb(dataUrl, cb) {
  if (!dataUrl) {
    cb([96, 165, 250]);
    return;
  }
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = 16;
      c.height = 16;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let i = 0; i < data.length; i += 4) {
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n += 1;
      }
      cb([Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
    } catch {
      cb([96, 165, 250]);
    }
  };
  img.src = dataUrl;
}

function boostColorForReadability([r, g, b], isLightBg) {
  if (isLightBg) {
    return `rgb(${Math.round(r * 0.55)}, ${Math.round(g * 0.55)}, ${Math.round(b * 0.55)})`;
  }
  const maxC = Math.max(r, g, b, 1);
  const scale = Math.min(2.2, 235 / maxC);
  return `rgb(${Math.min(255, Math.round(r * scale + 35))}, ${Math.min(
    255,
    Math.round(g * scale + 35)
  )}, ${Math.min(255, Math.round(b * scale + 35))})`;
}

const DEFAULT_STAR_PALETTE = ["#f472b6", "#38bdf8", "#fb923c", "#f8fafc"];

function extractAlbumPalette(dataUrl, cb) {
  if (!dataUrl) {
    cb(DEFAULT_STAR_PALETTE);
    return;
  }
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = 16;
      c.height = 16;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      const buckets = new Map();

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max > 0 ? (max - min) / max : 0;
        const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
        if (lum < 0.08) continue;

        // Quantize hue & saturation roughly into vibrant celestial buckets
        const qr = Math.round(r / 48) * 48;
        const qg = Math.round(g / 48) * 48;
        const qb = Math.round(b / 48) * 48;
        const key = `${qr},${qg},${qb}`;
        const cur = buckets.get(key) || { rSum: 0, gSum: 0, bSum: 0, weight: 0 };
        const w = 1 + sat * 4.5 + (lum > 0.28 && lum < 0.88 ? 1.5 : 0);
        cur.rSum += r * w;
        cur.gSum += g * w;
        cur.bSum += b * w;
        cur.weight += w;
        buckets.set(key, cur);
      }

      const sorted = Array.from(buckets.values())
        .sort((a, b) => b.weight - a.weight)
        .map((bk) => [
          Math.round(bk.rSum / bk.weight),
          Math.round(bk.gSum / bk.weight),
          Math.round(bk.bSum / bk.weight),
        ]);

      const picked = [];
      for (const cand of sorted) {
        const distinct = picked.every(
          (p) => Math.hypot(p[0] - cand[0], p[1] - cand[1], p[2] - cand[2]) > 65
        );
        if (distinct) picked.push(cand);
        if (picked.length >= 3) break;
      }

      const palette = picked.map((rgb) => boostColorForReadability(rgb, false));
      while (palette.length < 3) {
        palette.push(DEFAULT_STAR_PALETTE[palette.length]);
      }
      palette.push("#f8fafc"); // Warm celestial white highlight
      cb(palette);
    } catch {
      cb(DEFAULT_STAR_PALETTE);
    }
  };
  img.onerror = () => cb(DEFAULT_STAR_PALETTE);
  img.src = dataUrl;
}

export class LyricsRenderer {
  constructor(container, { isPreview = false } = {}) {
    this.container = container;
    this.isPreview = isPreview;
    this.albumRgb = [96, 165, 250];
    this.albumPalette = DEFAULT_STAR_PALETTE;
    this.lastThumbUrl = null;
    this.reticlePos = { x: 0.5, y: 0.5 };
    this.lastSignature = "";

    this.container.innerHTML = `
      <div class="le-stage ${isPreview ? "is-preview" : ""} bg-black">
        <div class="le-bg-layer">
          <div class="le-bg-solid"></div>
          <canvas class="le-bg-cover"></canvas>
          <div class="le-bg-aura"></div>
          <canvas class="le-bg-live"></canvas>
          <div class="le-bg-vignette"></div>
        </div>
        <div class="le-content"></div>
      </div>
    `;

    this.stageEl = this.container.querySelector(".le-stage");
    this.coverCanvas = this.container.querySelector(".le-bg-cover");
    this.coverLiquid = new CoverLiquidGlass(this.coverCanvas);
    this.auraEl = this.container.querySelector(".le-bg-aura");
    this.liveCanvas = this.container.querySelector(".le-bg-live");
    this.contentEl = this.container.querySelector(".le-content");
    this.bigWordsEngine = new BigWordsEngine(this.contentEl, isPreview);
    this.lensEngine = new LensEngine(this.contentEl, isPreview);
    this.starsEngine = new StarsEngine(this.contentEl, isPreview);
    this.messagesEngine = new MessagesEngine(this.contentEl, isPreview);
    this.spiderEngine = new SpiderEngine(this.contentEl, isPreview);
    this.wallEngine = new WallEngine(this.contentEl, isPreview);
    this.shipEngine = new ShipEngine(this.contentEl, isPreview);
    this.branchEngine = new BranchEngine(this.contentEl, isPreview);
    this.collageEngine = new CollageEngine(this.contentEl, isPreview);
    this.globeEngine = new GlobeEngine(this.contentEl, isPreview);
    this.flyThroughEngine = new FlyThroughEngine(this.contentEl, isPreview);
    this.codeEngine = new CodeEngine(this.contentEl, isPreview);
    this.bloomEngine = new BloomEngine(this.contentEl, isPreview);
    this.flashEngine = new FlashEngine(this.contentEl, isPreview);
    this.velvetEngine = new VelvetEngine(this.contentEl, isPreview);
    this.pillarEngine = new PillarEngine(this.contentEl, isPreview);
    this.emberEngine = new EmberEngine(this.contentEl, isPreview);
    this.echoEngine = new EchoEngine(this.contentEl, isPreview);
    this.kineticEngine = new KineticEngine(this.contentEl, isPreview);
  }

  updateArtwork(thumbnailUrl) {
    if (thumbnailUrl === this.lastThumbUrl) return;
    this.lastThumbUrl = thumbnailUrl || null;

    if (thumbnailUrl) {
      sampleDominantRgb(thumbnailUrl, (rgb) => {
        this.albumRgb = rgb;
        const [r, g, b] = rgb;
        this.auraEl.style.background = `radial-gradient(circle at 46% 42%, rgba(${r}, ${g}, ${b}, 0.85) 0%, rgba(${Math.round(
          r * 0.28
        )}, ${Math.round(g * 0.28)}, ${Math.round(b * 0.28)}, 0.96) 72%, #05060a 100%)`;
      });
      extractAlbumPalette(thumbnailUrl, (pal) => {
        this.albumPalette = pal;
      });
    } else {
      this.auraEl.style.background = `radial-gradient(circle at 48% 45%, rgba(99, 102, 241, 0.72) 0%, rgba(15, 23, 42, 0.96) 72%, #05060b 100%)`;
      this.albumRgb = [139, 92, 246];
      this.albumPalette = DEFAULT_STAR_PALETTE;
    }
  }

  render({
    config,
    lines,
    plain,
    positionMs,
    timeSec,
    fft = { bass: 0.12, mid: 0.12, high: 0.12 },
    thumbnailUrl = null,
    trackTitle = "",
    trackArtist = "",
    liveSceneId = "light-wall",
  }) {
    this.updateArtwork(thumbnailUrl);

    const style = config.lyrics_style || "lines";
    let bg = config.lyrics_bg || "black";
    if (style === "terminal" && bg !== "black" && bg !== "white") {
      bg = "black";
    }

    const isLightBg = bg === "white";
    const isFullbleed =
      style === "bloom" ||
      style === "flash" ||
      style === "velvet" ||
      style === "pillar" ||
      style === "ember" ||
      style === "echo" ||
      style === "kinetic";
    this.stageEl.className = `le-stage ${this.isPreview ? "is-preview" : ""} ${isFullbleed ? "is-fullbleed" : ""} bg-${bg}`;

    // Resolve text color with auto-readability on white background
    let textColor = config.lyrics_color || "#ffffff";
    if (textColor === "album") {
      textColor = boostColorForReadability(this.albumRgb, isLightBg);
    } else if (isLightBg && textColor.toLowerCase() === "#ffffff") {
      textColor = "#111827";
    } else if (!isLightBg && textColor.toLowerCase() === "#000000") {
      textColor = "#f4f4f5";
    }

    const mutedColor = isLightBg
      ? "rgba(17, 24, 39, 0.34)"
      : "rgba(255, 255, 255, 0.36)";
    const lensBg = isLightBg ? "rgba(17, 24, 39, 0.12)" : "rgba(255, 255, 255, 0.15)";
    const lensBorder = isLightBg ? "rgba(17, 24, 39, 0.22)" : "rgba(255, 255, 255, 0.32)";

    const textScale = getLyricsTextScale(config);
    const fontStack = resolveLyricsFontStack(config.lyrics_font);
    this.stageEl.style.setProperty("--le-text", textColor);
    this.stageEl.style.setProperty("--le-muted", mutedColor);
    this.stageEl.style.setProperty("--le-lens-bg", lensBg);
    this.stageEl.style.setProperty("--le-lens-border", lensBorder);
    this.stageEl.style.setProperty("--le-text-scale", textScale.toFixed(3));
    this.stageEl.style.setProperty("--le-font", fontStack);
    this.stageEl.style.fontFamily = fontStack;

    // Cover Liquid Glass WebGL2 shader background
    if (bg === "cover" && this.coverLiquid) {
      this.coverLiquid.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        thumbnailUrl,
        fft,
        performanceMode: config.performance_mode || "best",
        nowMs: performance.now(),
      });
    }

    // Live background canvas if selected
    if (bg === "live" && this.liveCanvas) {
      const rect = this.stageEl.getBoundingClientRect();
      const cw = Math.max(120, Math.round(rect.width));
      const ch = Math.max(80, Math.round(rect.height));
      if (this.liveCanvas.width !== cw || this.liveCanvas.height !== ch) {
        this.liveCanvas.width = cw;
        this.liveCanvas.height = ch;
      }
      const ctx = this.liveCanvas.getContext("2d");
      if (ctx) {
        renderLiveSceneFrame(ctx, cw, ch, liveSceneId, timeSec, fft);
      }
    }

    const activeLines =
      lines && lines.length > 0
        ? lines
        : plain
        ? plain
            .split("\n")
            .filter((t) => t.trim())
            .map((t, i) => buildInterpolatedLine(i * 3500, (i + 1) * 3500, t.trim()))
        : SAMPLE_SYNCED_LYRICS;

    // Locate active line & word
    let lineIdx = 0;
    for (let i = 0; i < activeLines.length; i++) {
      if (activeLines[i].time_ms <= positionMs + 120) {
        lineIdx = i;
      } else {
        break;
      }
    }

    const currLine = activeLines[lineIdx] || activeLines[0];
    const words =
      currLine.words && currLine.words.length > 0
        ? currLine.words
        : buildInterpolatedLine(currLine.time_ms, currLine.end_ms || currLine.time_ms + 3000, currLine.text).words;

    let wordIdx = 0;
    for (let i = 0; i < words.length; i++) {
      if (words[i].start_ms <= positionMs + 60) {
        wordIdx = i;
      } else {
        break;
      }
    }

    if (style === "big-words") {
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.bigWordsEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
        bg,
        thumbnailUrl,
        trackTitle,
        trackArtist,
      });
      return;
    }

    if (style === "lens") {
      this.bigWordsEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.lensEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
        bg,
        thumbnailUrl,
        trackTitle,
        trackArtist,
      });
      return;
    }

    if (style === "stars") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.starsEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
        bg,
        thumbnailUrl,
        trackTitle,
        trackArtist,
        isAlbumColor: (config.lyrics_color || "#ffffff") === "album",
        albumPalette: this.albumPalette,
      });
      return;
    }

    if (style === "messages") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.messagesEngine.render({
        activeLines,
        positionMs,
        config,
        isLightBg,
        albumRgb: this.albumRgb,
        thumbnailUrl,
      });
      return;
    }

    if (style === "spider") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.spiderEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
      });
      return;
    }

    if (style === "wall") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.wallEngine.render({
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
      });
      return;
    }

    if (style === "ship") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.shipEngine.render({
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
        fft,
      });
      return;
    }

    if (style === "branch") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.branchEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
      });
      return;
    }

    if (style === "collage") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.collageEngine.render({
        activeLines,
        positionMs,
        config,
        isLightBg,
        albumRgb: this.albumRgb,
        thumbnailUrl,
        trackTitle,
      });
      return;
    }

    if (style === "globe") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.globeEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
      });
      return;
    }

    if (style === "fly-through") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.codeEngine.reset();
      this.lastSignature = "";
      this.flyThroughEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        isLightBg,
        fft,
      });
      return;
    }

    if (style === "code") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.bloomEngine.reset();
      this.lastSignature = "";
      this.codeEngine.render({
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        isLightBg,
      });
      return;
    }

    if (style === "bloom") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.flashEngine.reset();
      this.lastSignature = "";
      this.bloomEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        albumRgb: { r: this.albumRgb[0], g: this.albumRgb[1], b: this.albumRgb[2] },
        bg,
        isLightBg,
        hasArtwork: Boolean(thumbnailUrl),
      });
      return;
    }

    if (style === "flash") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.bloomEngine.reset();
      this.velvetEngine.reset();
      this.lastSignature = "";
      this.flashEngine.render({
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        albumRgb: this.albumRgb,
        bg,
        isLightBg,
        hasArtwork: Boolean(thumbnailUrl),
        fft,
      });
      return;
    }

    if (style === "velvet") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.bloomEngine.reset();
      this.flashEngine.reset();
      this.pillarEngine.reset();
      this.lastSignature = "";
      this.velvetEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        albumRgb: this.albumRgb,
        bg,
        hasArtwork: Boolean(thumbnailUrl),
        fft,
      });
      return;
    }

    if (style === "pillar") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.bloomEngine.reset();
      this.flashEngine.reset();
      this.velvetEngine.reset();
      this.emberEngine.reset();
      this.lastSignature = "";
      this.pillarEngine.render({
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        albumRgb: this.albumRgb,
        bg,
        isLightBg,
        hasArtwork: Boolean(thumbnailUrl),
        fft,
      });
      return;
    }

    if (style === "ember") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.bloomEngine.reset();
      this.flashEngine.reset();
      this.velvetEngine.reset();
      this.pillarEngine.reset();
      this.echoEngine.reset();
      this.lastSignature = "";
      this.emberEngine.render({
        stageRect: this.stageEl.getBoundingClientRect(),
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        albumRgb: this.albumRgb,
        bg,
        isLightBg,
        hasArtwork: Boolean(thumbnailUrl),
        fft,
      });
      return;
    }

    if (style === "echo") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.bloomEngine.reset();
      this.flashEngine.reset();
      this.velvetEngine.reset();
      this.pillarEngine.reset();
      this.emberEngine.reset();
      this.kineticEngine.reset();
      this.lastSignature = "";
      this.echoEngine.render({
        activeLines,
        positionMs,
        nowMs: performance.now(),
        timeSec,
        config,
        textColor,
        albumRgb: this.albumRgb,
        bg,
        isLightBg,
        hasArtwork: Boolean(thumbnailUrl),
        fft,
      });
      return;
    }

    if (style === "kinetic") {
      this.bigWordsEngine.reset();
      this.lensEngine.reset();
      this.starsEngine.reset();
      this.messagesEngine.reset();
      this.spiderEngine.reset();
      this.wallEngine.reset();
      this.shipEngine.reset();
      this.branchEngine.reset();
      this.collageEngine.reset();
      this.globeEngine.reset();
      this.flyThroughEngine.reset();
      this.codeEngine.reset();
      this.bloomEngine.reset();
      this.flashEngine.reset();
      this.velvetEngine.reset();
      this.pillarEngine.reset();
      this.emberEngine.reset();
      this.echoEngine.reset();
      this.lastSignature = "";
      this.kineticEngine.render({
        activeLines,
        positionMs,
        nowMs: performance.now(),
        config,
        textColor,
        albumRgb: this.albumRgb,
        bg,
        isLightBg,
        hasArtwork: Boolean(thumbnailUrl),
        fft,
      });
      return;
    }

    this.bigWordsEngine.reset();
    this.lensEngine.reset();
    this.starsEngine.reset();
    this.messagesEngine.reset();
    this.spiderEngine.reset();
    this.wallEngine.reset();
    this.shipEngine.reset();
    this.branchEngine.reset();
    this.collageEngine.reset();
    this.globeEngine.reset();
    this.flyThroughEngine.reset();
    this.codeEngine.reset();
    this.bloomEngine.reset();
    this.flashEngine.reset();
    this.velvetEngine.reset();
    this.pillarEngine.reset();
    this.emberEngine.reset();
    this.echoEngine.reset();
    this.kineticEngine.reset();

    const sig = `${style}|${bg}|${textColor}|${lineIdx}|${wordIdx}|${config.lyrics_scatter}|${config.lyrics_tilt}|${config.lyrics_glass}|${config.lyrics_pictures}|${config.lyrics_text_size}|${config.lyrics_font}`;
    if (sig === this.lastSignature && style !== "terminal") {
      return;
    }
    this.lastSignature = sig;

    if (style === "lines") {
      this.renderLines(activeLines, lineIdx, words, wordIdx);
    } else if (style === "terminal") {
      this.renderTerminal(activeLines, lineIdx, currLine, words, positionMs);
    }
  }

  renderLines(lines, lineIdx, words, wordIdx) {
    const prev = lineIdx > 0 ? lines[lineIdx - 1].text : "";
    const next = lineIdx + 1 < lines.length ? lines[lineIdx + 1].text : "";

    const wordsHtml = words
      .map((w, i) => `<span class="le-word-span ${i <= wordIdx ? "sung" : ""}">${escapeHtml(w.word)}</span>`)
      .join(" ");

    this.contentEl.innerHTML = `
      <div class="le-lines-wrap">
        <div class="le-line-item dim">${escapeHtml(prev)}</div>
        <div class="le-line-item active">${wordsHtml}</div>
        <div class="le-line-item dim">${escapeHtml(next)}</div>
      </div>
    `;
  }

  renderKinetic(lines, lineIdx, words, wordIdx, config, isLens) {
    const prevWord =
      wordIdx > 0
        ? words[wordIdx - 1].word
        : lineIdx > 0
        ? (lines[lineIdx - 1].words?.slice(-1)[0]?.word || "")
        : "";
    const currWordObj = words[wordIdx] || { word: "" };
    const nextWord =
      wordIdx + 1 < words.length
        ? words[wordIdx + 1].word
        : lineIdx + 1 < lines.length
        ? (lines[lineIdx + 1].words?.[0]?.word || "")
        : "";

    const scatterPct = Number(config.lyrics_scatter ?? 40) / 100;
    const tiltPct = Number(config.lyrics_tilt ?? 35) / 100;
    const glassPct = Number(config.lyrics_glass ?? 50) / 100;
    const showPics = Boolean(config.lyrics_pictures);

    const seed = lineIdx * 31 + wordIdx;
    const maxDx = (this.isPreview ? 26 : 90) * scatterPct;
    const maxDy = (this.isPreview ? 8 : 24) * scatterPct;
    const dx = (hashFloat(seed + 1) * 2 - 1) * maxDx;
    const dy = (hashFloat(seed + 2) * 2 - 1) * maxDy;
    const tilt = (hashFloat(seed + 3) * 2 - 1) * 14 * tiltPct;

    const pic = showPics ? getPictureForWord(currWordObj.word) : "";
    const lensBlur = (1 + glassPct * 3.5).toFixed(1);
    const lensRefract = (6 + glassPct * 18).toFixed(1);
    const lensScale = isLens ? (1 + glassPct * 0.1).toFixed(3) : "1";

    this.contentEl.innerHTML = `
      <div class="le-kinetic-wrap ${isLens ? "is-lens" : ""}" style="--le-lens-blur:${lensBlur}px;--le-lens-refract:${lensRefract}px;">
        <div class="le-k-word prev">${escapeHtml(prevWord)}</div>
        <div class="le-k-word curr" style="transform: translate(${dx.toFixed(1)}px, ${dy.toFixed(
      1
    )}px) rotate(${tilt.toFixed(1)}deg) scale(${lensScale});">
          <span>${escapeHtml(currWordObj.word)}</span>
          ${pic ? `<span class="le-word-pic">${pic}</span>` : ""}
        </div>
        <div class="le-k-word next">${escapeHtml(nextWord)}</div>
      </div>
    `;
  }

  renderStars(currLine, words, lineIdx, wordIdx, config, textColor, mutedColor) {
    let canvas = this.contentEl.querySelector(".le-stars-canvas");
    if (!canvas) {
      this.contentEl.innerHTML = `<canvas class="le-stars-canvas"></canvas>`;
      canvas = this.contentEl.querySelector(".le-stars-canvas");
    }

    const rect = this.stageEl.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width));
    const h = Math.max(100, Math.round(rect.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    const scatter = 0.25 + (Number(config.lyrics_scatter ?? 40) / 100) * 0.65;
    const pts = words.map((item, idx) => {
      const baseT = words.length > 1 ? idx / (words.length - 1) : 0.5;
      const x = w * (0.5 + (baseT - 0.5) * scatter + (hashFloat(lineIdx * 17 + idx) - 0.5) * 0.14 * scatter);
      const y = h * (0.5 + (hashFloat(lineIdx * 29 + idx + 7) - 0.5) * 0.52 * scatter);
      return { x, y, word: item.word };
    });

    if (pts.length === 0) return;

    // Smooth reticle glide toward active word
    const target = pts[Math.min(wordIdx, pts.length - 1)];
    this.reticlePos.x += (target.x - this.reticlePos.x) * 0.22;
    this.reticlePos.y += (target.y - this.reticlePos.y) * 0.22;

    // Constellation lines
    ctx.strokeStyle = mutedColor;
    ctx.lineWidth = this.isPreview ? 0.8 : 1.2;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Star nodes + words
    const fontSize = this.isPreview ? 11 : 22;
    ctx.font = `600 ${fontSize}px "Segoe UI Variable", "Segoe UI", "Nirmala UI", sans-serif`;
    ctx.textAlign = "center";

    pts.forEach((p, idx) => {
      const isActive = idx === wordIdx;
      const isPast = idx < wordIdx;
      ctx.fillStyle = isActive ? textColor : isPast ? textColor : mutedColor;
      ctx.globalAlpha = isActive ? 1 : isPast ? 0.72 : 0.45;

      ctx.beginPath();
      ctx.arc(p.x, p.y, isActive ? (this.isPreview ? 3.5 : 5.5) : 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillText(p.word, p.x, p.y - (this.isPreview ? 8 : 14));
    });
    ctx.globalAlpha = 1;

    // Glowing crosshair reticle on active star
    const rx = this.reticlePos.x;
    const ry = this.reticlePos.y;
    const rRad = this.isPreview ? 10 : 18;
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(rx, ry, rRad, 0, Math.PI * 2);
    ctx.moveTo(rx - rRad - 5, ry);
    ctx.lineTo(rx - rRad + 3, ry);
    ctx.moveTo(rx + rRad - 3, ry);
    ctx.lineTo(rx + rRad + 5, ry);
    ctx.moveTo(rx, ry - rRad - 5);
    ctx.lineTo(rx, ry - rRad + 3);
    ctx.moveTo(rx, ry + rRad - 3);
    ctx.lineTo(rx, ry + rRad + 5);
    ctx.stroke();
  }

  renderTerminal(lines, lineIdx, currLine, words, positionMs) {
    const prevText = lineIdx > 0 ? lines[lineIdx - 1].text.toLowerCase().replace(/\s+/g, ".") : "";
    const fullLine = words.map((w) => w.word).join(".").toLowerCase();

    const start = currLine.time_ms;
    const end = Math.max(start + 400, currLine.end_ms || start + 3000);
    const progress = Math.min(1, Math.max(0, (positionMs - start) / ((end - start) * 0.85)));
    const charCount = Math.max(1, Math.round(fullLine.length * progress));
    const typed = fullLine.slice(0, charCount);

    this.contentEl.innerHTML = `
      <div class="le-terminal-wrap">
        ${prevText ? `<div class="le-term-line">&gt; ${escapeHtml(prevText)}</div>` : ""}
        <div class="le-term-line active">&gt; ${escapeHtml(typed)}<span class="le-term-cursor"></span></div>
      </div>
    `;
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
