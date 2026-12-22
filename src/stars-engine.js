import { pickSectionTemplate } from "./constellations.js";
import { CoverMaskCache } from "./cover-mask-helper.js";
import { getLyricsTextScale, resolveLyricsFontStack } from "./lyrics-font.js";

const EDGE_DRAW_MS = 240;
const STAR_FLARE_MS = 240;
const MORPH_MS = 220;
const HOLD_MS = 350;
const DISSOLVE_MS = 350;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function easeOutBack(t) {
  const x = clamp(t, 0, 1);
  const c1 = 1.15;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function hashSigned(seed) {
  const x = Math.sin(seed * 78.233 + 19.17) * 43758.5453;
  const f = x - Math.floor(x);
  return f * 2 - 1;
}

function endsWithSentenceStop(text) {
  return /[.!?…]["')\]\s]*$/.test(String(text || "").trim());
}

function toTransparentColor(color) {
  const c = String(color || "").trim();
  if (c.startsWith("#")) {
    const hex = c.slice(1);
    const full =
      hex.length === 3
        ? hex.split("").map((ch) => ch + ch).join("")
        : hex.slice(0, 6);
    if (full.length === 6) {
      const r = parseInt(full.slice(0, 2), 16) || 255;
      const g = parseInt(full.slice(2, 4), 16) || 255;
      const b = parseInt(full.slice(4, 6), 16) || 255;
      return `rgba(${r}, ${g}, ${b}, 0)`;
    }
  }
  const m = c.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) return `rgba(${m[1]}, ${m[2]}, ${m[3]}, 0)`;
  return "rgba(255, 255, 255, 0)";
}

/**
 * Groups lyric lines into balanced 12–18 word sections (6–11 in preview),
 * splitting naturally on instrumental pauses > 2.2s or sentence endings.
 */
function clubLyricSections(activeLines, isPreview) {
  const minClubWords = isPreview ? 6 : 10;
  const idealClubWords = isPreview ? 9 : 14;
  const maxClubWords = isPreview ? 12 : 18;
  const sections = [];

  let curWords = [];
  let secStartMs = 0;

  const flushSection = (endMs) => {
    if (!curWords.length) return;
    sections.push({
      index: sections.length,
      startMs: secStartMs,
      endMs: Math.max(secStartMs + 500, endMs),
      words: curWords,
    });
    curWords = [];
  };

  for (let i = 0; i < activeLines.length; i++) {
    const line = activeLines[i];
    const lineWords =
      line.words && line.words.length > 0
        ? line.words
        : String(line.text || "")
            .split(/\s+/)
            .filter(Boolean)
            .map((w, wi, arr) => {
              const ls = line.time_ms || i * 3200;
              const le = line.end_ms || ls + 3000;
              return {
                word: w,
                start_ms: ls + Math.round(((le - ls) * wi) / Math.max(1, arr.length)),
                end_ms: ls + Math.round(((le - ls) * (wi + 1)) / Math.max(1, arr.length)),
              };
            });

    if (!lineWords.length) continue;

    if (lineWords.length > maxClubWords) {
      if (curWords.length) {
        const prevEnd = curWords[curWords.length - 1].end_ms || secStartMs;
        flushSection(prevEnd);
      }
      const chunkCount = Math.ceil(lineWords.length / idealClubWords);
      const chunkSize = Math.ceil(lineWords.length / chunkCount);
      for (let c = 0; c < lineWords.length; c += chunkSize) {
        const slice = lineWords.slice(c, c + chunkSize);
        if (!slice.length) continue;
        sections.push({
          index: sections.length,
          startMs: slice[0].start_ms ?? line.time_ms ?? 0,
          endMs: slice[slice.length - 1].end_ms ?? line.end_ms ?? 3000,
          words: slice,
        });
      }
      continue;
    }

    if (!curWords.length) {
      secStartMs = line.time_ms ?? lineWords[0].start_ms ?? 0;
    } else {
      const prevEnd = curWords[curWords.length - 1].end_ms || secStartMs;
      const gap = (line.time_ms ?? lineWords[0].start_ms) - prevEnd;
      if (gap > 2200 || curWords.length + lineWords.length > maxClubWords) {
        flushSection(prevEnd);
        secStartMs = line.time_ms ?? lineWords[0].start_ms ?? 0;
      }
    }

    for (const w of lineWords) {
      curWords.push(w);
    }

    const lineEnd = line.end_ms || curWords[curWords.length - 1].end_ms || secStartMs + 2800;
    const nextLine = i + 1 < activeLines.length ? activeLines[i + 1] : null;
    if (nextLine) {
      const nextGap = (nextLine.time_ms ?? lineEnd) - lineEnd;
      const nextWordsLen =
        nextLine.words?.length ||
        String(nextLine.text || "").split(/\s+/).filter(Boolean).length;
      const strongStop = endsWithSentenceStop(line.text);

      if (
        (curWords.length >= minClubWords && (strongStop || nextGap > 1500)) ||
        curWords.length >= idealClubWords ||
        curWords.length + nextWordsLen > maxClubWords
      ) {
        flushSection(lineEnd);
      }
    }
  }

  if (curWords.length) {
    const lastEnd = curWords[curWords.length - 1].end_ms || secStartMs + 3200;
    flushSection(lastEnd);
  }

  return sections;
}

/**
 * Traverses vertices in a smooth spatial contour walk (outer silhouette first, nearest neighbor)
 * so stars and edges reveal sequentially around the origami figure without wild jumps.
 */
function orderVerticesContinuous(template) {
  const n = template.vertices.length;
  const adj = Array.from({ length: n }, () => []);
  const normEdges = template.edges.map((e) => [e[0], e[1], Boolean(e[2])]);

  for (const [u, v, isCrease] of normEdges) {
    if (u < 0 || v < 0 || u >= n || v >= n) continue;
    const dx = template.vertices[u][0] - template.vertices[v][0];
    const dy = template.vertices[u][1] - template.vertices[v][1];
    adj[u].push({ to: v, isCrease, dist: Math.hypot(dx, dy) });
    adj[v].push({ to: u, isCrease, dist: Math.hypot(dx, dy) });
  }

  const visited = new Array(n).fill(false);
  const order = [];

  const dfs = (cur) => {
    visited[cur] = true;
    order.push(cur);
    const neighbors = adj[cur].slice().sort((a, b) => {
      if (a.isCrease !== b.isCrease) return a.isCrease ? 1 : -1;
      return a.dist - b.dist;
    });
    for (const nb of neighbors) {
      if (!visited[nb.to]) dfs(nb.to);
    }
  };

  dfs(0);
  for (let i = 0; i < n; i++) {
    if (!visited[i]) dfs(i);
  }

  const oldToNew = new Array(n);
  order.forEach((oldIdx, newIdx) => {
    oldToNew[oldIdx] = newIdx;
  });

  return {
    vertices: order.map((oldIdx) => template.vertices[oldIdx]),
    edges: normEdges
      .filter(([u, v]) => u >= 0 && v >= 0 && u < n && v < n)
      .map(([u, v, isCrease]) => [oldToNew[u], oldToNew[v], isCrease]),
  };
}

/**
 * Builds a strict 1-to-1 progressive web of W vertices (0 .. W-1):
 * - Zero unlabelled future nodes exist before their word timestamp.
 * - Every node k connects to predecessor k-1 PLUS 1–2 already-revealed structural facet neighbors.
 */
function mapSectionWordsToGeometry(sectionWords, template) {
  const ordered = orderVerticesContinuous(template);
  const W = Math.max(1, sectionWords.length);
  const V = ordered.vertices.length;

  let nodes = ordered.vertices.map(([x, y], idx) => ({
    x,
    y,
    seed: idx + 1,
    wordIdx: idx,
    word: "",
  }));
  let rawEdges = ordered.edges.map(([u, v, isCrease]) => [u, v, isCrease]);

  if (W < V) {
    // Keep strictly W core vertices so every vertex maps to one sung word (no future nodes ahead of k)
    nodes = nodes.slice(0, W);
    rawEdges = rawEdges.filter(([u, v]) => u < W && v < W);
  } else if (W > V) {
    // Subdivide longest silhouette edges sequentially along continuous contour order
    const extraCount = W - V;
    const extraNodes = [];
    const nextEdges = [];

    const ranked = rawEdges
      .map(([u, v, isCrease], idx) => {
        const dx = nodes[u].x - nodes[v].x;
        const dy = nodes[u].y - nodes[v].y;
        return { idx, score: (dx * dx + dy * dy) * (isCrease ? 0.35 : 1.0) };
      })
      .sort((a, b) => b.score - a.score);

    const edgeSplits = new Map();
    for (let i = 0; i < extraCount; i++) {
      const pick = ranked[i % Math.max(1, ranked.length)];
      edgeSplits.set(pick.idx, (edgeSplits.get(pick.idx) || 0) + 1);
    }

    rawEdges.forEach(([u, v, isCrease], eIdx) => {
      const splits = edgeSplits.get(eIdx) || 0;
      if (!splits) {
        nextEdges.push([u, v, isCrease]);
        return;
      }
      let prev = u;
      for (let s = 1; s <= splits; s++) {
        const frac = s / (splits + 1);
        const newIdx = nodes.length + extraNodes.length;
        extraNodes.push({
          x: lerp(nodes[u].x, nodes[v].x, frac),
          y: lerp(nodes[u].y, nodes[v].y, frac),
          seed: newIdx + 17,
          wordIdx: newIdx,
          word: "",
        });
        nextEdges.push([prev, newIdx, isCrease]);
        prev = newIdx;
      }
      nextEdges.push([prev, v, isCrease]);
    });

    const combined = [...nodes, ...extraNodes];
    const adj = Array.from({ length: combined.length }, () => []);
    for (const [u, v] of nextEdges) {
      adj[u].push(v);
      adj[v].push(u);
    }
    const visitedOrder = [];
    const seen = new Array(combined.length).fill(false);
    const dfsAll = (cur) => {
      seen[cur] = true;
      visitedOrder.push(cur);
      for (const nb of adj[cur]) {
        if (!seen[nb]) dfsAll(nb);
      }
    };
    dfsAll(0);
    for (let i = 0; i < combined.length; i++) {
      if (!seen[i]) dfsAll(i);
    }
    const remap = new Array(combined.length);
    visitedOrder.forEach((oldIdx, newIdx) => {
      remap[oldIdx] = newIdx;
    });
    nodes = visitedOrder.slice(0, W).map((oldIdx, newIdx) => ({
      ...combined[oldIdx],
      wordIdx: newIdx,
    }));
    rawEdges = nextEdges
      .map(([u, v, isCrease]) => [remap[u], remap[v], isCrease])
      .filter(([u, v]) => u < W && v < W);
  }

  for (let k = 0; k < W; k++) {
    nodes[k].wordIdx = k;
    nodes[k].word = sectionWords[k]?.word || "";
  }

  // Build deduplicated faceted web: template edges + sequential spine + up to 1–2 structural chords
  const edgeMap = new Map();
  const addEdge = (u, v, isCrease) => {
    if (u === v || u < 0 || v < 0 || u >= W || v >= W) return;
    const a = Math.min(u, v);
    const b = Math.max(u, v);
    const key = `${a}:${b}`;
    const existing = edgeMap.get(key);
    if (!existing) {
      edgeMap.set(key, { u: a, v: b, isCrease: Boolean(isCrease) });
    } else if (!isCrease) {
      existing.isCrease = false;
    }
  };

  for (const [u, v, isCrease] of rawEdges) {
    addEdge(u, v, isCrease);
  }

  // Ensure continuous predecessor connection (k-1 -> k) + up to 1–2 triangulated facet chords
  for (let k = 1; k < W; k++) {
    addEdge(k - 1, k, false);

    let backCount = 0;
    for (let u = 0; u < k; u++) {
      if (edgeMap.has(`${u}:${k}`)) backCount++;
    }

    if (backCount < 2 && k >= 2) {
      const cands = [];
      for (let u = 0; u < k - 1; u++) {
        if (edgeMap.has(`${u}:${k}`)) continue;
        const d = Math.hypot(nodes[k].x - nodes[u].x, nodes[k].y - nodes[u].y);
        if (d < 1.05) cands.push({ u, d });
      }
      cands.sort((a, b) => a.d - b.d);
      const need = Math.min(2 - backCount, cands.length);
      for (let i = 0; i < need; i++) {
        addEdge(cands[i].u, k, true);
      }
    }
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const v of nodes) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
  }

  return {
    template,
    bounds: {
      cx: (minX + maxX) * 0.5,
      cy: (minY + maxY) * 0.5,
      spanX: Math.max(0.28, maxX - minX),
      spanY: Math.max(0.28, maxY - minY),
    },
    nodes,
    edges: Array.from(edgeMap.values()),
    finalWordStep: Math.max(0, W - 1),
  };
}

