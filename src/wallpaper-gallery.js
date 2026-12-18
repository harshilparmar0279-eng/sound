function svgWallpaperDataUrl(svgBody) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice">${svgBody}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const GALLERY_WALLPAPERS = [
  {
    id: "midnight-indigo",
    name: "Midnight Indigo",
    url: svgWallpaperDataUrl(`
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#050816"/>
          <stop offset="50%" stop-color="#1e1b4b"/>
          <stop offset="100%" stop-color="#090d1f"/>
        </linearGradient>
        <radialGradient id="r" cx="65%" cy="38%" r="55%">
          <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#050816" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="675" fill="url(#g)"/>
      <rect width="1200" height="675" fill="url(#r)"/>
    `),
  },
  {
    id: "warm-amber-dusk",
    name: "Warm Dusk",
    url: svgWallpaperDataUrl(`
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1c0d14"/>
          <stop offset="50%" stop-color="#4c1d24"/>
          <stop offset="100%" stop-color="#0f0a12"/>
        </linearGradient>
        <radialGradient id="r" cx="35%" cy="42%" r="52%">
          <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.52"/>
          <stop offset="100%" stop-color="#1c0d14" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="675" fill="url(#g)"/>
      <rect width="1200" height="675" fill="url(#r)"/>
    `),
  },
  {
    id: "emerald-mist",
    name: "Emerald Mist",
    url: svgWallpaperDataUrl(`
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#031317"/>
          <stop offset="55%" stop-color="#064e3b"/>
          <stop offset="100%" stop-color="#02080a"/>
        </linearGradient>
        <radialGradient id="r" cx="55%" cy="35%" r="50%">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#031317" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="675" fill="url(#g)"/>
      <rect width="1200" height="675" fill="url(#r)"/>
    `),
  },
  {
    id: "obsidian-silk",
    name: "Obsidian Silk",
    url: svgWallpaperDataUrl(`
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#09090b"/>
          <stop offset="50%" stop-color="#27272a"/>
          <stop offset="100%" stop-color="#09090b"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="675" fill="url(#g)"/>
      <path d="M0 420 Q340 280 650 400 T1200 320 L1200 675 L0 675 Z" fill="rgba(255,255,255,0.06)"/>
      <path d="M0 480 Q400 340 720 460 T1200 380 L1200 675 L0 675 Z" fill="rgba(255,255,255,0.04)"/>
    `),
  },
  {
    id: "violet-bloom",
    name: "Violet Bloom",
    url: svgWallpaperDataUrl(`
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f0720"/>
          <stop offset="100%" stop-color="#1e1b4b"/>
        </linearGradient>
        <radialGradient id="r" cx="50%" cy="48%" r="48%">
          <stop offset="0%" stop-color="#c084fc" stop-opacity="0.58"/>
          <stop offset="100%" stop-color="#0f0720" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="675" fill="url(#g)"/>
      <rect width="1200" height="675" fill="url(#r)"/>
    `),
  },
  {
    id: "alpine-twilight",
    name: "Alpine Twilight",
    url: svgWallpaperDataUrl(`
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0c192c"/>
          <stop offset="60%" stop-color="#334155"/>
          <stop offset="100%" stop-color="#090d16"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="675" fill="url(#g)"/>
      <path d="M0 500 L260 320 L480 460 L780 280 L1020 440 L1200 340 L1200 675 L0 675 Z" fill="#111827"/>
      <path d="M0 540 L340 390 L610 510 L920 370 L1200 490 L1200 675 L0 675 Z" fill="#070b12"/>
    `),
  },
];

export function getGalleryWallpaperUrl(id) {
  return GALLERY_WALLPAPERS.find((w) => w.id === id)?.url || null;
}
