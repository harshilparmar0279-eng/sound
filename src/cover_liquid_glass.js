const CROSSFADE_MS = 600;

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D u_tex_prev;
uniform sampler2D u_tex_curr;
uniform float u_mix;
uniform float u_aspect_prev;
uniform float u_aspect_curr;
uniform float u_view_aspect;
uniform float u_time;
uniform float u_audio;
uniform float u_rim_gain;

in vec2 v_uv;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Smooth 3-octave domain-warped fluid glass height field [0..1]
float fluidHeight(vec2 uv, float t) {
  vec2 p = uv * vec2(max(1.0, u_view_aspect), 1.0) * 1.45;
  vec2 warp = vec2(
    sin(p.y * 1.8 + t * 0.52) + cos(p.x * 1.4 - t * 0.41),
    cos(p.x * 1.9 - t * 0.47) + sin(p.y * 1.3 + t * 0.36)
  ) * 0.28;

  float n1 = valueNoise(p * 1.25 + warp + vec2(t * 0.14, -t * 0.11));
  float n2 = valueNoise(p * 2.15 - warp * 0.7 + vec2(-t * 0.18, t * 0.13));
  float wave = 0.5 + 0.5 * sin(p.x * 2.1 + p.y * 1.7 + n1 * 3.2 - t * 0.55);
  return clamp(n1 * 0.48 + n2 * 0.30 + wave * 0.22, 0.0, 1.0);
}

vec2 computeCoverUv(vec2 uv, float texAspect, float zoom, vec2 pan) {
  float scaleX = 1.0;
  float scaleY = 1.0;
  if (u_view_aspect > texAspect) {
    scaleY = texAspect / max(0.01, u_view_aspect);
  } else {
    scaleX = u_view_aspect / max(0.01, texAspect);
  }
  vec2 centered = (uv - 0.5) * vec2(scaleX, scaleY) / zoom + 0.5 + pan;
  return clamp(centered, 0.002, 0.998);
}

vec3 sampleCrossfadeLod(vec2 baseUv, vec2 nOffset, float zoom, vec2 pan, float lod) {
  vec2 uvPrev = computeCoverUv(baseUv + nOffset, u_aspect_prev, zoom, pan);
  vec2 uvCurr = computeCoverUv(baseUv + nOffset, u_aspect_curr, zoom, pan);
  vec3 cPrev = textureLod(u_tex_prev, uvPrev, lod).rgb;
  vec3 cCurr = textureLod(u_tex_curr, uvCurr, lod).rgb;
  return mix(cPrev, cCurr, u_mix);
}

vec3 sampleFrostedMist(vec2 baseUv, vec2 nOffset, float zoom, vec2 pan) {
  float r = 0.035;
  vec3 acc = sampleCrossfadeLod(baseUv, nOffset, zoom, pan, 4.6) * 0.40;
  acc += sampleCrossfadeLod(baseUv, nOffset + vec2(r, 0.0), zoom, pan, 5.2) * 0.15;
  acc += sampleCrossfadeLod(baseUv, nOffset + vec2(-r, 0.0), zoom, pan, 5.2) * 0.15;
  acc += sampleCrossfadeLod(baseUv, nOffset + vec2(0.0, r), zoom, pan, 5.2) * 0.15;
  acc += sampleCrossfadeLod(baseUv, nOffset + vec2(0.0, -r), zoom, pan, 5.2) * 0.15;
  return acc * 0.78;
}

