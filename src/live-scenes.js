export const LIVE_SCENES = [
  { id: "light-wall", name: "Light Wall", tooltip: "" },
  {
    id: "orb",
    name: "Orb",
    tooltip: "A sculpture of light that opens on the beat",
  },
  { id: "wire-sea", name: "Wire Sea", tooltip: "" },
  { id: "daydream", name: "Daydream", tooltip: "" },
  { id: "fairy-walls", name: "Fairy Walls", tooltip: "" },
  { id: "silk", name: "Silk", tooltip: "" },
  { id: "aurora", name: "Aurora", tooltip: "" },
  { id: "soho", name: "Soho", tooltip: "" },
  { id: "hyperdance", name: "Hyperdance", tooltip: "" },
  { id: "tide", name: "Tide", tooltip: "" },
  { id: "neon-city", name: "Neon City", tooltip: "" },
  { id: "monet", name: "Monet", tooltip: "" },
  { id: "black-hole", name: "Black Hole", tooltip: "" },
  { id: "mountain", name: "Mountain", tooltip: "" },
  { id: "rain-glass", name: "Rain Glass", tooltip: "" },
  { id: "fireflies", name: "Fireflies", tooltip: "" },
  { id: "sakura-night", name: "Sakura Night", tooltip: "" },
  { id: "neon-alley", name: "Neon Alley", tooltip: "" },
  { id: "ink-blooms", name: "Ink Blooms", tooltip: "" },
];

