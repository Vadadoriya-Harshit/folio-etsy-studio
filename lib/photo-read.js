import { outline } from "./jewellery-profile";
import { inspectRing } from "./ring-fit";
import { detectHoop } from "./hoop";
import { signature } from "./spin-plan";
import { assess } from "./spin-quality";
import { tilt } from "./straighten";

// Measures one photo: ring check, cut-out, quality, hoop and signature.
export function readPhoto(bitmap, tolerance) {
  const probe = document.createElement("canvas");
  probe.width = 320;
  probe.height = Math.min(640, Math.max(1, Math.round(320 * bitmap.height / bitmap.width)));
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, 320, probe.height);
  const measurement = inspectRing(ctx.getImageData(0, 0, 320, probe.height).data, 320, probe.height);
  const out = { measurement, shape: undefined, quality: undefined, hoop: false, sig: undefined, found: null, scale: 1 };
  try {
    const scale = 320 / Math.max(bitmap.width, bitmap.height);
    probe.width = Math.max(1, Math.round(bitmap.width * scale));
    probe.height = Math.max(1, Math.round(bitmap.height * scale));
    ctx.drawImage(bitmap, 0, 0, probe.width, probe.height);
    const pixels = ctx.getImageData(0, 0, probe.width, probe.height).data;
    const size = { width: bitmap.width, height: bitmap.height };
    try {
      const found = outline(pixels, probe.width, probe.height, tolerance);
      let on = 0;
      for (let y = found.top; y <= found.bottom; y++)
        for (let x = found.left; x <= found.right; x++) on += found.mask[y * probe.width + x];
      out.shape = { category: measurement ? "ring" : found.category, width: found.width, height: found.height, coverage: found.coverage, fill: on / Math.max(1, found.width * found.height) };
      out.quality = assess(pixels, probe.width, probe.height, found, size);
      out.hoop = !!detectHoop(found, probe.width, probe.height);
      out.sig = signature({ ...found, stride: probe.width });
      out.found = found;
      out.scale = scale;
      out.w = probe.width;
      out.h = probe.height;
    } catch (e) {
      out.quality = assess(pixels, probe.width, probe.height, null, size);
    }
  } catch { /* On-hand or lifestyle photos can still be used in other modes. */ }
  return out;
}

// Turns the photo by the measured roll. The corners that open up take the
// colour of the photo's own border, so nothing new is drawn into the piece.
export async function turnPhoto(bitmap, t, scale) {
  const c = document.createElement("canvas");
  c.width = bitmap.width; c.height = bitmap.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  const edge = [];
  const take = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; edge.push(d); };
  const step = Math.max(1, Math.floor(Math.max(c.width, c.height) / 40));
  for (let x = 0; x < c.width; x += step) { take(x, 0); take(x, c.height - 1); }
  for (let y = 0; y < c.height; y += step) { take(0, y); take(c.width - 1, y); }
  const mid = (i) => edge.map((d) => d[i]).sort((a, b) => a - b)[edge.length >> 1];
  const fill = `rgb(${mid(0)},${mid(1)},${mid(2)})`;
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.translate(t.cx / scale, t.cy / scale);
  ctx.rotate(t.angle);
  ctx.translate(-t.cx / scale, -t.cy / scale);
  ctx.drawImage(bitmap, 0, 0);
  ctx.restore();
  return c;
}

export { tilt };
