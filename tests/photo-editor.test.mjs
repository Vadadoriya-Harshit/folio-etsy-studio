import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { editPhoto, ingest } from "../lib/bulk-server.js";
import { SITE_FLAG, STOCK_FLAG } from "../lib/photocheck.js";
import { compactVideo, videoPlan } from "../lib/video-import.js";

const scope = {owner:"seller",shop:"a"};
const jpeg = background => sharp({create:{width:850,height:850,channels:3,background}}).jpeg().toBuffer();
function fixture() {
  const photos = new Map();
  const bulk = {
    async findOne(q) {
      const r = this.row;
      if (!r || q.owner !== r.owner || q.shop !== r.shop || q._id !== r._id || q.rev !== r.rev ||
          !q.state.$in.includes(r.state) || !q.etsyId.$in.includes(r.etsyId ?? null)) return null;
      return structuredClone(r);
    },
    async insertOne(doc) { this.row = doc; },
    async updateOne(q, patch) {
      if (this.race || !(await this.findOne(q))) return {matchedCount:0};
      for (const [key,value] of Object.entries(patch.$set)) {
        if (key.startsWith("d.")) this.row.d[key.slice(2)] = value;
        else this.row[key] = value;
      }
      this.row.rev++;
      return {matchedCount:1};
    }
  };
  return {photos, bulk, collection:n=>n==="bulk"?bulk:{
    async insertOne(doc) {photos.set(doc._id,doc);},
    async findOne(q){return photos.get(q._id);},
    async deleteOne(q){photos.delete(q._id);}
  }};
}
async function setup() {
  const db = fixture(), f = new FormData();
  f.set("batch","b"); f.set("path","Ring"); f.set("settings","{}");
  f.set("flags",JSON.stringify([SITE_FLAG]));
  f.set("imageFlags",JSON.stringify([[SITE_FLAG],[]]));
  for (const color of ["red","blue"]) f.append("images",new Blob([await jpeg(color)]),color+".jpg");
  await ingest(db,scope,f,()=>{},false);
  const row = db.bulk.row;
  row.d.alt="Front\nSide";
  row.state="approved"; row.approval={}; row.photoOk=true;
  return db;
}
async function change(db,op,key,color,overrides={}) {
  const row = db.bulk.row, body = new FormData();
  body.set("op",op); body.set("key",key); body.set("id",row._id); body.set("rev",String(row.rev));
  if(color) body.set("image",new Blob([await jpeg(color)]),"a.jpg");
  return editPhoto(db,{...scope,...overrides},body);
}

test("metadata follows each image, removing the flagged cover clears its warning and shifts alt text", async()=>{
  const db=await setup(), r=db.bulk.row;
  const [a,b]=r.keys;
  assert.deepEqual(r.flagsByKey[a],[SITE_FLAG]);
  assert.deepEqual(r.flagsByKey[b],[]);
  await change(db,"remove",a);
  assert.deepEqual(r.keys,[b]);
  assert.deepEqual(r.photoFlags,[]);
  assert.equal(r.d.alt,"Side");
  assert.equal(r.state,"draft");
  assert.equal(r.approval,null);
  assert.equal(r.photoOk,false);
  assert.equal(db.photos.has(a),false);
  await assert.rejects(change(db,"remove",b),/last photo/);
  await change(db,"replace",b,"green");
  assert.equal(r.d.alt,"");
  assert.equal(db.photos.has(b),false);
  await change(db,"add","","yellow");
  assert.equal(db.photos.size,2);
  await assert.rejects(change(db,"add","","yellow"),/already/);
});

test("legacy warnings persist while any original remains, even after adding a new file", async()=>{
  const db=await setup(), r=db.bulk.row;
  delete r.flagsByKey;
  r.photoFlags=[STOCK_FLAG];
  const [a,b]=r.keys;
  await change(db,"add","","green");
  await change(db,"remove",a);
  assert.deepEqual(r.photoFlags,[STOCK_FLAG]);
  await change(db,"remove",b);
  assert.deepEqual(r.photoFlags,[]);
});
test("cross-shop, locked and concurrent changes never remove a saved photo", async()=>{
  const db=await setup(), r=db.bulk.row, [key]=r.keys;
  await assert.rejects(change(db,"remove",key,null,{shop:"b"}),/locked/);
  await assert.rejects(change(db,"remove",key,null,{owner:"different"}),/locked/);
  r.state="publishing";
  await assert.rejects(change(db,"remove",key),/locked/);
  r.state="draft"; db.bulk.race=true;
  await assert.rejects(change(db,"replace",key,"green"),/changed/);
  assert.equal(db.photos.size,2);
  assert.ok(db.photos.has(key));
});

test("video optimization preserves aspect ratio, skips small clips and falls back without codecs",async()=>{
  const mb=1048576;
  assert.equal(videoPlan(mb,5,1080,1080),null);
  assert.equal(videoPlan(4*mb,15,1080,1080),null);
  const plan=videoPlan(12*mb,10,2160,3840);
  assert.deepEqual([plan.width,plan.height,plan.fit],[1080,1920,"contain"]);
  const file = new File([new Uint8Array(4*mb)],"clip.mp4");
  assert.equal(await compactVideo(file,new AbortController().signal),file);
});
