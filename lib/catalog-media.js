// Studio backdrops, palette analysis, sparkle overlays and media helpers.

export const backdrops = [
  { id: "auto", label: "Auto Match", dark: false, stops: ["#e8ecf2", "#fffaf3", "#d7e2dc"], glow: "#ffffff", glint: "#ffd98c", swatch: "conic-gradient(from 140deg,#1a1f2c,#d4a853,#f7e7dc,#0e3b34,#1a1f2c)" },
  { id: "white", label: "Pure White", dark: false, stops: ["#ffffff", "#ffffff", "#f6f6f7"], glow: "#ffffff", glint: "#e5d3a8", swatch: "#ffffff" },
  { id: "pearl", label: "Studio Pearl", dark: false, stops: ["#eeecea", "#ffffff", "#e2dedb"], glow: "#ffffff", glint: "#edd7a2", swatch: "linear-gradient(180deg,#eeecea,#ffffff 65%,#e2dedb)" },
  { id: "ivory", label: "Warm Ivory", dark: false, stops: ["#f4e7d6", "#fffaf2", "#dfc9b1"], glow: "#fff9ec", glint: "#f7c768", swatch: "linear-gradient(180deg,#f4e7d6,#fffaf2 65%,#dfc9b1)" },
  { id: "blush", label: "Soft Blush", dark: false, stops: ["#f7e2e4", "#fff5f6", "#e6c7cb"], glow: "#fff2f4", glint: "#ffccd2", swatch: "linear-gradient(180deg,#f7e2e4,#fff5f6 65%,#e6c7cb)" },
  { id: "marble", label: "Gallery Marble", dark: false, stops: ["#e4e7ec", "#f8f9fb", "#d2d7e0"], glow: "#ffffff", glint: "#c8e0ff", swatch: "linear-gradient(145deg,#dfe3e9,#ffffff 55%,#cfd5de)" },
  { id: "slate", label: "Charcoal Studio", dark: true, stops: ["#161b25", "#3a4352", "#10151f"], glow: "#687893", glint: "#f0f4ff", swatch: "linear-gradient(180deg,#161b25,#3a4352 60%,#10151f)" },
  { id: "obsidian", label: "Obsidian Gold", dark: true, stops: ["#121110", "#2f2923", "#0b0a09"], glow: "#7a5e32", glint: "#ffd97d", swatch: "linear-gradient(180deg,#121110,#382d1f 58%,#0b0a09)" },
  { id: "midnight", label: "Velvet Midnight", dark: true, stops: ["#0d1526", "#233557", "#080d18"], glow: "#4c72b0", glint: "#b8dcff", swatch: "linear-gradient(180deg,#0d1526,#233557 60%,#080d18)" },
  { id: "emerald", label: "Royal Emerald", dark: true, stops: ["#0a231e", "#19473d", "#071814"], glow: "#3b8a74", glint: "#ffe199", swatch: "linear-gradient(180deg,#0a231e,#19473d 60%,#071814)" }
];

const backdropMap = Object.fromEntries(backdrops.map(b => [b.id, b]));
backdropMap.sand = backdropMap.ivory;

export function resolveStyle(style, palette) {
  if (!style || style === "auto") {
    return palette?.suggestedStyle || "obsidian";
  }
  return backdropMap[style] ? style : "pearl";
}

export function isDarkBackdrop(style, palette) {
  const id = resolveStyle(style, palette);
  return Boolean(backdropMap[id]?.dark);
}

// Keep enclosed highlights, stones and lettering. Only white pixels continuous
// with the outside border are eligible for optional background removal.
export function clearBorder(data, n) {
  const queue = new Uint32Array(n * n);
  const seen = new Uint8Array(n * n);
  let end = 0;
  function visit(i) {
    const k = i * 4;
    if (seen[i] || (data[k + 3] !== 0 && Math.min(data[k], data[k + 1], data[k + 2]) < 245)) return;
    seen[i] = 1;
    data[k + 3] = 0;
    queue[end++] = i;
  }
  for (let i = 0; i < n; i++) {
    visit(i); visit(n * (n - 1) + i); visit(i * n); visit(i * n + n - 1);
  }
  for (let p = 0; p < end; p++) {
    const i = queue[p];
    if (i % n) visit(i - 1);
    if (i % n < n - 1) visit(i + 1);
    if (i >= n) visit(i - n);
    if (i < n * (n - 1)) visit(i + n);
  }
}

