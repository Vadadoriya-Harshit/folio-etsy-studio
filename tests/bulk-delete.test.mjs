import test from "node:test";
import assert from "node:assert/strict";
import { bulkAction } from "../lib/bulk-server.js";
import { random } from "../lib/store.js";
import { v2 as cloud } from "cloudinary";

const row = (props = {}) => ({
  _id: random(), owner: "seller", shop: "shop", batch: "rings", rev: 1, state: "draft",
  keys: Array.from({length:5}, () => random()), ...props,
});
const matches = (r, q) => Object.entries(q).every(([key,v]) => {
  if (key === "$or") return v.some(option => matches(r,option));
  if (v?.$in) return v.$in.includes(r[key]);
  if (v?.$exists) return key in r;
  return r[key] === v;
});
function fixture(rows, race) {
  const data = { bulk: rows, photos: rows.flatMap(r => r.keys.map(_id => ({_id,owner:r.owner}))) };
  const calls = [];
  const db = { collection: name => ({
    find(q, {projection}) {
      calls.push(name + ".find");
      if (name === "photos") assert.deepEqual(projection,{asset:1});
      return {toArray: async () => structuredClone(data[name].filter(r => matches(r,q)))};
    },
    async deleteMany(q) {
      calls.push(name + ".deleteMany");
      if (name === "bulk") race?.();
      const before = data[name].length;
      data[name] = data[name].filter(r => !matches(r,q));
      return {deletedCount:before-data[name].length};
    },
  }) };
  const act = body => bulkAction(db,"seller",{shop:{id:"shop"}},body);
  return {data,calls,act};
}
const drop = {op:"drop", batch:"rings", confirm:true};
test("Delete upload removes 100 products and 500 Mongo photos in four database calls", async () => {
  const keep = ["published","queued","writing","publishing","check"].map(state => row({state}));
  keep.push(row({owner:"another"}),row({shop:"other"}),row({batch:"other"}));
  const {act,calls,data} = fixture([...Array.from({length:100},()=>row()),...keep]);
  await assert.rejects(act({...drop,confirm:false}),/Confirm/);
  assert.deepEqual(await act(drop),{removed:100,skipped:0,cleanupFailed:0});
  assert.deepEqual(calls,["bulk.find","bulk.deleteMany","photos.find","photos.deleteMany"]);
  assert.deepEqual(data.bulk,keep);
  assert.deepEqual(data.photos.map(p=>p._id),keep.flatMap(r=>r.keys));
  assert.equal((await act(drop)).removed,0);
});
test("AI claims, edits and shop transfers preserve their photos during deletion",async () => {
  const rows = [row({state:"waiting"}), row(), row(), row({state:"failed"})];
  const {act,data} = fixture(rows,() => {
    rows[0].state = "writing";
    rows[1].rev++;
    rows[2].shop = "new";
  });
  assert.deepEqual(await act(drop),{removed:1,skipped:3,cleanupFailed:0});
  assert.deepEqual(data.photos.map(p=>p._id),rows.slice(0,3).flatMap(r=>r.keys));
});
test("selected delete rejects stale revisions and locked rows",async () => {
  const rows = [row(),row({rev:2}),row({state:"approved"}),row({state:"published"})];
  const {act,data} = fixture(rows);
  const changes = rows.map(r => ({id:r._id,rev:1}));
  const result = await act({op:"delete",changes});
  assert.equal(result.removed,2);
  assert.equal(result.errors.length,2);
  assert.deepEqual(data.bulk,[rows[1],rows[3]]);
  assert.equal((await act({op:"forget",ids:rows.map(r=>r._id)})).removed,1);
  assert.deepEqual(data.bulk,[rows[1]]);
});
test("cloud cleanup bounds concurrency and retains failed asset metadata",async t => {
  const {act,data} = fixture([row(),row()]);
  for (const p of data.photos) p.asset = p._id;
  const first = data.photos[0];
  t.mock.method(cloud,"config",()=>({}));
  for (const key of ["CLOUDINARY_CLOUD_NAME","CLOUDINARY_API_KEY","CLOUDINARY_API_SECRET"])
    process.env[key] = "test";
  let active = 0, peak = 0;
  t.mock.method(cloud.uploader,"destroy",async asset => {
    peak = Math.max(peak,++active);
    await new Promise(done => setImmediate(done));
    active--;
    if (asset === first.asset) throw Error("unavailable");
    return {result:"ok"};
  });
  assert.equal((await act(drop)).cleanupFailed,1);
  assert.equal(peak,4);
  assert.deepEqual(data.photos,[first]);
});
