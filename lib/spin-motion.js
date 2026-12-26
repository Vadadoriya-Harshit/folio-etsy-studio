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

// Two source canvases suffice even for long sequences. Reuse the adjacent view.
export function renderer(canvas, frames, mode, depth, load) {
  const ctx = canvas.getContext("2d"), size = canvas.width;
  const cache = new Map();
  let model, disposed=false;
  const paint = async phase => {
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
      if (!model) {
        const { buildModel } = await import("./product-model");
        if (disposed) return 0;
        model = buildModel(cache.get(0), depth);
      }
      model.draw(ctx, point.angle);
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
  paint.dispose = () => { disposed=true; model?.dispose(); cache.clear(); };
  return paint;
}