export function fit(ctx, source) {
  const w = source.videoWidth || source.width, h = source.videoHeight || source.height;
  const n = ctx.canvas.width, scale = n / Math.max(w, h);
  ctx.clearRect(0, 0, n, n);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, (n - w * scale) / 2, (n - h * scale) / 2, w * scale, h * scale);
}

// Pure JS product palette analyzer: estimates product metal/gem mood and picks
// a flattering studio backdrop, edge metal tone and matching soundtrack.
export function analyzePalette(data, w, h) {
  // Estimate border color so we skip uniform studio background pixels.
  const bR = [], bG = [], bB = [], bA = [];
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (x > 2 && y > 2 && x < w - 3 && y < h - 3) continue;
      const k = 4 * (y * w + x);
      bR.push(data[k]); bG.push(data[k + 1]); bB.push(data[k + 2]); bA.push(data[k + 3]);
    }
  }
  const med = arr => arr.sort((a, b) => a - b)[arr.length >> 1] ?? 255;
  const bg = [med(bR), med(bG), med(bB), med(bA)];

  let rSum = 0, gSum = 0, bSum = 0, lumSum = 0, satSum = 0, count = 0;
  let warmHits = 0, roseHits = 0, coolHits = 0, greenHits = 0;
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const k = 4 * (y * w + x);
      if (data[k + 3] < 120) continue;
      if (bg[3] >= 120 && Math.max(Math.abs(data[k] - bg[0]), Math.abs(data[k + 1] - bg[1]), Math.abs(data[k + 2] - bg[2])) < 26) continue;
      const r = data[k], g = data[k + 1], b = data[k + 2];
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const sat = max ? (max - min) / max : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      rSum += r; gSum += g; bSum += b; lumSum += lum; satSum += sat; count++;
      if (sat > 0.18) {
        if (r > g && g >= b && (r - b) > 36) warmHits++;
        if (r > g + 16 && b >= g - 12 && (r - g) > 22) roseHits++;
        if (b > r + 14) coolHits++;
        if (g > r + 12 && g > b + 6) greenHits++;
      }
    }
  }

  if (count < 20) {
    return {
      tone: "gold",
      avgLum: 0.6,
      avgSat: 0.25,
      edgeColor: "#e8ce96",
      suggestedStyle: "obsidian",
      suggestedMusic: "luxury",
      label: "Warm Studio"
    };
  }

  const avgR = rSum / count, avgG = gSum / count, avgB = bSum / count;
  const avgLum = lumSum / count, avgSat = satSum / count;

  let tone = "silver", edgeColor = "#d9dee6", suggestedStyle = "midnight", suggestedMusic = "sparkle", label = "Silver / Diamond";
  if (greenHits > count * 0.16 && avgG > avgR) {
    tone = "vivid";
    edgeColor = "#e5cb94";
    suggestedStyle = "ivory";
    suggestedMusic = "luxury";
    label = "Emerald / Green";
  } else if (roseHits > count * 0.16 && roseHits >= warmHits * 0.72) {
    tone = "rose";
    edgeColor = "#e8b4aa";
    suggestedStyle = "blush";
    suggestedMusic = "royal";
    label = "Rose Gold";
  } else if (warmHits > count * 0.14 || (avgR - avgB > 22 && avgG >= avgB)) {
    tone = "gold";
    edgeColor = "#e8c87e";
    suggestedStyle = avgLum > 0.42 ? "obsidian" : "ivory";
    suggestedMusic = "luxury";
    label = "Warm Gold";
  } else if (coolHits > count * 0.18) {
    tone = "vivid";
    edgeColor = "#cfd8e8";
    suggestedStyle = avgLum > 0.45 ? "midnight" : "pearl";
    suggestedMusic = "sparkle";
    label = "Sapphire / Cool";
  } else if (avgLum < 0.34) {
    tone = "dark";
    edgeColor = "#c8b99e";
    suggestedStyle = "pearl";
    suggestedMusic = "modern";
    label = "Dark Statement";
  }

  return {
    tone,
    avgLum: Math.round(avgLum * 100) / 100,
    avgSat: Math.round(avgSat * 100) / 100,
    edgeColor,
    suggestedStyle,
    suggestedMusic,
    label
  };
}

