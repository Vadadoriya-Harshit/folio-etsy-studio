// One periodic timeline for the live player and the fixed-frame-rate encoder.
export function motionAt(mode, count, phase) {
  const t = phase - Math.floor(phase);
  if (mode === "model") return { a: 0, b: 0, angle: t * 2 * Math.PI, mix: 0 };
  const x = mode === "sweep"
    ? (count - 1) * (1 - Math.cos(t * 2 * Math.PI)) / 2
    : count * t;
  const a = Math.min(count - 1, Math.floor(x));
  const f = x - a;
  return { a, b: (a + 1) % count, mix: mode === "original" ? 0 : f * f * (3 - 2 * f) };
}

function layer(size) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas.getContext("2d");
}

// Build an orthographic relief from a white-background photograph. Keep the
// source untouched, and use a soft matte so the outline includes open holes.
function relief(image, size) {
  const face = layer(size), edge = layer(size);
  face.drawImage(image, 0, 0, size, size);
  const pixels = face.getImageData(0, 0, size, size);
  let left = size, right = 0, top = size, bottom = 0;
  for (let i = 0; i < pixels.data.length; i += 4) {
    const p = pixels.data;
    const contrast = 255 - Math.min(p[i], p[i+1], p[i+2]);
    p[i+3] = Math.max(0, Math.min(255, (contrast - 7) * 12));
    if (p[i+3] < 128) continue;
    const x = (i / 4) % size, y = Math.floor(i / 4 / size);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right <= left || bottom <= top) throw Error("matte");
  face.putImageData(pixels, 0, 0);
  // A binary side mask prevents repeated translucent pixels building a halo.
  for (let i = 3; i < pixels.data.length; i += 4) {
    pixels.data[i] = pixels.data[i] >= 128 ? 255 : 0;
  }
  edge.putImageData(pixels, 0, 0);
  edge.globalCompositeOperation = "source-atop";
  const light = edge.createLinearGradient(0, top, 0, bottom);
  light.addColorStop(0, "#fff7");
  light.addColorStop(0.4, "#14121b88");
  light.addColorStop(0.65, "#fff4");
  light.addColorStop(1, "#15141d99");
  edge.fillStyle = light;
  edge.fillRect(0, 0, size, size);
  return { face: face.canvas, edge: edge.canvas, cx: (left + right)/2, cy: (top + bottom)/2,
    scale: size * 0.82 / Math.max(right-left+1, bottom-top+1) };
}

function turn(ctx, model, angle, depth) {
  const side = ctx.canvas.width;
  const { face, edge, scale, cx, cy } = model;
  const cosine = Math.cos(angle);
  const width = Math.max(1 / side, Math.abs(cosine));
  const offset = side * depth / 200 * Math.sin(angle) * (cosine < 0 ? -1 : 1);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, side, side);
  ctx.save();
  ctx.translate(side/2, side * 0.47);
  ctx.fillStyle = "#18142812";
  ctx.beginPath();
  ctx.ellipse(0, side * 0.432, side * (0.05 + width * 0.26), side * 0.012, 0, 0, 2*Math.PI);
  ctx.fill();
  // Project successive layers along the rotated depth axis, far to near.
  const steps = Math.ceil(Math.abs(offset) * 2 / (1 + width * 3));
  const horizontal = scale * width * (cosine < 0 ? -1 : 1);
  ctx.scale(horizontal, scale);
  for (let k = 0; k < steps; k++) {
    ctx.drawImage(edge, (2*k/steps-1)*offset/horizontal-cx, -cy);
  }
  ctx.drawImage(face, offset/horizontal-cx, -cy);
  ctx.restore();
  ctx.font = "500 " + Math.round(side * 0.026) + "px sans-serif";
  ctx.fillStyle = "#534e60";
  ctx.textAlign = "center";
  ctx.fillText("Simulated 3D view", side/2, side * 0.965);
}

// Two source canvases suffice even for long sequences. Reuse the adjacent view.
export function renderer(canvas, frames, mode, depth, load) {
  const ctx = canvas.getContext("2d"), size = canvas.width;
  const cache = new Map();
  let model;
  return async phase => {
    const point = motionAt(mode, frames.length, phase);
    const { a, b, mix } = point;
    for (const key of cache.keys()) if (key !== a && key !== b) cache.delete(key);
    for (const key of mix ? [a,b] : [a]) {
      if (cache.has(key)) continue;
      const image = layer(size).canvas;
      await load(image, frames[key]);
      cache.set(key, image);
    }
    if (mode === "model") {
      model ??= relief(cache.get(0), size);
      turn(ctx, model, point.angle, depth);
    } else {
      ctx.drawImage(cache.get(a), 0, 0);
      if (mix) {
        ctx.globalAlpha = mix;
        ctx.drawImage(cache.get(b), 0, 0);
        ctx.globalAlpha = 1;
      }
    }
    return mix > 0.5 ? b : a;
  };
}