export function renderLiveSceneFrame(ctx, w, h, sceneId, t, fft = { bass: 0, mid: 0, high: 0 }) {
  const bass = Math.min(1, Math.max(0, fft.bass || 0));
  const mid = Math.min(1, Math.max(0, fft.mid || 0));
  const high = Math.min(1, Math.max(0, fft.high || 0));
  const pulse = 0.22 + bass * 0.78;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  switch (sceneId) {
    case "light-wall": {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#05070d");
      bg.addColorStop(0.65, "#070c18");
      bg.addColorStop(1, "#020307");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const boxS = Math.min(w, h) * (0.42 + bass * 0.05);
      const bx = (w - boxS) / 2;
      const by = h * 0.14;

      const glow = ctx.createRadialGradient(w / 2, by + boxS / 2, boxS * 0.1, w / 2, by + boxS / 2, boxS * 1.4);
      glow.addColorStop(0, `rgba(190, 215, 255, ${0.32 + bass * 0.35})`);
      glow.addColorStop(1, "rgba(10, 20, 45, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const panelGrad = ctx.createLinearGradient(bx, by, bx + boxS, by + boxS);
      panelGrad.addColorStop(0, `rgba(220, 230, 245, ${0.7 + pulse * 0.28})`);
      panelGrad.addColorStop(0.5, `rgba(175, 192, 218, ${0.65 + mid * 0.3})`);
      panelGrad.addColorStop(1, `rgba(230, 238, 250, ${0.75 + high * 0.25})`);
      ctx.fillStyle = panelGrad;
      ctx.fillRect(bx, by, boxS, boxS);

      // Subtle marble wave lines inside panel
      ctx.strokeStyle = "rgba(80, 95, 120, 0.28)";
      ctx.lineWidth = Math.max(1, boxS * 0.012);
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        for (let x = 0; x <= boxS; x += 8) {
          const yOff = by + (boxS * (i + 1)) / 7 + Math.sin(x * 0.04 + t * 1.4 + i) * (4 + bass * 8);
          if (x === 0) ctx.moveTo(bx + x, yOff);
          else ctx.lineTo(bx + x, yOff);
        }
        ctx.stroke();
      }

      // Floor reflection
      const refY = by + boxS + h * 0.03;
      const refGrad = ctx.createLinearGradient(0, refY, 0, h);
      refGrad.addColorStop(0, `rgba(180, 200, 235, ${0.38 + bass * 0.28})`);
      refGrad.addColorStop(1, "rgba(5, 8, 15, 0)");
      ctx.fillStyle = refGrad;
      ctx.fillRect(bx, refY, boxS, h - refY);

      // Silhouette figure
      ctx.fillStyle = "#030509";
      const figH = boxS * 0.48;
      const figX = bx - boxS * 0.14;
      const figY = by + boxS - figH * 0.72;
      ctx.beginPath();
      ctx.arc(figX, figY, figH * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(figX - figH * 0.09, figY + figH * 0.11, figH * 0.18, figH * 0.62);
      break;
    }

    case "orb": {
      ctx.fillStyle = "#030305";
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * (0.29 + bass * 0.09);

      const aura = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, baseR * 1.6);
      aura.addColorStop(0, `rgba(255,255,255,${0.08 + bass * 0.16})`);
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `rgba(235, 240, 250, ${0.32 + mid * 0.42})`;
      ctx.lineWidth = Math.max(0.7, Math.min(w, h) * 0.0025);
      const rings = 14;
      for (let r = 0; r < rings; r++) {
        const phase = (r / rings) * Math.PI * 2;
        ctx.beginPath();
        const steps = 48;
        for (let s = 0; s <= steps; s++) {
          const a = (s / steps) * Math.PI * 2;
          const noise =
            Math.sin(a * 3 + t * 1.4 + phase) * (baseR * (0.14 + bass * 0.18)) +
            Math.cos(a * 5 - t * 1.1 + r) * (baseR * (0.08 + high * 0.12));
          const rad = baseR * (0.65 + (r / rings) * 0.45) + noise;
          const x = cx + Math.cos(a) * rad;
          const y = cy + Math.sin(a) * rad * 0.92;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      break;
    }

    case "wire-sea": {
      ctx.fillStyle = "#06030d";
      ctx.fillRect(0, 0, w, h);
      const horizon = h * 0.38;
      const rows = 14;
      const cols = 24;
      ctx.lineWidth = Math.max(0.8, w * 0.0016);

      for (let r = 0; r < rows; r++) {
        const depth = r / (rows - 1);
        const yBase = horizon + Math.pow(depth, 1.35) * (h - horizon);
        const hue = 270 - depth * 90;
        ctx.strokeStyle = `hsla(${hue}, 88%, ${52 + bass * 18}%, ${0.35 + depth * 0.55})`;
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
          const nx = c / cols;
          const px = w * 0.5 + (nx - 0.5) * w * (0.7 + depth * 0.65);
          const wave = Math.sin(nx * 10 + t * 2.2 + r * 0.6) * (4 + bass * 16) * depth;
          const py = yBase + wave;
          if (c === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Wireframe sailboat
      const bx = w * 0.5 + Math.sin(t * 0.7) * w * 0.04;
      const by = h * 0.56 + Math.sin(t * 2.2) * (3 + bass * 8);
      const s = Math.min(w, h) * 0.16;
      ctx.strokeStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.moveTo(bx - s * 0.8, by);
      ctx.lineTo(bx + s * 0.8, by);
      ctx.lineTo(bx + s * 0.45, by + s * 0.35);
      ctx.lineTo(bx - s * 0.45, by + s * 0.35);
      ctx.closePath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx, by - s * 1.25);
      ctx.lineTo(bx - s * 0.65, by - s * 0.15);
      ctx.lineTo(bx, by - s * 0.15);
      ctx.stroke();
      break;
    }

    case "daydream": {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#d99ea8");
      bg.addColorStop(0.5, "#b7a7d6");
      bg.addColorStop(1, "#98b8dc");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
      ctx.lineWidth = Math.max(0.8, h * 0.004);
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        const y0 = (i / 11) * h;
        for (let x = 0; x <= w; x += Math.max(8, w / 28)) {
          const y = y0 + Math.sin(x * 0.015 + t * 1.3 + i * 0.8) * (8 + bass * 22);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      const cx = w / 2;
      const cy = h * 0.44;
      const r = Math.min(w, h) * (0.19 + bass * 0.04);
      const orb = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
      orb.addColorStop(0, "#ffffff");
      orb.addColorStop(0.5, "#8ef1ff");
      orb.addColorStop(1, "#d88aff");
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case "fairy-walls": {
      ctx.fillStyle = "#030714";
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      for (let i = 0; i < 9; i++) {
        const rad = Math.min(w, h) * (0.12 + i * 0.08 + bass * 0.04);
        ctx.strokeStyle = `rgba(96, 165, 250, ${0.42 - i * 0.035 + mid * 0.2})`;
        ctx.lineWidth = Math.max(1.5, h * 0.015);
        ctx.beginPath();
        ctx.arc(cx, cy, rad, t * 0.6 + i * 0.7, t * 0.6 + i * 0.7 + Math.PI * 1.35);
        ctx.stroke();
      }
      // Floating glowing orb/figure center
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.min(w, h) * 0.2);
      g.addColorStop(0, "rgba(191, 219, 254, 0.9)");
      g.addColorStop(1, "rgba(37, 99, 235, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case "silk": {
      ctx.fillStyle = "#0a0a0c";
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = Math.max(1, h * 0.006);
      for (let i = 0; i < 20; i++) {
        const y0 = (i / 19) * h;
        ctx.strokeStyle = `rgba(228, 228, 231, ${0.15 + (i % 3) * 0.14 + high * 0.25})`;
        ctx.beginPath();
        for (let x = 0; x <= w; x += Math.max(6, w / 34)) {
          const y =
            y0 +
            Math.sin(x * 0.018 + t * 1.1 + i * 0.35) * (10 + bass * 22) +
            Math.cos(x * 0.03 - t * 0.7) * 5;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }

    case "aurora": {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#020612");
      bg.addColorStop(0.55, "#051923");
      bg.addColorStop(1, "#040812");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      for (let c = 0; c < 4; c++) {
        const g = ctx.createLinearGradient(0, h * 0.05, 0, h * 0.58);
        g.addColorStop(0, "rgba(16, 185, 129, 0)");
        g.addColorStop(0.5, `rgba(${c % 2 ? "52, 211, 153" : "56, 189, 248"}, ${0.32 + bass * 0.35})`);
        g.addColorStop(1, "rgba(16, 185, 129, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.58);
        for (let x = 0; x <= w; x += Math.max(10, w / 24)) {
          const y = h * 0.22 + Math.sin(x * 0.012 + t * 0.9 + c * 1.4) * (h * (0.08 + mid * 0.1));
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h * 0.58);
        ctx.closePath();
        ctx.fill();
      }

      // Rippling ocean floor
      ctx.strokeStyle = "rgba(167, 243, 208, 0.26)";
      ctx.lineWidth = Math.max(0.8, h * 0.004);
      for (let r = 0; r < 8; r++) {
        const ry = h * (0.62 + r * 0.05);
        ctx.beginPath();
        for (let x = 0; x <= w; x += Math.max(8, w / 24)) {
          const y = ry + Math.sin(x * 0.03 + t * 2 + r) * (2 + bass * 5);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }

    case "soho": {
      ctx.fillStyle = "#12090d";
      ctx.fillRect(0, 0, w, h);
      const lights = [
        [0.2, 0.35, "#f59e0b"],
        [0.45, 0.55, "#fb7185"],
        [0.72, 0.3, "#f97316"],
        [0.32, 0.72, "#eab308"],
        [0.82, 0.68, "#ec4899"],
        [0.58, 0.25, "#fbbf24"],
      ];
      lights.forEach(([lx, ly, col], idx) => {
        const cx = w * lx + Math.sin(t * 0.6 + idx) * w * 0.03;
        const cy = h * ly + Math.cos(t * 0.5 + idx) * h * 0.03;
        const rad = Math.min(w, h) * (0.14 + (idx % 2 ? bass : mid) * 0.1);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        g.addColorStop(0, col);
        g.addColorStop(1, "rgba(18, 9, 13, 0)");
        ctx.globalAlpha = 0.45 + pulse * 0.35;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      break;
    }

    case "hyperdance": {
      ctx.fillStyle = "#05060c";
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h * 0.46;
      const rays = 24;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + t * 0.35;
        const len = Math.max(w, h) * (0.5 + (i % 3 === 0 ? bass : high) * 0.45);
        ctx.strokeStyle = i % 2 === 0 ? `rgba(226, 232, 240, ${0.22 + bass * 0.5})` : `rgba(96, 165, 250, ${0.18 + mid * 0.45})`;
        ctx.lineWidth = Math.max(1, (i % 3 === 0 ? 2.5 : 1.2) * (w / 400));
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * len * 0.08, cy + Math.sin(a) * len * 0.08);
        ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.stroke();
      }
      break;
    }

    case "tide": {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#051923");
      bg.addColorStop(1, "#020b12");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      for (let layer = 0; layer < 5; layer++) {
        const y0 = h * (0.35 + layer * 0.13);
        ctx.fillStyle = `rgba(${14 + layer * 10}, ${116 + layer * 18}, ${144 + layer * 15}, ${0.24 + bass * 0.25})`;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += Math.max(8, w / 26)) {
          const y = y0 + Math.sin(x * 0.014 + t * (1 + layer * 0.25) + layer) * (8 + bass * 18);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case "neon-city": {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#09051a");
      bg.addColorStop(1, "#03040a");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const towers = 12;
      const tw = w / towers;
      for (let i = 0; i < towers; i++) {
        const bh = h * (0.32 + ((i * 37) % 45) / 100 + (i % 3 === 0 ? bass * 0.12 : 0));
        const bx = i * tw + 2;
        const by = h - bh;
        ctx.fillStyle = "#0e1120";
        ctx.fillRect(bx, by, tw - 4, bh);
        ctx.fillStyle = i % 2 === 0 ? `rgba(236, 72, 153, ${0.45 + high * 0.5})` : `rgba(34, 211, 238, ${0.45 + mid * 0.5})`;
        ctx.fillRect(bx, by, tw - 4, 2.5);
        for (let wy = by + 8; wy < h - 8; wy += 9) {
          if ((wy + i) % 3 !== 0) {
            ctx.fillRect(bx + 4, wy, Math.max(2, tw - 12), 2);
          }
        }
      }
      break;
    }

    case "monet": {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#1e293b");
      bg.addColorStop(0.5, "#312e81");
      bg.addColorStop(1, "#134e4a");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const blobs = ["#f9a8d4", "#6ee7b7", "#93c5fd", "#c4b5fd"];
      for (let i = 0; i < 8; i++) {
        const bx = w * ((0.15 + i * 0.11 + Math.sin(t * 0.4 + i) * 0.05) % 1);
        const by = h * (0.25 + (i % 3) * 0.24 + Math.cos(t * 0.5 + i) * 0.05);
        const rx = w * (0.09 + bass * 0.04);
        const ry = h * (0.04 + mid * 0.02);
        ctx.fillStyle = blobs[i % blobs.length];
        ctx.globalAlpha = 0.28 + pulse * 0.25;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }

    case "black-hole": {
      ctx.fillStyle = "#030306";
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) * 0.18;

      const disk = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 2.9);
      disk.addColorStop(0, "rgba(0,0,0,1)");
      disk.addColorStop(0.28, `rgba(251, 146, 60, ${0.7 + bass * 0.3})`);
      disk.addColorStop(0.5, `rgba(249, 115, 22, ${0.35 + mid * 0.3})`);
      disk.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = disk;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `rgba(253, 186, 116, ${0.55 + high * 0.4})`;
      ctx.lineWidth = Math.max(2, r * 0.12);
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * (2.3 + bass * 0.25), r * 0.42, -0.06, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case "mountain": {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, `rgb(${15 + bass * 20}, ${23 + mid * 25}, ${42 + high * 35})`);
      sky.addColorStop(0.65, "#334155");
      sky.addColorStop(1, "#0f172a");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const peaks = [
        { y: 0.56, col: "#1e293b", amp: 0.16 },
        { y: 0.68, col: "#0f172a", amp: 0.12 },
        { y: 0.8, col: "#050811", amp: 0.08 },
      ];
      peaks.forEach((p, idx) => {
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += Math.max(12, w / 16)) {
          const n = Math.sin(x * 0.015 + idx * 2.1) * h * p.amp + Math.cos(x * 0.03 + idx) * h * 0.04;
          ctx.lineTo(x, h * p.y - Math.abs(n));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      });
      break;
    }

    case "rain-glass": {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#090d16");
      bg.addColorStop(1, "#140b1c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Bokeh city glow behind glass
      const spots = [
        [0.25, 0.45, "#06b6d4"],
        [0.65, 0.5, "#ec4899"],
        [0.48, 0.6, "#f59e0b"],
      ];
      spots.forEach(([sx, sy, col]) => {
        const g = ctx.createRadialGradient(w * sx, h * sy, 0, w * sx, h * sy, Math.min(w, h) * 0.28);
        g.addColorStop(0, col);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.22 + bass * 0.22;
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      ctx.globalAlpha = 1;

      // Rain streaks
      ctx.strokeStyle = `rgba(226, 232, 240, ${0.32 + high * 0.35})`;
      ctx.lineWidth = Math.max(1, w * 0.002);
      for (let i = 0; i < 24; i++) {
        const rx = ((i * 73) % 100) / 100 * w;
        const ry = (((t * (0.28 + (i % 5) * 0.07) + i * 0.17) % 1.2) - 0.1) * h;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 2, ry + h * 0.07);
        ctx.stroke();
      }
      break;
    }

    case "fireflies": {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#041117");
      bg.addColorStop(1, "#071a12");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 26; i++) {
        const fx = w * (0.08 + ((i * 31) % 84) / 100) + Math.sin(t * 0.8 + i) * 14;
        const fy = h * (0.15 + ((i * 47) % 72) / 100) + Math.cos(t * 0.7 + i * 1.3) * 10;
        const glowR = Math.min(w, h) * (0.025 + (i % 3 === 0 ? bass : high) * 0.035);
        const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, glowR);
        g.addColorStop(0, "rgba(217, 249, 157, 0.95)");
        g.addColorStop(1, "rgba(132, 204, 22, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx, fy, glowR, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case "sakura-night": {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#150a1e");
      bg.addColorStop(1, "#2a122e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const canopy = ctx.createRadialGradient(w / 2, h * 0.25, 0, w / 2, h * 0.25, Math.max(w, h) * 0.55);
      canopy.addColorStop(0, `rgba(244, 114, 182, ${0.32 + bass * 0.24})`);
      canopy.addColorStop(1, "rgba(21, 10, 30, 0)");
      ctx.fillStyle = canopy;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 24; i++) {
        const px = ((i * 53 + t * 28) % (w + 20)) - 10;
        const py = ((i * 37 + t * 24) % (h + 20)) - 10;
        ctx.fillStyle = `rgba(251, 207, 232, ${0.55 + high * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(px, py, Math.max(2, w * 0.008), Math.max(1.2, h * 0.006), t + i, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case "neon-alley": {
      ctx.fillStyle = "#080614";
      ctx.fillRect(0, 0, w, h);

      const signs = [
        [0.14, 0.22, 0.08, 0.38, "#ec4899"],
        [0.78, 0.18, 0.09, 0.42, "#22d3ee"],
        [0.28, 0.28, 0.05, 0.28, "#a855f7"],
        [0.66, 0.25, 0.05, 0.3, "#f43f5e"],
      ];
      signs.forEach(([sx, sy, sw, sh, col]) => {
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.45 + bass * 0.45;
        ctx.fillRect(w * sx, h * sy, w * sw, h * sh);
        // Wet floor reflection
        ctx.globalAlpha = 0.16 + mid * 0.22;
        ctx.fillRect(w * sx, h * 0.68, w * sw, h * 0.32);
      });
      ctx.globalAlpha = 1;
      break;
    }

    case "ink-blooms":
    default: {
      ctx.fillStyle = "#040407";
      ctx.fillRect(0, 0, w, h);
      const clouds = [
        [0.42, 0.48, "#6366f1"],
        [0.58, 0.45, "#06b6d4"],
        [0.5, 0.56, "#a855f7"],
      ];
      clouds.forEach(([cxp, cyp, col], idx) => {
        const cx = w * cxp + Math.sin(t * 0.9 + idx * 2) * w * 0.08;
        const cy = h * cyp + Math.cos(t * 0.7 + idx) * h * 0.08;
        const r = Math.min(w, h) * (0.24 + (idx === 0 ? bass : mid) * 0.16);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, col);
        g.addColorStop(1, "rgba(4,4,7,0)");
        ctx.globalAlpha = 0.42 + pulse * 0.35;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      break;
    }
  }

  ctx.restore();
}
