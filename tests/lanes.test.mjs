import test from "node:test";
import assert from "node:assert/strict";
import { createLanes } from "../lib/lanes.js";

// Folders of 10 MB. Each lane can move perLane MB/s, all lanes together at most cap MB/s.
function run({ perLane, cap, folders = 120, size = 10, fail = () => false }) {
  const lanes = createLanes();
  let now = 0, left = folders, sent = 0;
  const jobs = [];
  const seen = [];
  while ((left > 0 || jobs.length) && now < 1e7) {
    while (left > 0 && jobs.length < lanes.allowed) { jobs.push({ left: size, startedAt: now }); left--; }
    const share = Math.min(perLane, cap / jobs.length);
    now += 100;
    for (const j of [...jobs]) {
      j.left -= share * 0.1;
      if (j.left <= 0) {
        jobs.splice(jobs.indexOf(j), 1);
        sent++;
        lanes.finish({ size: size * 1e6, ok: !fail(sent), now, startedAt: j.startedAt });
        seen.push(lanes.allowed);
      }
    }
  }
  return { seen, seconds: now / 1000 };
}

test("a fast link gets more lanes, up to the limit", () => {
  const { seen } = run({ perLane: 1, cap: 100 });
  assert.equal(Math.max(...seen), 6);
  assert.ok(seen.at(-1) >= 5);
});
test("a link that is full at 4 lanes stops there", () => {
  const { seen } = run({ perLane: 1, cap: 4 });
  const late = seen.slice(-30);
  assert.ok(late.every((n) => n >= 4 && n <= 5), late.join());
  assert.ok(late.filter((n) => n === 4).length > late.length / 2);
});
test("a slow link stays at a few lanes", () => {
  const { seen } = run({ perLane: 1, cap: 2 });
  const late = seen.slice(-30);
  assert.ok(late.every((n) => n <= 4) && late.filter((n) => n <= 3).length > late.length * 0.7, late.join());
});
test("a failed or refused upload takes a lane away and holds the climb back", () => {
  const l = createLanes({ start: 4 });
  assert.equal(l.allowed, 4);
  l.finish({ ok: false });
  assert.equal(l.allowed, 3);
  for (let i = 0; i < 20; i++) l.finish({ size: 1e7, now: 1000 * (i + 1), startedAt: 1000 * i });
  assert.ok(l.allowed <= 3, "no climb while held");
  l.finish({ ok: false }); l.finish({ ok: false }); l.finish({ ok: false });
  assert.equal(l.allowed, 2, "never below the minimum");
});
test("more lanes really finish sooner on a fast link", () => {
  const adaptive = run({ perLane: 1, cap: 100 }).seconds;
  assert.ok(adaptive < 120 * 10 / 3 + 5, "faster than a fixed three lanes: " + adaptive);
});