// Deterministic seeded bokeh / sparkle particles shared identically by preview and export.
export function studioParticles(count = 24) {
  const out = [];
  let seed = 1337;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let i = 0; i < count; i++) {
    out.push({
      x: 0.08 + rand() * 0.84,
      y: 0.1 + rand() * 0.78,
      radius: 0.0028 + rand() * 0.009,
      speed: 1 + Math.floor(rand() * 2),
      offset: rand() * Math.PI * 2,
      driftX: (rand() - 0.5) * 0.04,
      driftY: 0.025 + rand() * 0.045,
      twinkle: rand() > 0.45
    });
  }
  return out;
}

const particlesCache = studioParticles(26);

export function backdrop(ctx, style, opts = {}) {
  const w = ctx.canvas.width, h = ctx.canvas.height || w;
  const resolved = resolveStyle(style, opts.palette);
  const spec = backdropMap[resolved] || backdropMap.pearl;

  if (resolved === "white") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    if (opts.spotlight) {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.58);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(1, "rgba(218,220,226,0.28)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    return;
  }

  // Base luxury vertical gradient
  const fill = ctx.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, spec.stops[0]);
  fill.addColorStop(0.58, spec.stops[1]);
  fill.addColorStop(1, spec.stops[2]);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);

  // Subtle studio radial spotlight behind product
  const phase = Number(opts.phase) || 0;
  const drift = Math.sin(phase * Math.PI * 2) * 0.03;
  const spotR = Math.max(w, h) * 0.52;
  const spot = ctx.createRadialGradient(w * (0.5 + drift), h * 0.44, 0, w * (0.5 + drift), h * 0.46, spotR);
  spot.addColorStop(0, spec.dark ? spec.glow + "55" : "#ffffffcc");
  spot.addColorStop(0.55, spec.dark ? spec.glow + "1a" : "#ffffff22");
  spot.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  // Soft studio marble veins hint
  if (resolved === "marble") {
    ctx.save();
    ctx.globalAlpha = 0.09;
    ctx.strokeStyle = "#8a96a8";
    ctx.lineWidth = Math.max(1, w * 0.004);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      const y0 = h * (0.18 + i * 0.21);
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(w * 0.28, y0 - h * 0.06, w * 0.62, y0 + h * 0.08, w, y0 - h * 0.02);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Optional illuminated studio turntable ring / horizon glow
  if (opts.pedestal) {
    ctx.save();
    const cy = h * 0.5 + Math.min(w, h) * 0.285;
    const rx = Math.min(w, h) * 0.34, ry = Math.min(w, h) * 0.072;
    const disc = ctx.createRadialGradient(w * 0.5, cy, 0, w * 0.5, cy, rx);
    disc.addColorStop(0, spec.dark ? spec.glow + "44" : "rgba(255,255,255,0.65)");
    disc.addColorStop(0.7, spec.dark ? spec.glint + "22" : "rgba(180,170,155,0.16)");
    disc.addColorStop(1, "rgba(0,0,0,0)");
    ctx.translate(w * 0.5, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, w * 0.0022);
    ctx.strokeStyle = spec.dark ? spec.glint + "58" : "rgba(165,148,125,0.34)";
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Tasteful studio edge vignette for depth
  if (opts.vignette !== false) {
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, spec.dark ? "rgba(0,0,0,0.46)" : "rgba(65,55,45,0.11)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}

// Foreground ambient shimmer, floating bokeh particles & diagonal studio light sweep.
export function drawStudioOverlay(ctx, phase, settings, palette) {
  const w = ctx.canvas.width, h = ctx.canvas.height || w;
  const amount = Math.max(0, Math.min(100, Number(settings.sparkle) || 0)) / 100;
  if (amount <= 0) return;

  const resolved = resolveStyle(settings.style, palette);
  const spec = backdropMap[resolved] || backdropMap.pearl;
  const theta = phase * Math.PI * 2;
  const unit = Math.min(w, h);

  ctx.save();
  // Soft diagonal glint sweep crossing the frame periodically
  const sweepPos = ((phase * 1.35) % 1.35) - 0.18;
  const sx = sweepPos * w;
  const sweep = ctx.createLinearGradient(sx - w * 0.22, 0, sx + w * 0.22, h);
  sweep.addColorStop(0, "rgba(255,255,255,0)");
  sweep.addColorStop(0.5, spec.dark ? `rgba(255,244,218,${0.09 * amount})` : `rgba(255,255,255,${0.22 * amount})`);
  sweep.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sweep;
  ctx.fillRect(0, 0, w, h);

  // Floating bokeh + crisp 4-point star sparkles
  ctx.globalCompositeOperation = spec.dark ? "screen" : "source-over";
  for (const p of particlesCache) {
    const px = ((p.x + Math.sin(theta * p.speed + p.offset) * p.driftX + 1) % 1) * w;
    const py = ((p.y - ((phase * p.speed + p.offset / (Math.PI * 2)) % 1) * p.driftY + 1) % 1) * h;
    const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(theta * 2 + p.offset * 1.7), 2);
    const alpha = (spec.dark ? 0.65 : 0.45) * amount * pulse;
    const r = p.radius * unit;
    if (alpha < 0.04) continue;

    if (p.twinkle) {
      // Crisp 4-point diamond star glint
      ctx.save();
      ctx.translate(px, py);
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.4, spec.glint);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
      ctx.fill();

      const arm = r * 3.1 * pulse;
      ctx.fillStyle = spec.dark ? "#fffdf5" : spec.glint;
      ctx.beginPath();
      ctx.moveTo(0, -arm);
      ctx.quadraticCurveTo(0, 0, arm, 0);
      ctx.quadraticCurveTo(0, 0, 0, arm);
      ctx.quadraticCurveTo(0, 0, -arm, 0);
      ctx.quadraticCurveTo(0, 0, 0, -arm);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = alpha * 0.55;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r * 2.4);
      g.addColorStop(0, spec.glint);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function waitFor(video, event, signal) {
  return new Promise((resolve, reject) => {
    const end = e => {
      clearTimeout(timer);
      video.removeEventListener(event, end);
      video.removeEventListener("error", end);
      signal.removeEventListener("abort", end);
      if (e?.type === event) resolve();
      else reject(Error("Cannot decode this video. Try H.264 MP4."));
    };
    const timer = setTimeout(end, 15000);
    video.addEventListener(event, end);
    video.addEventListener("error", end);
    signal.addEventListener("abort", end);
  });
}

export async function openClip(file, signal) {
  const video = document.createElement("video"), url = URL.createObjectURL(file);
  video.muted = true; video.playsInline = true; video.preload = "auto";
  function dispose() {
    video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url);
  }
  try {
    const ready = waitFor(video, "loadeddata", signal);
    video.src = url;
    await ready;
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 60) throw Error("Choose a video up to 60 seconds long.");
    return {
      dispose,
      async draw(ctx, phase, settings) {
        const t = video.duration * (settings.start + phase * (settings.end - settings.start)) / 100;
        if (Math.abs(video.currentTime - t) > 0.0001) {
          const seek = waitFor(video, "seeked", signal);
          video.currentTime = t;
          await seek;
        }
        fit(ctx, video);
      }
    };
  } catch (e) { dispose(); throw e; }
}