function generateStardust(count) {
  const dust = [];
  for (let i = 0; i < count; i++) {
    dust.push({
      nx: (hashSigned(i * 19.3) + 1) * 0.5,
      ny: (hashSigned(i * 37.7 + 5) + 1) * 0.5,
      phase: (hashSigned(i * 11.1) + 1) * Math.PI,
      size: 0.65 + (i % 3) * 0.42,
    });
  }
  return dust;
}

function drawFourPointSparkle(ctx, x, y, radius, alpha) {
  const inner = radius * 0.24;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + inner, y - inner);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x + inner, y + inner);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - inner, y + inner);
  ctx.lineTo(x - radius, y);
  ctx.lineTo(x - inner, y - inner);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class StarsEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.canvas = null;

    this.lastTrackSig = "";
    this.sections = [];
    this.recentPatternIds = [];
    this.lastAspectBucket = 0;
    this.activeSecIdx = -1;
    this.secGeom = null;
    this.activeWordStep = -1;
    this.prevWordStep = -1;

    this.nodeIgniteMs = new Map();
    this.wordDemoteMs = new Map();
    this.completedAtMs = 0;
    this.reticlePos = null;
    this.reticleFromPos = null;
    this.reticleGlideStartMs = 0;
    this.lastRenderAt = 0;

    this.stardust = generateStardust(isPreview ? 14 : 34);
    this.coverMask = new CoverMaskCache(isPreview);
  }

  ensureCanvas() {
    if (!this.canvas || !this.contentEl.contains(this.canvas)) {
      this.contentEl.innerHTML = `<canvas class="le-stars-canvas"></canvas>`;
      this.canvas = this.contentEl.querySelector(".le-stars-canvas");
    }
    return this.canvas;
  }

  reset() {
    this.canvas = null;
    this.activeSecIdx = -1;
    this.secGeom = null;
    this.activeWordStep = -1;
    this.prevWordStep = -1;
    this.nodeIgniteMs.clear();
    this.wordDemoteMs.clear();
    this.reticlePos = null;
    this.reticleFromPos = null;
  }

  render({
    stageRect,
    activeLines,
    positionMs,
    nowMs,
    config,
    textColor,
    isLightBg,
    bg = "black",
    thumbnailUrl = null,
    trackTitle = "",
    trackArtist = "",
    isAlbumColor = false,
    albumPalette = null,
  }) {
    const perfMode = config.performance_mode || "best";
    if (perfMode === "light" && nowMs - this.lastRenderAt < 32) {
      return;
    }
    this.lastRenderAt = nowMs;

    const canvas = this.ensureCanvas();
    if (!canvas) return;

    const w = Math.max(160, Math.round(stageRect.width));
    const h = Math.max(80, Math.round(stageRect.height));
    const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
    const dpr =
      perfMode === "light"
        ? Math.max(0.65, baseDpr * 0.55)
        : perfMode === "balanced"
        ? Math.max(0.75, baseDpr * 0.75)
        : baseDpr;

    const targetW = Math.max(1, Math.round(w * dpr));
    const targetH = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const firstText = activeLines[0]?.text || "";
    const lastText = activeLines[activeLines.length - 1]?.text || "";
    const trackSig = `${activeLines.length}:${firstText}:${lastText}`;
    if (trackSig !== this.lastTrackSig) {
      this.lastTrackSig = trackSig;
      this.sections = clubLyricSections(activeLines, this.isPreview);
      this.recentPatternIds = [];
      this.activeSecIdx = -1;
      this.secGeom = null;
      this.activeWordStep = -1;
      this.prevWordStep = -1;
      this.nodeIgniteMs.clear();
      this.wordDemoteMs.clear();
      this.reticlePos = null;
      this.reticleFromPos = null;
    }

    if (!this.sections.length) return;

    let secIdx = 0;
    for (let i = 0; i < this.sections.length; i++) {
      if (this.sections[i].startMs <= positionMs + 100) {
        secIdx = i;
      } else {
        break;
      }
    }

    const aspectBucket = Math.round((w / Math.max(60, h)) * 3);
    const sec = this.sections[secIdx] || this.sections[0];
    const isNewSection = secIdx !== this.activeSecIdx;
    if (isNewSection || !this.secGeom || Math.abs(aspectBucket - this.lastAspectBucket) >= 2) {
      this.activeSecIdx = secIdx;
      this.lastAspectBucket = aspectBucket;
      const tmpl = pickSectionTemplate(trackSig, secIdx, {
        isPreview: this.isPreview,
        wordCount: sec.words.length,
        stageWidth: w,
        stageHeight: h,
        recentIds: this.recentPatternIds,
      });
      if (isNewSection) {
        this.recentPatternIds.push(tmpl.id);
        if (this.recentPatternIds.length > 4) this.recentPatternIds.shift();
      }

      this.secGeom = mapSectionWordsToGeometry(sec.words, tmpl);
      this.activeWordStep = -1;
      this.prevWordStep = -1;
      this.nodeIgniteMs.clear();
      this.wordDemoteMs.clear();
      this.completedAtMs = 0;
      this.reticlePos = null;
      this.reticleFromPos = null;
    }

    let wordStep = 0;
    for (let i = 0; i < sec.words.length; i++) {
      if ((sec.words[i].start_ms ?? 0) <= positionMs + 60) {
        wordStep = i;
      } else {
        break;
      }
    }

    // Track exact arrival & demotion timestamps for ~220ms word magnification/minimization
    if (this.activeWordStep === -1 || wordStep < this.activeWordStep) {
      this.nodeIgniteMs.clear();
      this.wordDemoteMs.clear();
      for (let k = 0; k <= wordStep; k++) {
        const isCurr = k === wordStep;
        this.nodeIgniteMs.set(k, isCurr ? nowMs : nowMs - MORPH_MS - 60);
        if (!isCurr) this.wordDemoteMs.set(k, nowMs - MORPH_MS);
      }
      this.prevWordStep = Math.max(0, wordStep - 1);
      this.activeWordStep = wordStep;
      this.completedAtMs = wordStep >= this.secGeom.finalWordStep ? nowMs : 0;
      this.reticleGlideStartMs = nowMs;
      this.reticleFromPos = null;
    } else if (wordStep > this.activeWordStep) {
      for (let k = this.activeWordStep; k < wordStep; k++) {
        if (!this.wordDemoteMs.has(k)) {
          this.wordDemoteMs.set(k, nowMs);
        }
      }
      for (let k = this.activeWordStep + 1; k <= wordStep; k++) {
        this.nodeIgniteMs.set(k, nowMs);
      }
      this.prevWordStep = this.activeWordStep;
      this.activeWordStep = wordStep;
      this.reticleFromPos = this.reticlePos ? { ...this.reticlePos } : null;
      this.reticleGlideStartMs = nowMs;
      if (wordStep >= this.secGeom.finalWordStep && !this.completedAtMs) {
        this.completedAtMs = nowMs;
      }
    }

    const scatterPct = Number(config.lyrics_scatter ?? 40) / 100;
    const isCompleted = this.activeWordStep >= this.secGeom.finalWordStep;
    const revealedLimit = this.activeWordStep;

    // End-of-section brief hold (~350ms) + smooth dissolve (~350ms) to completely clear canvas
    let dissolveT = 0;
    if (isCompleted) {
      const lastWord = sec.words[sec.words.length - 1];
      const phraseEndMs = Math.max(
        lastWord?.end_ms ?? sec.endMs,
        (lastWord?.start_ms ?? sec.startMs) + 420
      );
      const nextStartMs =
        secIdx < this.sections.length - 1
          ? this.sections[secIdx + 1].startMs
          : this.isPreview
          ? sec.endMs + HOLD_MS + DISSOLVE_MS
          : Infinity;

      const availableTail = Math.max(300, nextStartMs - phraseEndMs);
      const holdMs = Math.min(HOLD_MS, availableTail * 0.45);
      const dissolveMs = Math.min(DISSOLVE_MS, Math.max(180, availableTail - holdMs));

      if (secIdx < this.sections.length - 1) {
        const dissolveStart = Math.min(phraseEndMs + holdMs, nextStartMs - dissolveMs);
        if (positionMs >= dissolveStart) {
          dissolveT = clamp((positionMs - dissolveStart) / dissolveMs, 0, 1);
        }
      } else if (this.isPreview) {
        const previewDissolveStart = sec.endMs - dissolveMs;
        if (positionMs >= previewDissolveStart) {
          dissolveT = clamp((positionMs - previewDissolveStart) / dissolveMs, 0, 1);
        }
      }
    }

    const secFadeAlpha = 1 - easeOutCubic(dissolveT);
    const dissolveDrift = easeOutCubic(dissolveT) * (this.isPreview ? 4 : 12);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (secFadeAlpha <= 0.01) {
      ctx.restore();
      return;
    }

    const timeSec = nowMs / 1000;
    const starsMotion = config.lyrics_stars_motion === "breathing" ? "breathing" : "static";
    const isBreathing = starsMotion === "breathing";
    const breathPhase = timeSec * 1.35;
    const breathWave = isBreathing ? Math.sin(breathPhase) : 0;
    const breathNorm = (breathWave + 1) * 0.5;
    const patternMotionAlpha = isBreathing ? lerp(0.50, 1.0, breathNorm) : 1.0;

    const wantCoverMask =
      Boolean(config.lyrics_cover_inside_words) &&
      (bg === "black" || bg === "white");
    const coverSource = wantCoverMask
      ? this.coverMask.getSource(thumbnailUrl, trackTitle, trackArtist)
      : null;
    const coverInsideActive = Boolean(wantCoverMask && coverSource);
    const maskCtx = coverInsideActive
      ? this.coverMask.prepareMaskCanvas(targetW, targetH, dpr)
      : null;
    const drawCtx = maskCtx || ctx;

    const baseInkColor = coverInsideActive
      ? "#ffffff"
      : isLightBg
      ? "#111113"
      : textColor;
    const palette =
      !coverInsideActive &&
      isAlbumColor &&
      !isLightBg &&
      Array.isArray(albumPalette) &&
      albumPalette.length >= 3
        ? albumPalette
        : null;
    const getNodeColor = (idx) => (palette ? palette[idx % palette.length] : baseInkColor);
    const haloColor = isLightBg ? "rgba(255, 255, 255, 0.80)" : "rgba(5, 6, 11, 0.78)";

    // 1. Ambient stardust (steady in Static mode, synced gentle fade in Breathing mode)
    for (const d of this.stardust) {
      const tw = isBreathing ? 0.14 + 0.12 * breathNorm : 0.20;
      drawCtx.fillStyle = palette ? palette[Math.floor(d.phase) % palette.length] : baseInkColor;
      drawCtx.globalAlpha =
        (coverInsideActive ? tw * 1.55 : isLightBg ? tw * 0.45 : tw) * secFadeAlpha;
      drawCtx.beginPath();
      drawCtx.arc(d.nx * w, d.ny * h, coverInsideActive ? d.size * 1.25 : d.size, 0, Math.PI * 2);
      drawCtx.fill();
    }

    // 2. Aspect-preserving viewport coordinates scaled by Scatter
    const padX = this.isPreview ? 44 : 110;
    const padY = this.isPreview ? 22 : 66;
    const availW = Math.max(80, w - padX * 2);
    const availH = Math.max(40, h - padY * 2);
    const { cx, cy, spanX, spanY } = this.secGeom.bounds;

    const spreadFactor = 0.80 + scatterPct * 0.34;
    const uniformScale = Math.min(availW / spanX, availH / spanY) * spreadFactor;
    const scaleX = uniformScale * (w / h > 2.2 ? 1.15 : 1.0);
    const scaleY = uniformScale;

    // Breathing mode drifts smoothly top-to-bottom in sync with transparency modulation; Static stays locked
    const floatX = 0;
    const floatY = isBreathing ? breathWave * (this.isPreview ? 4.0 : 12.0) : 0;
    const jitterScale = scatterPct * (this.isPreview ? 4 : 16);

    const pts = this.secGeom.nodes.map((node, idx) => {
      const jx = hashSigned(node.seed * 13.1) * jitterScale;
      const jy = hashSigned(node.seed * 29.7 + 3) * jitterScale;
      const nx = node.x - cx;
      const ny = node.y - cy;
      const sx = clamp(
        w * 0.5 + nx * scaleX + jx + floatX + nx * dissolveDrift,
        this.isPreview ? 28 : 68,
        w - (this.isPreview ? 28 : 68)
      );
      const sy = clamp(
        h * 0.5 + ny * scaleY + jy + floatY + ny * dissolveDrift,
        this.isPreview ? 16 : 44,
        h - (this.isPreview ? 22 : 58)
      );
      return {
        ...node,
        idx,
        sx,
        sy,
        color: getNodeColor(idx),
        tIgnite: this.nodeIgniteMs.get(idx),
      };
    });

    // 3. Progressive Draw-On Edges with Consistent Structure Visibility (no blinking on stop)
    const allowGlow = perfMode === "best" && !isLightBg && !coverInsideActive;
    const lineWidthMult = clamp(Number(config.stars_line_width ?? 1.0), 0.5, 3.0);
    const nodeScaleMult = Math.pow(lineWidthMult, 0.45);
    const retStrokeMult = Math.pow(lineWidthMult, 0.72);
    const textWeightBoost = Math.round((lineWidthMult - 1.0) * 85);

    for (const edge of this.secGeom.edges) {
      const endIdx = edge.v;
      const startIdx = edge.u;
      if (endIdx > revealedLimit) continue;

      const pA = pts[startIdx];
      const pB = pts[endIdx];
      if (!pA || !pB) continue;

      const ignite = pB.tIgnite ?? nowMs - EDGE_DRAW_MS;
      const elapsed = Math.max(0, nowMs - ignite);
      const edgeProg = easeOutCubic(clamp(elapsed / EDGE_DRAW_MS, 0, 1));
      if (edgeProg <= 0.01) continue;

      const edgeAlpha = coverInsideActive
        ? edge.isCrease
          ? 0.68
          : 0.88
        : edge.isCrease
        ? 0.44
        : 0.68;

      const curX = lerp(pA.sx, pB.sx, edgeProg);
      const curY = lerp(pA.sy, pB.sy, edgeProg);

      drawCtx.save();
      if (palette && pA.color !== pB.color) {
        const grad = drawCtx.createLinearGradient(pA.sx, pA.sy, curX, curY);
        grad.addColorStop(0, pA.color);
        grad.addColorStop(1, pB.color);
        drawCtx.strokeStyle = grad;
      } else {
        drawCtx.strokeStyle = pB.color;
      }
      drawCtx.lineCap = "round";
      drawCtx.lineJoin = "round";
      const baseEdgeWidth = coverInsideActive
        ? edge.isCrease
          ? this.isPreview
            ? 1.15
            : 1.65
          : this.isPreview
          ? 1.4
          : 1.95
        : edge.isCrease
        ? this.isPreview
          ? 0.85
          : 1.05
        : this.isPreview
        ? 1.05
        : 1.25;
      drawCtx.lineWidth = baseEdgeWidth * lineWidthMult;
      drawCtx.globalAlpha = clamp(edgeAlpha * patternMotionAlpha * secFadeAlpha, 0, 1);

      if (allowGlow && !edge.isCrease) {
        drawCtx.shadowColor = pB.color;
        drawCtx.shadowBlur = 6;
      }
      drawCtx.beginPath();
      drawCtx.moveTo(pA.sx, pA.sy);
      drawCtx.lineTo(curX, curY);
      drawCtx.stroke();

      drawCtx.restore();
    }

    // 4. Revealed Star Nodes (0..k) + Active Word Magnification & Past Word Minimization
    const textScale = getLyricsTextScale(config);
    const activeFontStack = resolveLyricsFontStack(config?.lyrics_font);
    const heroFontPx = (this.isPreview
      ? clamp(Math.round(h * 0.125), 14, 17)
      : clamp(Math.round(w * 0.025), 32, 40)) * textScale;
    const miniFontPx = (this.isPreview
      ? 8.5
      : clamp(Math.round(heroFontPx * 0.38), 13, 15)) * textScale;
    const placedBoxes = [];

    for (let k = 0; k <= revealedLimit && k < pts.length; k++) {
      const node = pts[k];
      const ignite = node.tIgnite ?? nowMs - STAR_FLARE_MS;
      const elapsed = Math.max(0, nowMs - ignite);

      const isActiveWord = k === this.activeWordStep;
      const dotFlareT = clamp(elapsed / STAR_FLARE_MS, 0, 1);
      const dotScale = lerp(0.35, 1.0, easeOutCubic(dotFlareT));

      const starDotRad =
        (coverInsideActive
          ? isActiveWord
            ? (this.isPreview ? 3.4 : 5.2)
            : this.isPreview
            ? 2.2
            : 3.2
          : isActiveWord
          ? (this.isPreview ? 2.8 : 4.2)
          : this.isPreview
          ? 1.8
          : 2.6) * nodeScaleMult;

      // Render steady vertex star dot
      drawCtx.save();
      drawCtx.fillStyle = node.color;
      drawCtx.globalAlpha = clamp(
        (isActiveWord ? 1.0 : coverInsideActive ? 0.88 : 0.80) *
          patternMotionAlpha *
          secFadeAlpha,
        0,
        1
      );
      if (allowGlow && isActiveWord) {
        drawCtx.shadowColor = node.color;
        drawCtx.shadowBlur = 8;
      }
      drawCtx.beginPath();
      drawCtx.arc(node.sx, node.sy, Math.max(0.5, starDotRad * dotScale), 0, Math.PI * 2);
      drawCtx.fill();
      drawCtx.restore();

      // Compute smooth spring/ease-out font size & opacity (~220ms morph)
      if (!node.word) continue;

      let fontPx;
      let wordWeight;
      let wordAlpha;

      if (isActiveWord) {
        const tIn = easeOutBack(clamp(elapsed / MORPH_MS, 0, 1));
        fontPx = lerp(miniFontPx * 1.18, heroFontPx, tIn);
        wordWeight = clamp((coverInsideActive ? 850 : 750) + textWeightBoost, 550, 900);
        wordAlpha = lerp(0.45, 1.0, easeOutCubic(clamp(elapsed / (MORPH_MS * 0.8), 0, 1)));
      } else {
        const age = Math.max(1, this.activeWordStep - k);
        const demoteElapsed = Math.max(
          0,
          nowMs - (this.wordDemoteMs.get(k) ?? nowMs - MORPH_MS)
        );
        const tOut = easeOutCubic(clamp(demoteElapsed / MORPH_MS, 0, 1));
        const widthVisBoost = (lineWidthMult - 1.0) * 0.08;
        const agedTargetAlpha = coverInsideActive
          ? clamp(0.72 - (age - 1) * 0.03 + widthVisBoost, 0.42, 0.88)
          : clamp(0.44 - (age - 1) * 0.028 + widthVisBoost, 0.20, 0.72);
        fontPx = lerp(heroFontPx, miniFontPx, tOut);
        wordWeight = clamp((coverInsideActive ? 700 : 600) + textWeightBoost, 450, 850);
        wordAlpha = lerp(1.0, agedTargetAlpha, tOut);
      }

      drawCtx.save();
      drawCtx.font = `${wordWeight} ${fontPx.toFixed(1)}px ${activeFontStack}`;
      drawCtx.textAlign = "center";
      drawCtx.textBaseline = "middle";

      const measured = drawCtx.measureText(node.word);
      const textW = Math.max(14, measured.width);
      const textH = fontPx * 1.15;
      const offsetY = isActiveWord
        ? this.isPreview
          ? 14
          : 26
        : this.isPreview
        ? 9.5
        : 15;

      const minLx = 8 + textW * 0.5;
      const maxLx = Math.max(minLx, w - 8 - textW * 0.5);
      const minLy = 6 + textH * 0.5;
      const maxLy = Math.max(minLy, h - 6 - textH * 0.5);

      let lx = clamp(node.sx, minLx, maxLx);
      let ly = node.sy + offsetY;
      // Flip strictly above vertex only if bottom margin would clip active word
      if (ly > maxLy) {
        ly = clamp(node.sy - offsetY, minLy, maxLy);
      }

      // Gently nudge past minimized labels if another placed label overlaps heavily
      if (!isActiveWord) {
        for (const box of placedBoxes) {
          const overlapX = (textW + box.w) * 0.52 - Math.abs(lx - box.x);
          const overlapY = (textH + box.h) * 0.58 - Math.abs(ly - box.y);
          if (overlapX > 0 && overlapY > 0) {
            const altY = clamp(node.sy - offsetY, minLy, maxLy);
            if (Math.abs(altY - box.y) > Math.abs(ly - box.y)) {
              ly = altY;
            }
          }
        }
      }

      placedBoxes.push({ x: lx, y: ly, w: textW, h: textH });

      drawCtx.globalAlpha = clamp(
        wordAlpha * (isActiveWord && !isBreathing ? 1.0 : patternMotionAlpha) * secFadeAlpha,
        0,
        1
      );
      if (!coverInsideActive) {
        drawCtx.lineJoin = "round";
        drawCtx.lineWidth = isActiveWord ? (this.isPreview ? 2.8 : 4.6) : (this.isPreview ? 2.0 : 3.2);
        drawCtx.strokeStyle = haloColor;
        drawCtx.strokeText(node.word, lx, ly);
      }

      drawCtx.fillStyle = node.color;
      if (allowGlow && isActiveWord) {
        drawCtx.shadowColor = node.color;
        drawCtx.shadowBlur = 14;
      }
      drawCtx.fillText(node.word, lx, ly);
      drawCtx.restore();
    }

    // 5. Signature Glowing 4-Point Star Crosshair Reticle
    const activePt = pts[Math.min(this.activeWordStep, pts.length - 1)];
    if (activePt) {
      const glideProg = easeOutCubic(
        clamp((nowMs - this.reticleGlideStartMs) / EDGE_DRAW_MS, 0, 1)
      );
      if (this.reticleFromPos) {
        this.reticlePos = {
          x: lerp(this.reticleFromPos.x, activePt.sx, glideProg),
          y: lerp(this.reticleFromPos.y, activePt.sy, glideProg),
        };
      } else {
        this.reticlePos = { x: activePt.sx, y: activePt.sy };
      }

      const rx = this.reticlePos.x;
      const ry = this.reticlePos.y;
      const rRad = this.isPreview ? 9.5 : 18;
      const rayExt = this.isPreview ? 5.5 : 10;
      const sparkleRad = this.isPreview ? 5.2 : 9.5;
      const retColor = activePt.color;

      drawCtx.save();
      drawCtx.globalAlpha = clamp(0.95 * patternMotionAlpha * secFadeAlpha, 0, 1);

      if (allowGlow) {
        drawCtx.shadowColor = retColor;
        drawCtx.shadowBlur = 10;
      }

      // Inner bright 4-point sparkle/diamond star
      drawCtx.fillStyle = retColor;
      drawFourPointSparkle(drawCtx, rx, ry, sparkleRad, 1.0);

      // Crisp circular ring
      drawCtx.strokeStyle = retColor;
      drawCtx.lineCap = "round";
      drawCtx.lineWidth =
        (coverInsideActive
          ? this.isPreview
            ? 1.4
            : 1.85
          : this.isPreview
          ? 1.0
          : 1.2) * retStrokeMult;
      drawCtx.beginPath();
      drawCtx.arc(rx, ry, rRad, 0, Math.PI * 2);
      drawCtx.stroke();

      // Extended horizontal & vertical crosshair rays fading smoothly toward the tips
      const retFadeEnd = toTransparentColor(retColor);
      const drawFadingRay = (x1, y1, x2, y2) => {
        const g = drawCtx.createLinearGradient(x1, y1, x2, y2);
        g.addColorStop(0, retColor);
        g.addColorStop(1, retFadeEnd);
        drawCtx.strokeStyle = g;
        drawCtx.lineCap = "round";
        drawCtx.lineWidth =
          (coverInsideActive
            ? this.isPreview
              ? 1.25
              : 1.6
            : this.isPreview
            ? 0.9
            : 1.1) * retStrokeMult;
        drawCtx.beginPath();
        drawCtx.moveTo(x1, y1);
        drawCtx.lineTo(x2, y2);
        drawCtx.stroke();
      };

      const innerGap = sparkleRad * 0.65;
      drawFadingRay(rx - innerGap, ry, rx - rRad - rayExt, ry);
      drawFadingRay(rx + innerGap, ry, rx + rRad + rayExt, ry);
      drawFadingRay(rx, ry - innerGap, rx, ry - rRad - rayExt);
      drawFadingRay(rx, ry + innerGap, rx, ry + rRad + rayExt);

      drawCtx.restore();
    }

    if (coverInsideActive && maskCtx && coverSource) {
      this.coverMask.applyAlbumCoverMask(maskCtx, coverSource, w, h, nowMs);
      ctx.save();
      ctx.shadowColor = isLightBg ? "rgba(0, 0, 0, 0.24)" : "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = this.isPreview ? 4 : 9;
      ctx.drawImage(this.coverMask.maskCanvas, 0, 0, w, h);
      ctx.restore();
    }

    ctx.restore();
  }
}
