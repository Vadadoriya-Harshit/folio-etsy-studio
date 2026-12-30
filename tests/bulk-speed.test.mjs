import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync } from "fflate";
import sharp from "sharp";
import { collect, photoPreparer } from "../lib/folders.js";
import { ingest, bulkAction } from "../lib/bulk-server.js";
import { empty } from "../lib/batch.js";
import { random } from "../lib/store.js";

const scope = { owner: "seller", shop: "shop" };
const context = { shop: { id: scope.shop } };
const matches = (row, query) => Object.entries(query).every(([k, v]) =>
  v?.$in ? v.$in.includes(row[k]) : row[k] === v);

test("100 scoped edits use one read and one bulk write; only confirmed writes succeed", async () => {
  const rows = Array.from({ length: 100 }, () => ({
    ...scope, _id: random(), rev: 1, state: "approved", keys: [random(), random()],
  }));
  let reads = 0, writes = 0, race = false;
  const db = { collection: () => ({
    find(filter) {
      reads++;
      return { toArray: async () => rows.filter((r) => matches(r, filter)) };
    },
    async bulkWrite(ops) {
      writes++;
      if (race) rows[1].rev++;
      let matchedCount = 0;
      for (const { updateOne: { filter, update } } of ops) {
        assert.equal(filter.owner, scope.owner);
        assert.equal(filter.shop, scope.shop);
        const row = rows.find((r) => matches(r, filter));
        if (!row) continue;
        Object.assign(row, update.$set);
        row.rev += update.$inc.rev;
        matchedCount++;
      }
      return { matchedCount };
    },
  }) };
  const edit = () => bulkAction(db, scope.owner, context, {
    op: "edit", changes: rows.map((r) => ({ id: r._id, rev: r.rev, d: empty, order: r.keys })),
  });
  assert.equal((await edit()).updated.length, 100);
  assert.deepEqual([reads, writes], [1, 1]);
  assert.ok(rows.every((r) => r.rev === 2 && r.state === "draft" && r.approval === null));
  rows[0].owner = "other";
  rows[2].state = "published";
  rows[3].shop = "other";
  race = true;
  const result = await edit();
  assert.deepEqual(result.updated, rows.slice(4).map((r) => r._id));
  assert.equal(result.errors.length, 4);
});

test("100 ZIP products, ordered images, duplicate storage, resume and cancellation", async () => {
  for (const key of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "GEMINI_API_KEY"])
    delete process.env[key];
  const files = {}, rows = [], photos = [];
  const db = { collection: (name) => ({
    async findOne(q) {
      if (q.prints) return rows.find((row) => row.prints.some((p) => q.prints.$in.includes(p)));
      return rows.find((row) => matches(row, q));
    },
    async insertOne(doc) { (name === "photos" ? photos : rows).push(doc); },
  }) };
  for (let i = 0; i < 100; i++) {
    const image = await sharp({ create: { width: 800, height: 800, channels: 3,
      background: { r: i * 2, g: 50, b: 80 } } }).jpeg().toBuffer();
    files[i + "/cover.jpg"] = image;
    files[i + "/repeat.jpg"] = image;
  }
  const products = await collect([new File([zipSync(files, { level: 0 })], "batch.zip")]);
  assert.equal(products.length, 100);
  const controller = new AbortController();
  const prepare = photoPreparer(controller.signal);
  const importOne = async (p) => {
    const form = new FormData();
    form.set("path", p.path);
    form.set("batch", "test");
    form.set("settings", "{}");
    const { imgs } = await prepare(p.images);
    assert.equal(imgs[0].name, "cover.jpg");
    imgs.forEach((f) => form.append("images", f));
    return ingest(db, scope, form);
  };
  const queue = [...products];
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const result = await importOne(queue.shift());
      assert.equal(result.state, "draft", result.message);
    }
  }));
  assert.equal((await importOne(products[0])).resumed, true);
  assert.equal(rows.length, 100);
  assert.equal(photos.length, 100);
  assert.ok(rows.every((r) => r.keys.length === 1 && r.warnings.includes("Repeated photo removed")));
  controller.abort();
  await assert.rejects(prepare(products[0].images), { name: "AbortError" });
});

test("invalid image fails without leaving partial storage or queueing for AI", async () => {
  const photos = new Map();
  const db = { collection: (name) => ({
    findOne: async (q) => photos.get(q._id),
    insertOne: async (doc) => { if (name === "photos") photos.set(doc._id, doc); },
    deleteOne: async (q) => photos.delete(q._id),
  }) };
  const form = new FormData();
  form.set("path", "broken");
  form.set("batch", "test");
  form.set("settings", "{}");
  const jpeg = await sharp({ create: { width: 80, height: 100, channels: 3, background: "red" } }).jpeg().toBuffer();
  form.append("images", new Blob([jpeg]), "cover.jpg");
  form.append("images", new Blob(["broken"]), "broken.jpg");
  const result = await ingest(db, scope, form);
  assert.equal(result.state, "failed");
  assert.match(result.message, /Invalid photo/);
  assert.equal(photos.size, 0);
});
