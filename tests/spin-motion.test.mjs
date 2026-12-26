import test from "node:test";
import assert from "node:assert/strict";
import { motionAt } from "../lib/spin-motion.js";

test("partial views reverse at the last angle without bridging the gap", () => {
  assert.equal(motionAt("sweep", 4, 0.5).a, 3);
  for (const t of [0.1, 0.28, 0.4]) {
    const x = motionAt("sweep", 4, t), y = motionAt("sweep", 4, 1-t);
    assert.equal(x.a, y.a);
    assert.ok(Math.abs(x.mix - y.mix) < 1e-8);
  }
});

test("loop blends across the seam and original mode preserves the real views", () => {
  assert.deepEqual(motionAt("loop", 4, 0.875), { a: 3, b: 0, mix: 0.5 });
  assert.equal(motionAt("original", 4, 0.875).mix, 0);
  assert.equal(motionAt("model", 1, 1).angle, 0);
  assert.equal(motionAt("model", 1, 0.5).angle, Math.PI);
});
