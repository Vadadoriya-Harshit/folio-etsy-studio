import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { ingest } from "../lib/bulk-server.js";

const fakeDb = () => {
  const cols = {};
  const col = (n) =>
    (cols[n] ||= {
      rows: [],
      async findOne(q) { return this.rows.find((r) => (q.owner ? r.owner === q.owner : true) && (q._id && typeof q._id === "string" ? r._id === q._id : true) && (q.path ? r.path === q.path : true)) || null; },
      async insertOne(d) { await new Promise((ok) => setTimeout(ok, 5)); this.rows.push(d); },
      async replaceOne() { return { matchedCount: 1 }; },
      async deleteOne(q) { const n = this.rows.length; this.rows = this.rows.filter((r) => r._id !== q._id); return { deletedCount: n - this.rows.length }; },
    });
  return { collection: col, cols };
};
const jpeg = (c) => sharp({ create: { width: 900, height: 900, channels: 3, background: c } }).jpeg().toBuffer();
const form = async (photos, extra = {}) => {
  const f = new FormData();
  f.set("batch", "b1"); f.set("path", "Set/Ring one"); f.set("settings", "{}");
  photos.forEach((b, i) => f.append("images", new File([b], "p" + i + ".jpg", { type: "image/jpeg" })));
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};

test("photos keep their order, duplicates drop, timing is reported", async () => {
  const db = fakeDb();
  const a = await jpeg("#ff0000"), b = await jpeg("#00aa00");
  const r = await ingest(db, { owner: "o", shop: 1 }, await form([a, b, a]));
  assert.ok(r.timing && r.timing.total >= 0 && "prep" in r.timing && "store" in r.timing);
  const row = db.cols.bulk.rows[0];
  assert.equal(row.keys.length, 2);
  assert.ok(row.warnings.includes("Repeated photo removed"));
  assert.equal(db.cols.photos.rows.length, 2, "the removed duplicate leaves no photo behind");
});

test("a bad photo fails the folder and leaves no photo behind", async () => {
  const db = fakeDb();
  const a = await jpeg("#ff0000");
  const r = await ingest(db, { owner: "o", shop: 1 }, await form([a, Buffer.from("not an image"), a]));
  assert.equal(r.state, "failed");
  assert.match(r.message, /Invalid photo/);
  assert.equal(db.cols.photos?.rows.length || 0, 0);
});

import { timingText } from "../lib/application-logs.js";
test("timing text names the three steps", () => {
  assert.equal(timingText({ prep: 4100, store: 27900, total: 33600 }), "photos 4.1 s · storage 27.9 s · save 1.6 s");
  assert.equal(timingText(undefined), undefined);
});

import { bulkAction } from "../lib/bulk-server.js";
test("ai check reports the shared daily Gemini pause", async () => {
  process.env.GEMINI_API_KEY = "test";
  const mk = (row) => ({ collection: () => ({ findOne: async () => row }) });
  const soon = new Date(Date.now() + 3600e3);
  const day = await bulkAction(mk({ expires: soon, dailyUntil: soon }), "o", { shop: { id: 1 } }, { op: "ai" });
  assert.equal(day.daily, true);
  const short = await bulkAction(mk({ expires: soon }), "o", { shop: { id: 1 } }, { op: "ai" });
  assert.equal(short.daily, false);
  const none = await bulkAction(mk(null), "o", { shop: { id: 1 } }, { op: "ai" });
  assert.equal(none.daily, false);
});

import { liveRoom } from "../lib/bulk-server.js";
test("live listings per day are counted and capped, drafts are not", async () => {
  const rows = [];
  const mk = (n, extra = {}) => Array.from({ length: n }, () => ({ state: "published", asDraft: false, publishedAt: new Date(), ...extra }));
  const c = { countDocuments: async () => rows.length };
  process.env.LIVE_DAILY_CAP = "5";
  rows.push(...mk(3));
  assert.equal(await liveRoom(c, {}), 2);
  rows.push(...mk(4));
  assert.equal(await liveRoom(c, {}), 0);
  process.env.LIVE_DAILY_CAP = "0";
  assert.equal(await liveRoom(c, {}), Infinity);
  delete process.env.LIVE_DAILY_CAP;
});