void main() {
  float t = u_time;

  // A. Slow Ambient Drift & 1.20x Zoom
  float zoom = 1.20 + 0.03 * sin(t * 0.65);
  vec2 pan = vec2(sin(t * 0.42), cos(t * 0.34)) * 0.032;

  // B. Fluid displacement height field & finite-difference gradient normal N
  float h = fluidHeight(v_uv, t);
  vec2 eps = vec2(0.012, 0.012);
  float hx = fluidHeight(v_uv + vec2(eps.x, 0.0), t);
  float hy = fluidHeight(v_uv + vec2(0.0, eps.y), t);
  vec2 N = vec2(hx - h, hy - h) / eps;

  float refractionStrength = 0.038 + u_audio * 0.014;
  vec2 refractOffset = N * refractionStrength;

  // C. Clear liquid pockets vs softly frosted mist regions
  float gradMag = length(N);
  float ridgeMask = clamp(gradMag * 1.15, 0.0, 1.0);

  // Subtle chromatic RGB dispersion strictly along curved glass ridges
  vec2 rgbSplit = N * (0.0025 * ridgeMask);
  vec3 clearCol;
  clearCol.r = sampleCrossfadeLod(v_uv, refractOffset + rgbSplit, zoom, pan, 1.0).r;
  clearCol.g = sampleCrossfadeLod(v_uv, refractOffset, zoom, pan, 1.0).g;
  clearCol.b = sampleCrossfadeLod(v_uv, refractOffset - rgbSplit, zoom, pan, 1.0).b;

  vec3 mistCol = sampleFrostedMist(v_uv, refractOffset * 0.45, zoom, pan);

  float focusMask = smoothstep(0.25, 0.75, h);
  vec3 col = mix(clearCol, mistCol, focusMask);

  // D. Glowing curved specular / caustic rim streaks along steepest ridges
  float rim = pow(clamp(gradMag * u_rim_gain, 0.0, 1.0), 2.5) * (0.22 + u_audio * 0.14);
  vec3 warmAlbumHighlight = clamp(mistCol * 1.35 + vec3(0.22, 0.20, 0.24), 0.15, 1.0);
  col += warmAlbumHighlight * rim;

  // E. Soft readability vignette so bright covers never wash out lyrics
  vec2 d = v_uv - 0.5;
  float dist = length(d * vec2(1.1, 1.0));
  float vig = smoothstep(0.22, 0.92, dist);
  float darken = mix(0.26, 0.46, vig);
  col *= (1.0 - darken);

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function buildFallbackArtworkCanvas() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  if (!g) return c;
  const bg = g.createLinearGradient(0, 0, 256, 256);
  bg.addColorStop(0, "#1e1b4b");
  bg.addColorStop(0.5, "#312e81");
  bg.addColorStop(1, "#0f172a");
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);

  const glow1 = g.createRadialGradient(86, 82, 8, 86, 82, 130);
  glow1.addColorStop(0, "rgba(244, 114, 182, 0.72)");
  glow1.addColorStop(1, "rgba(244, 114, 182, 0)");
  g.fillStyle = glow1;
  g.fillRect(0, 0, 256, 256);

  const glow2 = g.createRadialGradient(185, 172, 12, 185, 172, 135);
  glow2.addColorStop(0, "rgba(56, 189, 248, 0.75)");
  glow2.addColorStop(1, "rgba(56, 189, 248, 0)");
  g.fillStyle = glow2;
  g.fillRect(0, 0, 256, 256);
  return c;
}

export class CoverLiquidGlass {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.program = null;
    this.useWebGL2 = false;
    this.initAttempted = false;

    this.texPrev = null;
    this.texCurr = null;
    this.aspectPrev = 1;
    this.aspectCurr = 1;
    this.uniforms = {};

    this.currentSrcKey = "__init__";
    this.fallbackCanvas = buildFallbackArtworkCanvas();
    this.prevImg = this.fallbackCanvas;
    this.currImg = this.fallbackCanvas;

