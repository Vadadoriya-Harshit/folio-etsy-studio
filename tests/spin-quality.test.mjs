import test from "node:test";
import assert from "node:assert/strict";
import { assess, accuracy } from "../lib/spin-quality.js";

function scene(w, h, { bg = 255, noise = 0, obj = [200, 160, 70], box = [0.3, 0.2, 0.7, 0.8] } = {}) {
  const data = new Uint8ClampedArray(w * h * 4), mask = new Uint8Array(w * h);
  const [l, t, r, b] = [box[0] * w, box[1] * h, box[2] * w, box[3] * h];
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, inside = x >= l && x <= r && y >= t && y <= b;
    const n = noise ? (rnd() - 0.5) * noise : 0;
    const v = inside ? obj : [bg + n, bg + n, bg + n];
    data[4 * i] = v[0]; data[4 * i + 1] = v[1]; data[4 * i + 2] = v[2]; data[4 * i + 3] = 255;
    mask[i] = inside ? 1 : 0;
  }
  const shape = { mask, left: Math.round(l), right: Math.round(r), top: Math.round(t), bottom: Math.round(b), coverage: mask.reduce((a, v) => a + v, 0) / mask.length, category: "pendant" };
  return { data, shape };
}

test("clean photo on plain white scores good", () => {
  const { data, shape } = scene(200, 200);
  const r = assess(data, 200, 200, shape, { width: 1600, height: 1600 });
  assert.equal(r.level, "good");
  assert.equal(r.tips.length, 0);
});

test("small, busy-background photo is flagged with plain tips", () => {
  const { data, shape } = scene(200, 200, { noise: 140 });
  const r = assess(data, 200, 200, shape, { width: 400, height: 400 });
  assert.notEqual(r.level, "good");
  assert.ok(r.tips.some((t) => /background/i.test(t)));
  assert.ok(r.tips.some((t) => /small/i.test(t)));
});

test("cropped piece and missing outline are reported", () => {
  const cropped = scene(200, 200, { box: [0, 0.2, 0.7, 0.8] });
  assert.ok(assess(cropped.data, 200, 200, cropped.shape, { width: 1500, height: 1500 }).tips.some((t) => /edge|cropped/i.test(t)));
  const none = assess(cropped.data, 200, 200, null, { width: 1500, height: 1500 });
  assert.ok(none.score <= 60 && none.tips.some((t) => /outline/i.test(t)));
});

test("accuracy statement never claims photographed hidden sides", () => {
  assert.equal(accuracy({ photos: 1 }).back, "Estimated, plain metal");
  assert.equal(accuracy({ photos: 2, hasBack: true }).back, "Photographed");
  assert.equal(accuracy({ photos: 12, fullTurn: true }).sides, "Photographed");
});
