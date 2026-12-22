// 3D Cinematic IDE / Code Editor synced lyrics renderer ("Code" style)
// Shared across Lyrics Preview Banner, Desktop Lyrics, and Lock Screen Lyrics.

export const SAMPLE_CODE_RAW = [
  { time_ms: 0, end_ms: 2500, text: "Just don't hang your hopes on me" },
  { time_ms: 2500, end_ms: 4900, text: "God, you look so pretty" },
  { time_ms: 4900, end_ms: 7300, text: "But my mind gets in the way" },
  { time_ms: 7300, end_ms: 9700, text: "Wait until the morning light" },
  { time_ms: 9700, end_ms: 11900, text: "Signal fading in the dark" },
  { time_ms: 11900, end_ms: 14300, text: "I know you think that" },
  { time_ms: 14300, end_ms: 16000, text: "Always" },
];

export const SAMPLE_CODE_DURATION_MS = 16400;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildWordsForLine(line) {
  if (line.words && line.words.length > 0) return line.words;
  const tokens = String(line.text || "")
    .split(/\s+/)
    .filter(Boolean);
  const start = Number(line.time_ms) || 0;
  const end = Math.max(start + 450, Number(line.end_ms) || start + 2600);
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

function computeTypedText(currLine, words, positionMs) {
  const fullText = String(currLine?.text || "");
  if (!fullText) return "";
  if (!words || words.length === 0) {
    const start = Number(currLine.time_ms) || 0;
    const end = Math.max(start + 400, Number(currLine.end_ms) || start + 2500);
    const p = clamp((positionMs - start) / ((end - start) * 0.85), 0.05, 1);
    return fullText.slice(0, Math.max(1, Math.round(fullText.length * p)));
  }

  let out = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (positionMs < w.start_ms) break;
    const dur = Math.max(80, w.end_ms - w.start_ms);
    const p = clamp((positionMs - w.start_ms) / (dur * 0.72), 0.2, 1);
    const chars = Math.max(1, Math.ceil(w.word.length * p));
    out += (i > 0 ? " " : "") + w.word.slice(0, chars);
  }
  return out || words[0].word.slice(0, 1);
}

function isShortClimax(text) {
  const tokens = String(text || "").trim().split(/\s+/).filter(Boolean);
  return tokens.length >= 1 && tokens.length <= 2 && String(text).trim().length <= 16;
}

function gutterRow(num, html, cls = "") {
  return `<div class="le-code-row ${cls}"><span class="le-code-ln">${num}</span><span class="le-code-src">${html}</span></div>`;
}

export class CodeEngine {
  constructor(contentEl, isPreview = false) {
    this.contentEl = contentEl;
    this.isPreview = isPreview;
    this.viewportEl = null;
    this.planeEl = null;
    this.sceneHostEl = null;
    this.lastSceneKey = "";
    this.lastColorSig = "";
    this.lastLineIdx = -1;
    this.lastFrameMs = 0;
    this.whipUntilMs = 0;
  }

  ensureDom() {
    if (this.viewportEl && this.contentEl.contains(this.viewportEl)) return;
    this.contentEl.innerHTML = `
      <div class="le-code-viewport ${this.isPreview ? "is-preview" : ""}">
        <div class="le-code-plane">
          <div class="le-code-chrome">
            <span class="le-code-dot r"></span>
            <span class="le-code-dot y"></span>
            <span class="le-code-dot g"></span>
            <span class="le-code-tab">track.js</span>
          </div>
          <div class="le-code-body"></div>
        </div>
      </div>
    `;
    this.viewportEl = this.contentEl.querySelector(".le-code-viewport");
    this.planeEl = this.contentEl.querySelector(".le-code-plane");
    this.tabEl = this.contentEl.querySelector(".le-code-tab");
    this.sceneHostEl = this.contentEl.querySelector(".le-code-body");
    this.lastSceneKey = "";
    this.lastColorSig = "";
    this.lastLineIdx = -1;
  }

