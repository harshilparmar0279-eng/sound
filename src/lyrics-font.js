export function resolveLyricsFontStack(fontName) {
  const f = (fontName || "Inter").trim();
  if (!f || f === "System") {
    return '"Segoe UI Variable", "Segoe UI", "Nirmala UI", sans-serif';
  }
  if (f === "JetBrains Mono" || f === "Cascadia Mono") {
    return `"${f}", "Cascadia Mono", "Consolas", monospace`;
  }
  if (f === "Georgia" || f === "Playfair Display") {
    return `"${f}", Georgia, serif`;
  }
  return `"${f}", "Segoe UI Variable", "Segoe UI", "Nirmala UI", sans-serif`;
}

export function getLyricsTextScale(config) {
  const raw = Number(config?.lyrics_text_size ?? 100);
  return Math.min(1.6, Math.max(0.6, Number.isFinite(raw) ? raw / 100 : 1));
}
