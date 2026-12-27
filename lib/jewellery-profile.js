// Dimensions are relative visual estimates. No product specifications are inferred.
export const profiles = {
  ring: { label: "Ring", depth: 14, tip: "Use a straight view through the band, with the opening visible." },
  earrings: { label: "Earrings", depth: 8, tip: "Place the pair upright, side by side with space between them." },
  necklace: { label: "Necklace", depth: 4, tip: "Lay out the entire chain in a U shape on a contrasting background." },
  bracelet: { label: "Bracelet", depth: 11, tip: "Photograph the loop from above. Keep the clasp visible." },
  pendant: { label: "Pendant", depth: 10, tip: "Show the face straight on, including the hanging loop." }
};

const names = [
  ["earrings", /earrings?|jhumk[ai]s?|studs?/], ["bracelet", /bracelets?|bangles?|cuffs?/],
  ["necklace", /necklaces?|chains?|chokers?/], ["pendant", /pendants?|lockets?/], ["ring", /rings?|bands?/]
];

export function profileFromName(name) {
  const tokens = name.toLowerCase().split(/[^a-z]+/);
  return names.find(([, pattern]) => tokens.some(token => token.match(pattern)?.[0] === token))?.[0];
}

// Segment by distance from the median background. Transparent PNGs use alpha.
// Retain holes and disconnected parts, including a second earring.
export function outline(data, w, h, tolerance = 24) {
  const channels = [[], [], [], []];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x && y && x < w - 1 && y < h - 1) continue;
    for (let c = 0; c < 4; c++) channels[c].push(data[4 * (y * w + x) + c]);
  }
  const bg = channels.map(a => a.sort((a, b) => a - b)[a.length >> 1]);
  const mask = new Uint8Array(w * h);
  let edge = 0;
  for (let i = 0; i < mask.length; i++) {
    const k = 4 * i;
    if (data[k + 3] < 100) continue;
    if (bg[3] >= 100 && Math.max(Math.abs(data[k] - bg[0]), Math.abs(data[k + 1] - bg[1]), Math.abs(data[k + 2] - bg[2])) <= tolerance) continue;
    mask[i] = 1;
    if (i % w === 0 || i % w === w - 1 || i < w || i >= w * (h - 1)) edge++;
  }
  if (edge > (w + h) * 0.1) throw Error("outline");
  const todo = new Int32Array(mask.length), seen = new Uint8Array(mask.length);
  const parts = [];
  let left = w, right = 0, top = h, bottom = 0, count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    let head = 0, end = 1, l = w, r = 0, t = h, b = 0;
    todo[0] = i; seen[i] = 1;
    while (head < end) {
      const j = todo[head++], x = j % w, y = Math.floor(j / w);
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
      for (const a of [j - w, j + w, x ? j - 1 : -1, x < w - 1 ? j + 1 : -1]) {
        if (mask[a] && !seen[a]) { todo[end++] = a; seen[a] = 1; }
      }
    }
    if (end < Math.max(5, w * h * 0.0002)) {
      for (let k = 0; k < end; k++) mask[todo[k]] = 0;
      continue;
    }
    parts.push({ l, r, t, b, size: end });
    left = Math.min(left, l); right = Math.max(right, r); top = Math.min(top, t); bottom = Math.max(bottom, b);
    count += end;
  }
  if (count < w * h * 0.003 || count > w * h * 0.83 || right - left < 4 || bottom - top < 4) throw Error("outline");
  const width = right - left + 1, height = bottom - top + 1;
  const [a, b] = parts.sort((x, y) => y.size - x.size);
  const pair = b && b.size > a.size * 0.46 && (b.l > a.r || a.l > b.r) && Math.abs(a.t - b.t) < height * 0.21;
  let gap = 0;
  for (let y = top + Math.floor(height * 0.29); y < top + height * 0.63; y++) {
    let x = left + Math.floor(width / 2);
    if (mask[y * w + x]) continue;
    let start = x, end = x;
    while (start > left && !mask[y * w + start]) start--;
    while (end < right && !mask[y * w + end]) end++;
    if (mask[y * w + start] && mask[y * w + end] && end - start > width * 0.34) gap++;
  }
  const loop = gap > height * 0.19;
  const category = pair ? "earrings" : loop ? (height > width * 1.18 ? "necklace" : width > height * 1.25 ? "bracelet" : "ring") : "pendant";
  return { mask, left, right, top, bottom, width, height, category, count, coverage: count / (w * h) };
}

