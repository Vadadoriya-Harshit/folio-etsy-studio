// Finds how far a photo is rolled (tilted in its own plane) by looking for the
// angle at which the cut-out becomes mirror-symmetric. Only a plain in-plane
// rotation is corrected: no pixels are invented, the photo is just turned.
const G = 72;

function points(mask, w, h, box) {
  const out = [];
  const bw = box.right - box.left + 1, bh = box.bottom - box.top + 1;
  const step = Math.max(1, Math.floor(Math.max(bw, bh) / 90));
  let sx = 0, sy = 0;
  for (let y = box.top; y <= box.bottom; y += step)
    for (let x = box.left; x <= box.right; x += step)
      if (mask[y * w + x]) { out.push(x, y); sx += x; sy += y; }
  const n = out.length / 2;
  if (n < 60) return null;
  const cx = sx / n, cy = sy / n;
  const r = Math.max(bw, bh) / 2 || 1;
  for (let i = 0; i < out.length; i += 2) { out[i] = (out[i] - cx) / r; out[i + 1] = (out[i + 1] - cy) / r; }
  return { pts: out, cx, cy };
}

// Mirror overlap (0..1) of the points after turning them by `a` radians.
function symmetry(pts, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const grid = new Uint8Array(G * G), mirror = new Uint8Array(G * G);
  const cell = (v) => Math.min(G - 1, Math.max(0, Math.floor((v * .5 + .5) * G)));
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i] * c - pts[i + 1] * s, y = pts[i] * s + pts[i + 1] * c;
    grid[cell(y) * G + cell(x)] = 1;
    mirror[cell(y) * G + cell(-x)] = 1;
  }
  let both = 0, either = 0;
  for (let i = 0; i < grid.length; i++) { both += grid[i] & mirror[i]; either += grid[i] | mirror[i]; }
  return either ? both / either : 0;
}

// Returns {angle (radians, for canvas rotate), cx, cy, gain, score} or null.
export function tilt(shape, w, h, { max = 20, minDeg = 1.5 } = {}) {
  if (!shape?.mask) return null;
  const set = points(shape.mask, w, h, shape);
  if (!set) return null;
  const base = symmetry(set.pts, 0);
  let best = 0, bestScore = base;
  const limit = max * Math.PI / 180;
  for (let a = -limit; a <= limit + 1e-9; a += Math.PI / 180) {
    const v = symmetry(set.pts, a);
    if (v > bestScore) { bestScore = v; best = a; }
  }
  for (let a = best - .5 * Math.PI / 180; a <= best + .5 * Math.PI / 180 + 1e-9; a += .25 * Math.PI / 180) {
    const v = symmetry(set.pts, a);
    if (v > bestScore) { bestScore = v; best = a; }
  }
  const deg = Math.abs(best) * 180 / Math.PI;
  // Only trust it when the piece really is symmetric and turning clearly helps.
  if (deg < minDeg || bestScore < .72 || bestScore - base < .04) return null;
  return { angle: best, cx: set.cx, cy: set.cy, gain: bestScore - base, score: bestScore, degrees: best * 180 / Math.PI };
}