    this.mixStartMs = 0;
    this.smoothedBass = 0;
    this.driftPhase = 0;
    this.lastFrameMs = 0;
    this.lastPerfRenderAt = 0;
  }

  ensureContext() {
    if (this.initAttempted) return this.useWebGL2;
    this.initAttempted = true;

    const gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });

    if (!gl) {
      this.useWebGL2 = false;
      return false;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      this.useWebGL2 = false;
      return false;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      this.useWebGL2 = false;
      return false;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const makeTex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.fallbackCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      return t;
    };

    this.gl = gl;
    this.program = prog;
    this.texPrev = makeTex();
    this.texCurr = makeTex();
    this.uniforms = {
      u_tex_prev: gl.getUniformLocation(prog, "u_tex_prev"),
      u_tex_curr: gl.getUniformLocation(prog, "u_tex_curr"),
      u_mix: gl.getUniformLocation(prog, "u_mix"),
      u_aspect_prev: gl.getUniformLocation(prog, "u_aspect_prev"),
      u_aspect_curr: gl.getUniformLocation(prog, "u_aspect_curr"),
      u_view_aspect: gl.getUniformLocation(prog, "u_view_aspect"),
      u_time: gl.getUniformLocation(prog, "u_time"),
      u_audio: gl.getUniformLocation(prog, "u_audio"),
      u_rim_gain: gl.getUniformLocation(prog, "u_rim_gain"),
    };
    this.useWebGL2 = true;
    return true;
  }

  uploadTexture(tex, source) {
    if (!this.gl || !tex) return;
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    this.gl.texImage2D(
      this.gl.TEXTURE_2D,
      0,
      this.gl.RGBA,
      this.gl.RGBA,
      this.gl.UNSIGNED_BYTE,
      source
    );
    this.gl.generateMipmap(this.gl.TEXTURE_2D);
  }

  setCoverUrl(thumbnailUrl, nowMs) {
    const key = thumbnailUrl || "";
    if (key === this.currentSrcKey) return;
    this.currentSrcKey = key;

    const promoteNewSource = (source, w, h) => {
      this.prevImg = this.currImg;
      this.currImg = source;
      this.aspectPrev = this.aspectCurr;
      this.aspectCurr = w > 0 && h > 0 ? w / h : 1;

      if (this.useWebGL2 && this.gl) {
        const tmp = this.texPrev;
        this.texPrev = this.texCurr;
        this.texCurr = tmp;
        this.uploadTexture(this.texCurr, source);
      }
      this.mixStartMs = nowMs || performance.now();
    };

    if (!thumbnailUrl) {
      promoteNewSource(this.fallbackCanvas, 256, 256);
      return;
    }

    const src = thumbnailUrl.startsWith("data:")
      ? thumbnailUrl
      : `data:image/png;base64,${thumbnailUrl}`;
    const img = new Image();
    img.onload = () => {
      if (this.currentSrcKey !== key) return;
      promoteNewSource(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
    };
    img.src = src;
  }

  render({ stageRect, thumbnailUrl, fft = { bass: 0 }, performanceMode = "best", nowMs }) {
    if (!this.canvas) return;
    const isWebGL2 = this.ensureContext();
    this.setCoverUrl(thumbnailUrl, nowMs);

    const perf = performanceMode || "best";
    if (perf === "light" && nowMs - this.lastPerfRenderAt < 33) {
      return;
    }
    this.lastPerfRenderAt = nowMs;

    const rawDpr = window.devicePixelRatio || 1;
    const dpr =
      perf === "light"
        ? 0.5
        : perf === "balanced"
        ? Math.min(rawDpr, 1.5) * 0.75
        : Math.min(rawDpr, 2);

    const w = Math.max(120, Math.round(stageRect.width * dpr));
    const h = Math.max(80, Math.round(stageRect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const dt = this.lastFrameMs > 0 ? Math.min(0.1, (nowMs - this.lastFrameMs) / 1000) : 0.016;
    this.lastFrameMs = nowMs;

    // Heavily low-pass smoothed bass so fluid motion never flickers
    const rawBass = Math.min(1, Math.max(0, Number(fft?.bass || 0)));
    this.smoothedBass += (rawBass - this.smoothedBass) * Math.min(1, dt * 4.5);
    this.driftPhase += dt * (0.28 + this.smoothedBass * 0.36);

    const mix =
      this.mixStartMs > 0
        ? Math.min(1, Math.max(0, (nowMs - this.mixStartMs) / CROSSFADE_MS))
        : 1;

    if (!isWebGL2 || !this.gl) {
      this.renderCanvas2DFallback(w, h, mix);
      return;
    }

    const gl = this.gl;
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texPrev);
    gl.uniform1i(this.uniforms.u_tex_prev, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texCurr);
    gl.uniform1i(this.uniforms.u_tex_curr, 1);

    gl.uniform1f(this.uniforms.u_mix, mix);
    gl.uniform1f(this.uniforms.u_aspect_prev, this.aspectPrev);
    gl.uniform1f(this.uniforms.u_aspect_curr, this.aspectCurr);
    gl.uniform1f(this.uniforms.u_view_aspect, w / Math.max(1, h));
    gl.uniform1f(this.uniforms.u_time, this.driftPhase);
    gl.uniform1f(this.uniforms.u_audio, this.smoothedBass);
    gl.uniform1f(this.uniforms.u_rim_gain, 1.85);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  renderCanvas2DFallback(w, h, mix) {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    const drawCover = (source, alpha) => {
      if (!source || alpha <= 0.01) return;
      const sw = source.naturalWidth || source.width || 256;
      const sh = source.naturalHeight || source.height || 256;
      const scale = Math.max(w / sw, h / sh) * (1.2 + Math.sin(this.driftPhase * 0.7) * 0.03);
      const dw = sw * scale;
      const dh = sh * scale;
      const px = (w - dw) * 0.5 + Math.sin(this.driftPhase * 0.5) * w * 0.025;
      const py = (h - dh) * 0.5 + Math.cos(this.driftPhase * 0.4) * h * 0.025;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.filter = "blur(22px) saturate(135%)";
      ctx.drawImage(source, px, py, dw, dh);
      ctx.restore();
    };

    if (mix < 0.99) {
      drawCover(this.prevImg, 1 - mix);
    }
    drawCover(this.currImg, mix);

    // Readability dark gradient vignette
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.28)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0.48)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
