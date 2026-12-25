import test from "node:test";
import assert from "node:assert/strict";
import { riskFix, manage } from "../lib/manage.js";
import { shape, momentum } from "../lib/trending.js";

test("riskFix removes claims and risky tags and says what changed", () => {
  const r = riskFix({ title: "Handmade genuine moissanite ring", description: "Best seller, 100% natural look.", tags: ["pandora ring", "moissanite ring", "x".repeat(25)] });
  assert.equal(r.title, "moissanite ring");
  assert.ok(!/genuine|100%|best seller/i.test(r.title + r.description));
  assert.deepEqual(r.tags, ["moissanite ring"]);
  assert.ok(r.changes.length >= 3);
});
test("update refuses risky wording unless overridden and checks shop ownership", async () => {
  process.env.ETSY_KEY = "k"; process.env.ETSY_SECRET = "s";
  const base = { op: "update", id: "55", title: "Oval moissanite ring", description: "A plain silver ring with an oval stone set in a simple band.", tags: ["oval ring"], confirm: true };
  await assert.rejects(manage("a", { id: "1" }, {}, { ...base, title: "Tiffany style ring" }), /Risky/);
  const fetchOther = async () => ({ ok: true, status: 200, json: async () => ({ shop_id: 999 }) });
  const real = globalThis.fetch; globalThis.fetch = fetchOther;
  try { await assert.rejects(manage("a", { id: "1" }, {}, base), /not in your shop/); } finally { globalThis.fetch = real; }
});
test("update sends only title, description and tags to the owned listing", async () => {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ shop_id: 1 }) });
  try {
    const out = await manage("a", { id: "1" }, {}, { op: "update", id: "55", title: "Oval moissanite ring", description: "A plain silver ring with an oval stone set in a simple band.", tags: ["oval ring", "silver ring"], confirm: true }, async (url, o) => { calls.push([url, o]); return { ok: true, status: 200 }; });
    assert.equal(out.saved, "55");
  } finally { globalThis.fetch = real; }
  assert.match(calls[0][0], /shops\/1\/listings\/55$/);
  assert.equal(calls[0][1].method, "PATCH");
  assert.deepEqual([...calls[0][1].body.keys()].sort(), ["description", "tags", "title"]);
  assert.equal(calls[0][1].body.get("tags"), "oval ring,silver ring");
});
test("trending ranks new listings by favourites and views per day and drops old ones", () => {
  const now = 2_000_000_000, mk = (id, days, v, f) => ({ listing_id: id, title: "t" + id, views: v, num_favorers: f, original_creation_timestamp: now - days * 86400, tags: ["a ring"] });
  const s = shape([mk(1, 10, 100, 5), mk(2, 5, 400, 30), mk(3, 300, 9999, 999)], now);
  assert.deepEqual(s.items.map((i) => i.id), ["2", "1"]);
  assert.ok(momentum(mk(2, 5, 400, 30), now) > momentum(mk(1, 10, 100, 5), now));
});

import sharp from "sharp";
import { addPhotos, prepare } from "../lib/photos.js";
test("photos: needs the own-photo confirmation and respects the 10 photo limit", async () => {
  process.env.ETSY_KEY = "k"; process.env.ETSY_SECRET = "s";
  const png = await sharp({ create: { width: 1200, height: 1000, channels: 3, background: "#ccc" } }).png().toBuffer();
  const file = new File([png], "a.png", { type: "image/png" });
  await assert.rejects(addPhotos("a", { id: "1" }, {}, "55", [file], false), /yours/);
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => ({ ok: true, status: 200, json: async () => (String(u).endsWith("/images") ? { results: Array.from({ length: 10 }, (_, i) => ({ listing_image_id: i })) } : { shop_id: 1 }) });
  try { await assert.rejects(addPhotos("a", { id: "1" }, {}, "55", [file], true), /allows 10 photos/); } finally { globalThis.fetch = real; }
});
test("photos: re-encodes to a JPEG without camera metadata and warns on small pictures", async () => {
  const jpg = await sharp({ create: { width: 600, height: 500, channels: 3, background: "#eee" } }).withExif({ IFD0: { Copyright: "x" } }).jpeg().toBuffer();
  const p = await prepare(new File([jpg], "a.jpg", { type: "image/jpeg" }));
  const meta = await sharp(p.bytes).metadata();
  assert.equal(meta.format, "jpeg");
  assert.ok(!meta.exif);
  assert.ok(p.warnings.some((w) => /small photo/.test(w)));
});

import { fillImages } from "../lib/trending.js";
test("trending fills missing photos by listing ID, then one by one", async () => {
  process.env.ETSY_KEY = "k"; process.env.ETSY_SECRET = "s";
  const urls = [];
  const f = async (u) => {
    urls.push(u);
    if (u.includes("/batch")) return { ok: true, json: async () => ({ results: [{ listing_id: 1, images: [{ url_570xN: "https://i/1.jpg" }] }] }) };
    return { ok: true, json: async () => ({ results: [{ url_570xN: "https://i/2.jpg" }] }) };
  };
  const items = [{ id: "1", thumb: "" }, { id: "2", thumb: "" }, { id: "3", thumb: "keep" }];
  await fillImages({}, items, f);
  assert.equal(items[0].thumb, "https://i/1.jpg");
  assert.equal(items[1].thumb, "https://i/2.jpg");
  assert.equal(items[2].thumb, "keep");
  assert.ok(urls[0].includes("listing_ids=1,2"));
});
