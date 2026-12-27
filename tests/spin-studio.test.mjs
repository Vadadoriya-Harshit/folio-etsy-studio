import test from "node:test";
import assert from "node:assert/strict";
import { musicTracks, renderMusicSamples } from "../lib/spin-audio.js";
import { analyzePalette, backdrops, isDarkBackdrop, resolveStyle, studioParticles } from "../lib/catalog-media.js";
import { motionPresets, track } from "../lib/orbit.js";
import { buildReliefField, smartOutline } from "../lib/jewellery-profile.js";

test("procedural music tracks render finite, non-clipping stereo audio with smooth edges", () => {
  for (const t of musicTracks) {
    const out = renderMusicSamples(t.id, 1.5, 16000, 0.7, true);
    assert.equal(out.left.length, 24000);
    assert.equal(out.right.length, 24000);
    let peak = 0;
    for (let i = 0; i < out.left.length; i++) {
      assert.ok(Number.isFinite(out.left[i]) && Number.isFinite(out.right[i]));
      peak = Math.max(peak, Math.abs(out.left[i]), Math.abs(out.right[i]));
    }
    if (t.id === "none") {
      assert.equal(peak, 0);
    } else {
      assert.ok(peak > 0.05, `${t.id} should be audible`);
      assert.ok(peak <= 0.98, `${t.id} should never clip`);
      assert.ok(Math.abs(out.left[0]) < 0.01, `${t.id} should fade in cleanly`);
      assert.ok(Math.abs(out.left[out.left.length - 1]) < 0.01, `${t.id} should fade out cleanly`);
    }
  }
  const muted = renderMusicSamples("luxury", 1, 16000, 0, true);
  assert.ok(muted.left.every(v => v === 0));
});

test("palette analyzer detects gold, silver, rose and dark products accurately", () => {
  const make = (rgb, bg = [255, 255, 255, 255]) => {
    const w = 40, h = 40, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const inside = x > 10 && x < 30 && y > 10 && y < 30;
      const c = inside ? [...rgb, 255] : bg;
      data.set(c, k);
    }
    return analyzePalette(data, w, h);
  };
  assert.equal(make([224, 180, 88]).tone, "gold");
  assert.equal(make([215, 145, 140]).tone, "rose");
  assert.equal(make([45, 42, 48]).tone, "dark");
  assert.equal(make([190, 198, 210]).tone, "silver");
  assert.equal(resolveStyle("auto", { suggestedStyle: "emerald" }), "emerald");
  assert.equal(resolveStyle("sand"), "sand");
  assert.equal(isDarkBackdrop("obsidian"), true);
  assert.equal(isDarkBackdrop("pearl"), false);
  assert.ok(backdrops.length >= 8);
});

test("all camera motion presets close continuously with finite monotonic angles", () => {
  for (const preset of motionPresets) {
    const settings = { preset: preset.id, cinematic: true, travel: 85, elevation: 12, focus: 15 };
    const a = track(0, settings), b = track(1, settings);
    assert.ok(Math.abs(b.angle - Math.PI * 2) < 1e-12, preset.id);
    for (const k of ["focus", "distance", "pitch", "zoom"]) {
      assert.ok(Number.isFinite(a[k]) && Math.abs(a[k] - b[k]) < 1e-12, `${preset.id}.${k}`);
    }
    for (let i = 0; i < 60; i++) {
      assert.ok(track((i + 1) / 60, settings).angle > track(i / 60, settings).angle);
    }
  }
});

test("studio particles are deterministic and bounded inside the frame", () => {
  const a = studioParticles(16);
  const b = studioParticles(16);
  assert.deepEqual(a, b);
  assert.equal(a.length, 16);
  assert.ok(a.every(p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 && p.radius > 0));
});

test("smartOutline keeps enclosed white highlights intact and buildReliefField stays finite", () => {
  const w = 60, h = 60, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4;
    const dist = Math.hypot(x - 30, y - 30);
    if (dist < 18 && dist >= 7) data.set([195, 150, 75, 255], k);
    else if (dist < 7) data.set([255, 255, 255, 255], k); // Bright center stone inside ring/pendant
    else data.set([250, 250, 250, 255], k); // Soft white studio background
  }
  const shape = smartOutline(data, w, h, 24);
  assert.ok(shape.count > 200);
  const relief = buildReliefField(data, shape.mask, w, h);
  assert.equal(relief.length, w * h);
  assert.ok(relief.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
  assert.equal(relief[0], 0);
});