  reset() {
    this.viewportEl = null;
    this.planeEl = null;
    this.tabEl = null;
    this.sceneHostEl = null;
    this.lastSceneKey = "";
    this.lastColorSig = "";
    this.lastLineIdx = -1;
    this.whipUntilMs = 0;
  }

  buildSceneHtml(sceneIdx, lineIdx, currLine, prevLine, nextLine, typed, activeLines) {
    const prevComment = prevLine ? prevLine.text : "tempo synced";
    const nextComment = nextLine ? nextLine.text : "fade out";
    const safeTyped = escapeHtml(typed);
    const baseLn = 294 + lineIdx * 7;

    // Bonus Dramatic Macro-Zoom Climax on 1-2 word punchy lines
    if (isShortClimax(currLine.text)) {
      return {
        tab: "track.js",
        isMacro: true,
        isTerminal: false,
        html: `
          <div class="le-code-macro-bg dof-deep">
            ${gutterRow(baseLn - 2, `<span class="tok-cm">// ${escapeHtml(prevComment)}</span>`)}
            ${gutterRow(baseLn - 1, `<span class="tok-kw">export async function</span> <span class="tok-fn">emitPulse</span>(<span class="tok-id">frame</span>) {`)}
            ${gutterRow(baseLn, `  <span class="tok-kw">const</span> <span class="tok-id">peak</span> = <span class="tok-num">1.0</span>;`)}
            ${gutterRow(baseLn + 1, `}`)}
          </div>
          <div class="le-code-macro-focus">
            <span class="tok-str">"${safeTyped}<span class="le-code-caret"></span>"</span>
          </div>
        `,
      };
    }

    switch (sceneIdx) {
      case 0: // JS / TS Variable Line (track.js)
        return {
          tab: "track.js",
          isMacro: false,
          isTerminal: false,
          html: `
            ${gutterRow(baseLn, `<span class="tok-cm">// ${escapeHtml(prevComment)}</span>`, "dof-blur")}
            ${gutterRow(baseLn + 1, `<span class="tok-kw">try</span> {`, "dof-blur")}
            ${gutterRow(baseLn + 2, `  <span class="tok-kw">const</span> <span class="tok-id">line</span> = <span class="tok-str">"${safeTyped}<span class="le-code-caret"></span>"</span>;`, "is-active")}
            ${gutterRow(baseLn + 3, `  <span class="tok-fn">setTimeout</span>(() =&gt; <span class="tok-fn">syncBeat</span>(<span class="tok-num">128</span>), <span class="tok-num">16</span>);`, "dof-blur")}
            ${gutterRow(baseLn + 4, `} <span class="tok-kw">catch</span> (<span class="tok-id">e</span>) { <span class="tok-cm">/* ${escapeHtml(nextComment)} */</span> }`, "dof-blur")}
          `,
        };

      case 1: // CSS Property Line (style.css)
        return {
          tab: "style.css",
          isMacro: false,
          isTerminal: false,
          html: `
            ${gutterRow(46, `<span class="tok-cm">/* ${escapeHtml(prevComment)} */</span>`, "dof-blur")}
            ${gutterRow(47, `<span class="tok-fn">.lyric-frame</span> {`, "dof-blur")}
            ${gutterRow(48, `  <span class="tok-id">mix-blend-mode</span>: <span class="tok-kw">screen</span>;`, "dof-blur")}
            ${gutterRow(49, `  <span class="tok-id">--line</span>: <span class="tok-str">"${safeTyped}<span class="le-code-caret"></span>"</span>;`, "is-active")}
            ${gutterRow(50, `  <span class="tok-id">filter</span>: <span class="tok-fn">blur</span>(<span class="tok-num">2px</span>); <span class="tok-cm">/* ${escapeHtml(nextComment)} */</span>`, "dof-blur")}
            ${gutterRow(51, `}`, "dof-blur")}
          `,
        };

      case 2: // Python Script Line (lyrics.py)
        return {
          tab: "lyrics.py",
          isMacro: false,
          isTerminal: false,
          html: `
            ${gutterRow(329, `<span class="tok-cm"># ${escapeHtml(prevComment)}</span>`, "dof-blur")}
            ${gutterRow(330, `<span class="tok-kw">with</span> <span class="tok-fn">open</span>(<span class="tok-id">path</span>) <span class="tok-kw">as</span> <span class="tok-id">f</span>:`, "dof-blur")}
            ${gutterRow(331, `    <span class="tok-id">line</span> = <span class="tok-str">'${safeTyped}<span class="le-code-caret"></span>'</span>`, "is-active")}
            ${gutterRow(332, `<span class="tok-kw">except</span> <span class="tok-fn">KeyError</span> <span class="tok-kw">as</span> <span class="tok-id">e</span>:`, "dof-blur")}
            ${gutterRow(333, `    <span class="tok-kw">return await</span> <span class="tok-id">r</span>.<span class="tok-fn">json</span>() <span class="tok-cm"># ${escapeHtml(nextComment)}</span>`, "dof-blur")}
          `,
        };

      case 3: { // VS Code Diagnostic Popover — Warning / Error
        const isWarn = lineIdx % 2 === 1;
        const diagFile = isWarn ? "lyrics.py(2313)" : "track.js(2312)";
        return {
          tab: isWarn ? "lyrics.py" : "track.js",
          isMacro: false,
          isTerminal: false,
          html: `
            <div class="le-code-diag-bg dof-deep">
              ${gutterRow(2310, `<span class="tok-cm">// ${escapeHtml(prevComment)}</span>`)}
              ${gutterRow(2311, `<span class="tok-kw">const</span> <span class="tok-id">phrase</span> = <span class="tok-fn">renderVerse</span>(<span class="tok-id">ctx</span>);`)}
              ${gutterRow(2312, `<span class="tok-kw">return</span> <span class="tok-id">phrase</span>.<span class="tok-fn">commit</span>(<span class="tok-num">60</span>);`)}
            </div>
            <div class="le-code-popover ${isWarn ? "is-warn" : "is-err"}">
              <div class="le-code-pop-top">
                <span class="le-code-pop-ico">${isWarn ? "⚠" : "⊗"}</span>
                <span class="le-code-pop-msg">${safeTyped}<span class="le-code-caret"></span></span>
              </div>
              <div class="le-code-pop-meta">${diagFile}</div>
              <div class="le-code-pop-foot">
                <span>View Problem (Alt+F8)</span>
                <span>Quick Fix... (Ctrl+.)</span>
              </div>
            </div>
          `,
        };
      }

      case 4: { // Glowing Phosphor Terminal ($ python3 lyrics.py --words)
        const past1 = lineIdx > 1 ? activeLines[lineIdx - 2]?.text : "";
        const past2 = lineIdx > 0 ? activeLines[lineIdx - 1]?.text : "";
        return {
          tab: "$ python3 lyrics.py --words",
          isMacro: false,
          isTerminal: true,
          html: `
            <div class="le-code-term-box">
              <div class="le-code-term-cmd">$ python3 lyrics.py --words</div>
              ${past1 ? `<div class="le-code-term-past">${escapeHtml(past1)}</div>` : ""}
              ${past2 ? `<div class="le-code-term-past">${escapeHtml(past2)}</div>` : ""}
              <div class="le-code-term-curr">&gt; ${safeTyped}<span class="le-code-block-cursor">█</span></div>
            </div>
          `,
        };
      }

      default: // Multi-Cursor Synced Block (verse.rs)
        return {
          tab: "verse.rs",
          isMacro: false,
          isTerminal: false,
          html: `
            ${gutterRow(546, `<span class="tok-kw">struct</span> <span class="tok-fn">Verse</span> { <span class="tok-cm">// ${escapeHtml(prevComment)}</span>`, "dof-blur")}
            ${gutterRow(547, `  <span class="tok-id">verse</span>[<span class="tok-num">0</span>] = <span class="tok-str">"${safeTyped}<span class="le-code-caret"></span>"</span>;`, "is-active")}
            ${gutterRow(548, `  <span class="tok-id">verse</span>[<span class="tok-num">1</span>] = <span class="tok-str">"${safeTyped}<span class="le-code-caret"></span>"</span>;`, "is-active")}
            ${gutterRow(549, `  <span class="tok-id">verse</span>[<span class="tok-num">2</span>] = <span class="tok-str">"${safeTyped}<span class="le-code-caret"></span>"</span>;`, "is-active")}
            ${gutterRow(550, `} <span class="tok-cm">// ${escapeHtml(nextComment)}</span>`, "dof-blur")}
          `,
        };
    }
  }

  render({ activeLines, positionMs, nowMs, config, isLightBg }) {
    const perfMode = config.performance_mode || "best";
    const minFrameMs = perfMode === "light" ? 32 : 16;
    if (nowMs - this.lastFrameMs < minFrameMs) return;
    this.lastFrameMs = nowMs;

    this.ensureDom();
    if (!activeLines || activeLines.length === 0) return;

    const colorSig = `${isLightBg}|${perfMode}`;
    if (colorSig !== this.lastColorSig) {
      this.lastColorSig = colorSig;
      this.viewportEl.classList.toggle("is-light", Boolean(isLightBg));
      this.viewportEl.classList.toggle("perf-light", perfMode === "light");
    }

    let lineIdx = 0;
    for (let i = 0; i < activeLines.length; i++) {
      if ((Number(activeLines[i].time_ms) || 0) <= positionMs + 80) {
        lineIdx = i;
      } else {
        break;
      }
    }

    if (lineIdx !== this.lastLineIdx) {
      if (this.lastLineIdx >= 0) {
        this.whipUntilMs = nowMs + 260;
      }
      this.lastLineIdx = lineIdx;
    }

    const currLine = activeLines[lineIdx] || activeLines[0];
    const prevLine = lineIdx > 0 ? activeLines[lineIdx - 1] : null;
    const nextLine = lineIdx + 1 < activeLines.length ? activeLines[lineIdx + 1] : null;
    const words = buildWordsForLine(currLine);
    const typed = computeTypedText(currLine, words, positionMs);

    const sceneIdx = lineIdx % 6;
    const sceneKey = `${lineIdx}|${sceneIdx}|${typed}`;
    if (sceneKey !== this.lastSceneKey) {
      this.lastSceneKey = sceneKey;
      const built = this.buildSceneHtml(
        sceneIdx,
        lineIdx,
        currLine,
        prevLine,
        nextLine,
        typed,
        activeLines
      );
      this.tabEl.textContent = built.tab;
      this.viewportEl.classList.toggle("is-macro", built.isMacro);
      this.viewportEl.classList.toggle("is-term-scene", built.isTerminal);
      this.sceneHostEl.innerHTML = built.html;
    }

    // Smooth 3D camera drift scaled by Tilt slider (0-100%)
    const tiltAmp = clamp(Number(config.lyrics_tilt ?? 35), 0, 100) / 100;
    const t = nowMs * 0.001;
    const sceneSide = sceneIdx % 2 === 0 ? 1 : -1;
    const whipFrac = this.whipUntilMs > nowMs ? (this.whipUntilMs - nowMs) / 260 : 0;

    const rx = (Math.sin(t * 0.55) * 4.5 + 4.0) * tiltAmp;
    const ry = (sceneSide * 7.5 + Math.cos(t * 0.42) * 4.5) * tiltAmp + whipFrac * sceneSide * 6;
    const rz = (Math.sin(t * 0.31) * 2.2) * tiltAmp;
    const macroScale = this.viewportEl.classList.contains("is-macro") ? 1.04 : 1.0;

    this.planeEl.style.transform = `scale(${macroScale}) rotateX(${rx.toFixed(
      2
    )}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
    this.planeEl.style.filter =
      whipFrac > 0.15 && perfMode === "best"
        ? `blur(${(whipFrac * 2.2).toFixed(1)}px)`
        : "none";
  }
}
