import test from "node:test";
import assert from "node:assert/strict";
import { findGlints, project } from "../lib/showcase.js";

function image(w, h, paint) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = paint(x, y); d.set([r, g, b, 255], 4 * (y * w + x)); }
  return d;
}
test("glints sit on bright facets, and a plain white photo has none", () => {
  assert.equal(findGlints(image(200, 200, () => [255, 255, 255]), 200, 200).length, 0);
  const stone = image(200, 200, (x, y) => (Math.hypot(x - 100, y - 100) < 40 ? ((x === 90 && y === 92) || (x === 118 && y === 110) ? [255, 255, 255] : [120, 130, 150]) : [255, 255, 255]));
  const g = findGlints(stone, 200, 200);
  assert.equal(g.length, 2);
  assert.ok(g.every((p) => p.x > .3 && p.x < .7 && p.y > .3 && p.y < .7));
});
test("the card faces the camera at yaw 0 and the far side gets smaller when turned", () => {
  const rect = { w: 800, h: 800, cx: 540, cy: 540 };
  const flat = project(.5, -.5, rect, 0, 1);
  assert.ok(Math.abs(flat.x - 940) < 1e-6 && Math.abs(flat.scale - 1) < 1e-9);
  const turned = project(.5, -.5, rect, .3, 1), near = project(-.5, -.5, rect, .3, 1);
  assert.ok(turned.scale < 1 && near.scale > 1);
});

import { lightMask } from "../lib/showcase.js";
test("light mask: plain backdrop gets no light, the bright piece gets it", () => {
  const w = 40, h = 40, data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([20, 20, 20, 255], 4 * i);
  for (let y = 15; y < 25; y++) for (let x = 15; x < 25; x++) data.set([235, 200, 90, 255], 4 * (y * w + x));
  const m = lightMask(data, w, h);
  assert.equal(m.plain, true);
  assert.ok(m.data[4 * (2 * w + 2) + 3] < 8, "backdrop stays dark");
  assert.ok(m.data[4 * (20 * w + 20) + 3] > 200, "piece catches light");
});
