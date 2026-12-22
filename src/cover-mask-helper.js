import { invoke } from "@tauri-apps/api/core";

// Cached high-resolution album artwork masker (+16% saturation, +10% contrast) for Cover Inside Words.
// Upgrades low-res Windows SMTC thumbnails automatically to HD 1200x1200 official cover art when available.

const isTauri = Boolean(window.__TAURI_INTERNALS__);

function createSamplePreviewArtwork() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext("2d");
  if (!g) return c;

  const base = g.createLinearGradient(0, 0, 1024, 1024);
  base.addColorStop(0, "#3b0764");
  base.addColorStop(0.38, "#db2777");
  base.addColorStop(0.72, "#f97316");
  base.addColorStop(1, "#0284c7");
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 1024);

  const orb1 = g.createRadialGradient(280, 320, 32, 280, 320, 460);
  orb1.addColorStop(0, "#fde047");
  orb1.addColorStop(0.5, "rgba(244, 63, 94, 0.7)");
  orb1.addColorStop(1, "rgba(244, 63, 94, 0)");
  g.fillStyle = orb1;
  g.fillRect(0, 0, 1024, 1024);

  const orb2 = g.createRadialGradient(760, 680, 40, 760, 680, 480);
  orb2.addColorStop(0, "#38bdf8");
  orb2.addColorStop(0.55, "rgba(139, 92, 246, 0.75)");
  orb2.addColorStop(1, "rgba(139, 92, 246, 0)");
  g.fillStyle = orb2;
  g.fillRect(0, 0, 1024, 1024);

  return c;
}

function bakeHighQualityCanvas(img) {
  const iw = img.naturalWidth || img.width || 512;
  const ih = img.naturalHeight || img.height || 512;
  const maxSrc = Math.max(iw, ih);
  const maxDim = 1600;

  let tw = iw;
  let th = ih;
  if (maxSrc > maxDim) {
    const downScale = maxDim / maxSrc;
    tw = Math.round(iw * downScale);
    th = Math.round(ih * downScale);
  } else if (maxSrc < 900) {
    // High-quality 2-step upscale for small SMTC thumbnails while HD poster fetches
    const upScale = Math.min(2.4, 1024 / Math.max(1, maxSrc));
    tw = Math.round(iw * upScale);
    th = Math.round(ih * upScale);
  }

  const buf = document.createElement("canvas");
  buf.width = Math.max(64, tw);
  buf.height = Math.max(64, th);
  const bctx = buf.getContext("2d");
  if (!bctx) return null;

  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = "high";
  bctx.filter = "saturate(116%) contrast(110%)";
  bctx.drawImage(img, 0, 0, buf.width, buf.height);
  return buf;
}

export class CoverMaskCache {
  constructor(isPreview = false) {
    this.isPreview = isPreview;
    this.lastSrcKey = "__init__";
    this.lastTrackKey = "";
    this.boostedCanvas = null;
    this.hdBoostedCanvas = null;
    this.sampleArtwork = isPreview ? createSamplePreviewArtwork() : null;
    this.maskCanvas = document.createElement("canvas");
  }

  maybeUpgradeToHdArtwork(trackTitle, trackArtist) {
    const title = String(trackTitle || "").trim();
    const artist = String(trackArtist || "").trim();
    if (!title || !isTauri) return;

    const tKey = `${title}||${artist}`;
    if (tKey === this.lastTrackKey) return;
    this.lastTrackKey = tKey;
    this.hdBoostedCanvas = null;

    invoke("fetch_hd_artwork", { trackName: title, artistName: artist })
      .then((hdDataUrl) => {
        if (!hdDataUrl || this.lastTrackKey !== tKey) return;
        const hdImg = new Image();
        hdImg.onload = () => {
          if (this.lastTrackKey !== tKey) return;
          const baked = bakeHighQualityCanvas(hdImg);
          if (baked) this.hdBoostedCanvas = baked;
        };
        hdImg.src = hdDataUrl;
      })
      .catch(() => {});
  }

  update(thumbnailUrl, trackTitle = "", trackArtist = "") {
    if (trackTitle) {
      this.maybeUpgradeToHdArtwork(trackTitle, trackArtist);
    } else if (this.lastTrackKey) {
      this.lastTrackKey = "";
      this.hdBoostedCanvas = null;
    }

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
      const baked = bakeHighQualityCanvas(img);
      if (baked) this.boostedCanvas = baked;
    };
    img.src = src;
  }

  getSource(thumbnailUrl, trackTitle = "", trackArtist = "") {
    this.update(thumbnailUrl, trackTitle, trackArtist);
    if (this.hdBoostedCanvas) return this.hdBoostedCanvas;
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

  // Masks solid white/alpha letters cleanly with crisp high-res drifting album art
  applyAlbumCoverMask(mctx, sourceImg, w, h, nowMs) {
    const sw = sourceImg.width || 1024;
    const sh = sourceImg.height || 1024;
    const t = (nowMs || 0) * 0.00028;

    // Balanced 1.07x cover-fit + gentle slow ambient zoom & pan keeps poster sharp & recognizable
    const zoom = 1.07 + 0.025 * Math.sin(t * 0.85);
    const scale = Math.max(w / sw, h / sh) * zoom;
    const dw = sw * scale;
    const dh = sh * scale;
    const panX = Math.sin(t * 0.65) * w * 0.028;
    const panY = Math.cos(t * 0.5) * h * 0.028;
    const dx = (w - dw) * 0.5 + panX;
    const dy = (h - dh) * 0.5 + panY;

    mctx.save();
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.globalCompositeOperation = "source-in";
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = "high";
    const mw = this.maskCanvas.width;
    const mh = this.maskCanvas.height;
    const scaleDpr = mw / Math.max(1, w);
    mctx.drawImage(sourceImg, dx * scaleDpr, dy * scaleDpr, dw * scaleDpr, dh * scaleDpr);
    mctx.restore();
  }
}
