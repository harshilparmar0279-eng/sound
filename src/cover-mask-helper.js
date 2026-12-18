// Cached album artwork masker (+15% saturation, +10% contrast) for Cover Inside Words.
// Allocates zero heavy filters per frame; boosts colors once per track change.

function createSamplePreviewArtwork() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  if (!g) return c;

  const base = g.createLinearGradient(0, 0, 512, 512);
  base.addColorStop(0, "#3b0764");
  base.addColorStop(0.38, "#db2777");
  base.addColorStop(0.72, "#f97316");
  base.addColorStop(1, "#0284c7");
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);

  const orb1 = g.createRadialGradient(140, 160, 16, 140, 160, 230);
  orb1.addColorStop(0, "#fde047");
  orb1.addColorStop(0.5, "rgba(244, 63, 94, 0.7)");
  orb1.addColorStop(1, "rgba(244, 63, 94, 0)");
  g.fillStyle = orb1;
  g.fillRect(0, 0, 512, 512);

  const orb2 = g.createRadialGradient(380, 340, 20, 380, 340, 240);
  orb2.addColorStop(0, "#38bdf8");
  orb2.addColorStop(0.55, "rgba(139, 92, 246, 0.75)");
  orb2.addColorStop(1, "rgba(139, 92, 246, 0)");
  g.fillStyle = orb2;
  g.fillRect(0, 0, 512, 512);

  return c;
}

export class CoverMaskCache {
  constructor(isPreview = false) {
    this.isPreview = isPreview;
    this.lastSrcKey = "__init__";
    this.boostedCanvas = null;
    this.sampleArtwork = isPreview ? createSamplePreviewArtwork() : null;
    this.maskCanvas = document.createElement("canvas");
  }

  update(thumbnailUrl) {
    const key = thumbnailUrl || "";
    if (key === this.lastSrcKey) return;
    this.lastSrcKey = key;

    if (!thumbnailUrl) {
      this.boostedCanvas = null;
      return;
    }

    const src = thumbnailUrl.startsWith("data:")
      ? thumbnailUrl
      : `data:image/png;base64,${thumbnailUrl}`;
    const img = new Image();
    img.onload = () => {
      if (this.lastSrcKey !== key) return;
      const iw = img.naturalWidth || img.width || 256;
      const ih = img.naturalHeight || img.height || 256;
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(iw, ih));
      const tw = Math.max(64, Math.round(iw * scale));
      const th = Math.max(64, Math.round(ih * scale));

      const buf = document.createElement("canvas");
      buf.width = tw;
      buf.height = th;
      const bctx = buf.getContext("2d");
      if (!bctx) return;
      // Punchy +15% saturation and +10% contrast baked once per track
      bctx.filter = "saturate(115%) contrast(110%)";
      bctx.drawImage(img, 0, 0, tw, th);
      this.boostedCanvas = buf;
    };
    img.src = src;
  }

  getSource(thumbnailUrl) {
    this.update(thumbnailUrl);
    if (this.boostedCanvas) return this.boostedCanvas;
    if (this.isPreview) return this.sampleArtwork;
    return null;
  }

  prepareMaskCanvas(targetW, targetH, dpr) {
    if (this.maskCanvas.width !== targetW || this.maskCanvas.height !== targetH) {
      this.maskCanvas.width = targetW;
      this.maskCanvas.height = targetH;
    }
    const mctx = this.maskCanvas.getContext("2d");
    if (!mctx) return null;
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.globalCompositeOperation = "source-over";
    mctx.clearRect(0, 0, targetW / dpr, targetH / dpr);
    return mctx;
  }

  // Masks solid white/alpha letters cleanly with viewport-anchored drifting album art
  applyAlbumCoverMask(mctx, sourceImg, w, h, nowMs) {
    const sw = sourceImg.width || 512;
    const sh = sourceImg.height || 512;
    const t = (nowMs || 0) * 0.00028;

    // 1.16x cover-fit + gentle slow ambient zoom & pan so letters frame a living window
    const zoom = 1.16 + 0.035 * Math.sin(t * 0.85);
    const scale = Math.max(w / sw, h / sh) * zoom;
    const dw = sw * scale;
    const dh = sh * scale;
    const panX = Math.sin(t * 0.65) * w * 0.035;
    const panY = Math.cos(t * 0.5) * h * 0.035;
    const dx = (w - dw) * 0.5 + panX;
    const dy = (h - dh) * 0.5 + panY;

    mctx.save();
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.globalCompositeOperation = "source-in";
    const mw = this.maskCanvas.width;
    const mh = this.maskCanvas.height;
    const scaleDpr = mw / Math.max(1, w);
    mctx.drawImage(sourceImg, dx * scaleDpr, dy * scaleDpr, dw * scaleDpr, dh * scaleDpr);
    mctx.restore();
  }
}
