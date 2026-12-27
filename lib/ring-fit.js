// Estimate proportions, never units or material identity. The face view has a
// tall coloured table and two shoulders. A profile has a thin strip above a hoop.
function range(values, fraction) {
  values.sort((a, b) => a - b);
  return [values[Math.floor(values.length * fraction)], values[Math.floor((values.length - 1) * (1 - fraction))]];
}

export function inspectRing(data, w, h) {
  const xs = [], ys = [], gold = [], lower = [], rgb = [[], [], []];
  let skin = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 150) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (r - g > 34 && g - b > 13) skin++;
    if (r > b + 36 && r >= g && g > b + 9 && r - g < 50 && r > 100) {
      if (y > h * 0.45 && y < h * 0.56) gold.push(x);
      if (y > h * 0.54 && y < h * 0.70) lower.push(x);
    }
    if (Math.max(g, b) - r > 32 && Math.min(g, b) > r - 18 && Math.max(g, b) > 71) {
      xs.push(x); ys.push(y);
      rgb[0].push(r); rgb[1].push(g); rgb[2].push(b);
    }
  }
  if (xs.length < w * h * 0.002 || skin > w * h * 0.25) return null;
  const [left, right] = range(xs, 0.005), [top, bottom] = range(ys, 0.005);
  const width = right - left + 1, height = bottom - top + 1;
  const fill = xs.length / (width * height);
  const color = rgb.map(channel => range(channel, 0.5)[0]);
  const cx = (left + right) / 2, cy = (top + bottom) / 2;
  if (width > height * 1.65 && lower.length > 100) {
    const histogram = new Uint16Array(w);
    lower.forEach(x => histogram[x]++);
    const [a, b] = range(lower.filter(x => histogram[x] > h * 0.03), 0.005);
    if (b - a > width * 1.25 && cy < h * 0.55) {
      // Median visible shank thickness on the two outer edges.
      const widths = [];
      for (let y = Math.round(h * 0.54); y < h * 0.7; y++) {
        for (const start of [a, b - Math.round((b - a) * 0.1)]) {
          let hits = 0;
          for (let x = Math.max(0, start - 5); x < Math.min(w, start + Math.round((b - a) * 0.14)); x++) {
            const i = 4 * (y * w + x);
            if (data[i] > data[i + 2] + 16 && data[i + 1] > data[i + 2] + 4) hits++;
          }
          if (hits > 2) widths.push(hits);
        }
      }
      return { kind: "side", ratio: width / (b - a), band: widths.length ? range(widths, 0.45)[0] / (b - a) : 0.09 };
    }
  }
  if (height < width * 1.12 || height > width * 2.3 || fill < 0.57 || gold.length < 80 || Math.abs(cx / w - 0.5) > 0.25) return null;
  const [a, b] = range(gold, 0.01);
  const span = b - a;
  if (span < width * 1.85 || span > width * 5) return null;
  return {
    kind: "front", color, x: cx / w, y: cy / h, w: width / w, h: height / h,
    aspect: height / width, ratio: width / span, score: fill - 1.7 * Math.abs(cx - (a + b) / 2) / span
  };
}

export function ringFit(frames) {
  const views = frames.map((frame, index) => ({ ...frame.measurement, index }));
  const front = views.filter(v => v.kind === "front").sort((a, b) => b.score - a.score)[0];
  const side = views.find(v => v.kind === "side");
  if (!front || !side || front.score < 0.6) return null;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const length = clamp(front.aspect * front.ratio * 0.72 + side.ratio * 0.28, 0.41, 0.71);
  return {
    front, side, length: 2.2 * length, width: 2.2 * length / front.aspect,
    shank: clamp(side.band, 0.073, 0.108)
  };
}

// Fallback fit for manual Cluster Ring 3D mode when only a single front photo
// or a different gemstone colour (ruby, sapphire, emerald, diamond) is uploaded.
export function ringFallbackFit(frames, selectedId = 0) {
  if (!frames?.length) return null;
  const matched = ringFit(frames);
  if (matched) return matched;
  const frontIdx = frames.findIndex(f => f.id === selectedId);
  const index = frontIdx >= 0 ? frontIdx : 0;
  const m = frames[index]?.measurement;
  if (m && m.kind === "front") {
    const length = Math.max(0.41, Math.min(0.71, m.aspect * m.ratio));
    return { front: { ...m, index }, side: null, length: 2.2 * length, width: 2.2 * length / m.aspect, shank: 0.09 };
  }
  return {
    front: { kind: "front", index, x: 0.5, y: 0.5, w: 0.34, h: 0.48, aspect: 1.42, ratio: 0.4, score: 0.7 },
    side: null,
    length: 1.24,
    width: 0.87,
    shank: 0.09
  };
}
