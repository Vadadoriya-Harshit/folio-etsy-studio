import test from "node:test";
import assert from "node:assert/strict";
import { tilt } from "../lib/straighten.js";

// Pendant: round body with a small bail on top, rotated by `deg` (canvas convention).
function pendant(deg, w = 200, h = 200) {
  const mask = new Uint8Array(w * h);
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  let l = w, r = 0, t = h, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - 100, dy = y - 100;
    // inverse-rotate into the upright pendant
    const u = dx * c + dy * s, v = -dx * s + dy * c;
    const body = (u * u) / 3600 + ((v - 10) * (v - 10)) / 4900 <= 1;
    const bail = Math.abs(u) < 8 && v > -78 && v < -50;
    if (body || bail) { mask[y * w + x] = 1; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  }
  return { mask, left: l, right: r, top: t, bottom: b, width: r - l + 1, height: b - t + 1 };
}

test("a tilted pendant is turned back by about the same angle", () => {
  for (const deg of [-12, 7, 15]) {
    const found = tilt(pendant(deg), 200, 200);
    assert.ok(found, "found for " + deg);
    // canvas rotate(angle) must undo the tilt, so it has the opposite sign
    assert.ok(Math.abs(found.degrees + deg) < 2, `${deg} -> ${found.degrees}`);
  }
});

test("an upright pendant is left alone", () => {
  assert.equal(tilt(pendant(0), 200, 200), null);
  assert.equal(tilt(pendant(0.8), 200, 200), null);
});

test("a shape that is not symmetric is not turned", () => {
  const w = 200, h = 200, mask = new Uint8Array(w * h);
  for (let y = 40; y < 160; y++) for (let x = 30; x < 30 + (y - 30); x++) if (x < 190) mask[y * w + x] = 1;
  const shape = { mask, left: 30, right: 189, top: 40, bottom: 159 };
  assert.equal(tilt(shape, w, h), null);
});