// Border-connected flood fill keeps bright white diamonds, pearls and specular
// highlights safely intact inside the product, and retries looser tolerances
// when a real studio photo has soft background gradients or shadows.
export function smartOutline(data, w, h, tolerance = 24) {
  try {
    return outline(data, w, h, tolerance);
  } catch {
    // Fallback: flood-fill background outward from the borders only.
  }
  const channels = [[], [], [], []];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x && y && x < w - 1 && y < h - 1) continue;
    const k = 4 * (y * w + x);
    for (let c = 0; c < 4; c++) channels[c].push(data[k + c]);
  }
  const bg = channels.map(a => a.sort((x, y) => x - y)[a.length >> 1]);
  const tries = [tolerance, tolerance + 16, tolerance + 34, 68].filter((v, i, arr) => v >= 6 && arr.indexOf(v) === i);
  for (const tol of tries) {
    const isBg = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0, end = 0;
    const trySeed = i => {
      if (isBg[i]) return;
      const k = i * 4;
      const transparent = data[k + 3] < 100;
      const nearBg = bg[3] >= 100 && Math.max(Math.abs(data[k] - bg[0]), Math.abs(data[k + 1] - bg[1]), Math.abs(data[k + 2] - bg[2])) <= tol;
      if (!transparent && !nearBg) return;
      isBg[i] = 1;
      queue[end++] = i;
    };
    for (let x = 0; x < w; x++) { trySeed(x); trySeed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { trySeed(y * w); trySeed(y * w + w - 1); }
    while (head < end) {
      const j = queue[head++], x = j % w;
      if (j >= w) trySeed(j - w);
      if (j < w * (h - 1)) trySeed(j + w);
      if (x > 0) trySeed(j - 1);
      if (x < w - 1) trySeed(j + 1);
    }
    const mask = new Uint8Array(w * h);
    let left = w, right = 0, top = h, bottom = 0, count = 0;
    for (let i = 0; i < mask.length; i++) {
      if (isBg[i] || data[i * 4 + 3] < 100) continue;
      mask[i] = 1;
      const x = i % w, y = Math.floor(i / w);
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      count++;
    }
    const coverage = count / (w * h);
    if (coverage >= 0.008 && coverage <= 0.85 && right - left >= 8 && bottom - top >= 8) {
      const width = right - left + 1, height = bottom - top + 1;
      let gap = 0;
      for (let y = top + Math.floor(height * 0.29); y < top + height * 0.63; y++) {
        const x = left + Math.floor(width / 2);
        if (mask[y * w + x]) continue;
        let s = x, e = x;
        while (s > left && !mask[y * w + s]) s--;
        while (e < right && !mask[y * w + e]) e++;
        if (mask[y * w + s] && mask[y * w + e] && e - s > width * 0.34) gap++;
      }
      const loop = gap > height * 0.19;
      const category = loop ? (height > width * 1.18 ? "necklace" : width > height * 1.25 ? "bracelet" : "ring") : "pendant";
      return { mask, left, right, top, bottom, width, height, category, count, coverage };
    }
  }
  throw Error("outline");
}

export function suggest(frames) {
  const named = frames.map(f => profileFromName(f.file.name)).find(Boolean);
  const candidates = frames.filter(f => f.outline);
  const front = candidates.find(f => /(front|main|hero|cover)/i.test(f.file.name)) ||
    candidates.filter(f => !/(back|rear|side|profile)/i.test(f.file.name)).sort((a, b) => b.outline.coverage - a.outline.coverage)[0] || candidates[0];
  if (!front) return null;
  const back = candidates.find(f => f !== front && /(?:^|[^a-z])(back|rear)(?:[^a-z]|$)/i.test(f.file.name));
  const side = candidates.find(f => f !== front && f !== back && /(?:^|[^a-z])(side|profile)(?:[^a-z]|$)/i.test(f.file.name));
  const category = named || front.outline.category;
  const depth = side ? Math.max(2, Math.min(35, Math.round(100 * side.outline.width / Math.max(front.outline.height, front.outline.width)))) : profiles[category].depth;
  return { category, face: front.id, rear: back?.id || 0, thickness: depth };
}

// Chamfer distance gives each strand its own curved profile.
export function distanceField(mask, w, h) {
  const d = Float32Array.from(mask, x => x ? w + h : 0);
  for (let i = 0; i < d.length; i++) {
    if (!d[i]) continue;
    if (i < w || i % w === 0 || i % w === w - 1 || i >= w * (h - 1)) d[i] = 1;
    else d[i] = Math.min(d[i - 1] + 1, d[i - w] + 1, d[i - w - 1] + 1.414, d[i - w + 1] + 1.414);
  }
  for (let i = d.length - w - 2; i > w; i--) if (d[i] && i % w && i % w !== w - 1)
    d[i] = Math.min(d[i], 1 + d[i + 1], 1 + d[i + w], 1.414 + d[i + w - 1], 1.414 + d[i + w + 1]);
  return d;
}

// Compute a smooth normalized luminance + edge-detail relief map so stones, bezels
// and raised contours genuinely pop in 3D space instead of looking like a flat sticker.
export function buildReliefField(data, mask, w, h) {
  const raw = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    const k = i * 4;
    raw[i] = (0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2]) / 255;
  }
  // 2-pass box blur to keep sculpted relief silky-smooth without noisy speckles
  let src = raw, dst = new Float32Array(w * h);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!mask[i]) { dst[i] = 0; continue; }
        let sum = src[i] * 2, wt = 2;
        for (const o of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) {
          if (mask[o]) { sum += src[o]; wt++; }
        }
        dst[i] = sum / wt;
      }
    }
    const tmp = src; src = dst; dst = tmp;
  }
  return src;
}

export function profilePoint(category, x, y, d, depth, bend) {
  const round = Math.sqrt(Math.max(0, d * (2 - d)));
  switch (category) {
    case "ring": return [0, depth * round];
    case "bracelet": return [bend * 0.16 * (1 - x * x), depth * Math.sqrt(round)];
    case "earrings": return [bend * 0.13 * (Math.abs(x) - 0.45) + bend * 0.045 * y * y, depth * (0.25 + 0.75 * round)];
    case "necklace": return [bend * (0.29 * x * x - 0.075 * y), depth * round];
    case "pendant": return [0, depth * (0.62 + 0.38 * Math.min(1, d * 4))];
    default: throw Error("category");
  }
}
