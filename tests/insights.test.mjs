import test from "node:test";
import assert from "node:assert/strict";
import { grade, analyse } from "../lib/insights.js";

const now = 2_000_000_000;
const good = {
  listing_id: 1, title: "x".repeat(100), description: "d".repeat(400),
  tags: Array.from({ length: 13 }, (_, i) => "tag" + i), images: Array.from({ length: 9 }, () => ({})),
  views: 120, num_favorers: 9, original_creation_timestamp: now - 90 * 86400, last_modified_timestamp: now - 5 * 86400,
};
test("a complete listing scores 100 with no issues", () => {
  const g = grade(good, now);
  assert.equal(g.score, 100);
  assert.equal(g.issues.length, 0);
});
test("missing tags, photos and short title lose points with plain reasons", () => {
  const g = grade({ ...good, tags: ["a"], images: [{}], title: "Ring" }, now);
  assert.ok(g.score < 50);
  assert.deepEqual(g.issues.map((i) => i.key).sort(), ["photos", "tags", "title"]);
});
test("views without favourites and unseen listings are flagged", () => {
  assert.equal(grade({ ...good, views: 80, num_favorers: 0 }, now).signals[0].key, "nofav");
  assert.equal(grade({ ...good, views: 3 }, now).signals[0].key, "unseen");
  assert.equal(grade({ ...good, views: 3, original_creation_timestamp: now - 2 * 86400 }, now).signals.length, 0);
});
test("analyse ranks suggestions by how many listings and how much they lose", () => {
  const a = analyse([good, { ...good, listing_id: 2, images: [] }, { ...good, listing_id: 3, images: [{}] }], now);
  assert.equal(a.totals.listings, 3);
  assert.equal(a.suggestions[0].key, "photos");
  assert.equal(a.suggestions[0].count, 2);
  assert.equal(a.bands.strong, 1);
});
test("empty shop does not divide by zero", () => {
  const a = analyse([], now);
  assert.equal(a.totals.score, 0);
  assert.equal(a.suggestions.length, 0);
});
