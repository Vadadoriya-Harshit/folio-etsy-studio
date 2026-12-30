import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import sharp from "sharp";
import { aiPermit, pauseAI, startAIQueue } from "../lib/ai-queue.js";
import { queueSummary } from "../lib/queue-summary.js";
import { empty } from "../lib/batch.js";

Object.assign(process.env, {
  GEMINI_API_KEY: "mock", GEMINI_GAP_MS: "0", GEMINI_MODEL: "mock",
  APPLICATION_LOGS_ENABLED: "true",
});
const { aiJob } = await import("../lib/bulk-server.js");
const jpeg = await sharp({ create: { width: 80, height: 80, channels: 3, background: "pink" } }).jpeg().toBuffer();

function fakeDB(count) {
  const logs = [], limits = new Map();
  const rows = Array.from({ length: count }, (_, i) => ({
    _id: i, owner: "seller", shop: "test", keys: ["image"], created: new Date(),
    state: "waiting", d: { ...empty, name: "Ring " + i },
  }));
  const bulk = {
    async findOneAndUpdate(query, patch) {
      const [queued, expired] = query.$or;
      const row = rows.find((r) =>
        (r.state === queued.state && !(r.retryAt > queued.retryAt.$not.$gt)) ||
        (r.state === expired.state && r.expires <= expired.expires.$lte));
      if (!row) return null;
      const old = structuredClone(row);
      Object.assign(row, patch.$set);
      return old;
    },
    async findOne() { return null; },
    async updateOne(q, patch) {
      const row = rows[q._id];
      assert.ok(q.lease);
      if (row.lease !== q.lease || row.state !== q.state) return { matchedCount: 0 };
      Object.assign(row, patch.$set);
      return { matchedCount: 1 };
    },
  };
  const collections = {
    bulk,
    photos: { async findOne() { return { bytes: { buffer: jpeg } }; } },
    activity: { async updateOne(_, update) { logs.push(update.$push.entries.$each[0]); } },
    limits: {
      async findOneAndUpdate() { return { start: new Date() }; },
      async findOne({ _id }) { return limits.get(_id); },
      async updateOne({ _id }, { $max }) { limits.set(_id, $max); },
    },
  };
  return { collection: (n) => collections[n], rows, logs };
}

test("main and worker drain 100 jobs once, reclaim expired work and skip future retries", async () => {
  const db = fakeDB(101);
  Object.assign(db.rows[0], { state: "writing", expires: new Date(0), lease: "stale" });
  db.rows[100].retryAt = new Date(Date.now() + 60000);
  let calls = 0;
  globalThis.fetch = async () => {
    const id = ++calls;
    await wait(8);
    const copy = { title: "Oval ring design " + id, description: "This open band features a smooth curve and an understated oval detail. Design " + id,
      tags: ["oval ring", "curved band", "open ring"], category: "Rings" };
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(copy) }] } }] });
  };
  const stops = ["main", "worker"].map((source) =>
    startAIQueue(() => db, aiJob, source, { ...process.env, MEMORY_GUARD_MB: "4096" }));
  try {
    const deadline = Date.now() + 20000;
    while (db.logs.length < 100 && Date.now() < deadline) await wait(80);
    assert.equal(calls, 100);
    assert.equal(db.logs.length, 100);
    assert.ok(db.rows.slice(0, 100).every((r) => r.state === "draft" && r.ai));
    assert.equal(db.rows[100].state, "waiting");
    const main = db.rows.filter((r) => r.aiServer === "main").length;
    assert.ok(main > 0 && main < 100);
    console.log("Simulated jobs — main", main, "worker", 100 - main);
  } finally { stops.forEach((stop) => stop()); }
});

test("worker 429 pauses main too and leaves the product retryable", async () => {
  const db = fakeDB(1);
  db.rows[0].d.name = "Quota check";
  globalThis.fetch = async () => new Response("busy", { status: 429, headers: { "retry-after": "10" } });
  await aiJob(db, "worker");
  assert.equal(db.rows[0].state, "waiting");
  assert.equal(db.rows[0].attempt, 0);
  assert.equal(db.logs[0].code, "aiLimited");
  const signal = new AbortController().signal;
  await assert.rejects(aiPermit(db, 0, signal), (e) => e.sharedPause && e.retryAfter > 0);
  await pauseAI(db, { daily: true, retryAfter: 3600 });
  await assert.rejects(aiPermit(db, 0, signal), (e) => e.daily === true);
});

test("progress counts separate writing, waiting and retries from Etsy publishing", () => {
  assert.equal(queueSummary([{ state: "publishing" }]), "");
  const text = queueSummary([{ state: "writing" }, { state: "writing", aiServer: "worker" },
    { state: "waiting" }, { state: "waiting", retryAt: new Date(5000).toISOString() }], 0);
  assert.match(text, /writing 2 .*Main 1 .*Worker 1.*Waiting 1.*Retry 1.*5s/);
});

test("both servers reserve from the same pacing record and respect a cooldown while queued", async () => {
  const db = fakeDB(0);
  const limits = db.collection("limits");
  const slots = [];
  limits.findOneAndUpdate = async (q, pipeline, opts) => {
    assert.equal(q._id, "bulk-ai:pace");
    assert.equal(opts.upsert, true);
    assert.equal(opts.returnDocument, "after");
    const gap = pipeline[1].$set.next.$add[1];
    const start = slots.length ? slots.at(-1) + gap : Date.now();
    slots.push(start);
    return { start: new Date(start) };
  };
  const signal = new AbortController().signal;
  await aiPermit(db, 30, signal);
  const second = aiPermit(db, 30, signal);
  await pauseAI(db, { retryAfter: 5 });
  await assert.rejects(second, (e) => e.sharedPause);
  assert.equal(slots[1] - slots[0], 30);
});

test("a worker without a Gemini key never touches the queue", () => {
  let started = false;
  const stop = startAIQueue(() => { started = true; }, aiJob, "worker", {});
  stop();
  assert.equal(started, false);
});

test("100 products show 85 processed, 12 waiting and 3 retries without counting fallback as AI", async () => {
  const { queueStats } = await import("../lib/queue-summary.js");
  const rows = [
    ...Array.from({length:83}, () => ({state:"draft",ai:true})),
    {state:"draft",aiOutcome:"kept"}, {state:"failed"},
    ...Array.from({length:12}, () => ({state:"waiting"})),
    ...Array.from({length:3}, () => ({state:"waiting",retryAt:new Date(11000)})),
  ];
  assert.deepEqual(queueStats(rows,0),{main:0,worker:0,waiting:12,retry:3,next:11000,kept:1,failed:1,
    generated:83,pending:15,total:100,processed:85});
  assert.equal(queueStats(rows,11000).waiting,15);
});

test("repeated provider 429s retain editable copy and a shared pause spends no retry", async () => {
  const db = fakeDB(1);
  const row = db.rows[0];
  row.d.name = "Quota fallback";
  row.d.description = "Seller copy";
  globalThis.fetch = async () => new Response("busy", { status:429, headers:{"retry-after":"1"} });
  await aiJob(db);
  assert.equal(row.quotaHits,1);
  row.retryAt = new Date(0);
  await aiJob(db);
  assert.equal(row.quotaHits,1);
  for (let i=0;i<2;i++) {
    const pause = await db.collection("limits").findOne({_id:"bulk-ai:cooldown"});
    pause.expires = new Date(0);
    row.retryAt = new Date(0);
    await aiJob(db);
  }
  assert.equal(row.state,"draft");
  assert.equal(row.aiOutcome,"kept");
  assert.equal(row.d.description,"Seller copy");
  assert.equal(row.retryAt,null);
  assert.equal(db.logs.at(-1).code,"aiFailed");
});

test("keep drafts is explicit, scoped and never interrupts claimed products", async () => {
  const { bulkAction } = await import("../lib/bulk-server.js");
  const ids = ["a".repeat(43)];
  const db = { collection: () => ({async updateMany(filter, update){
    assert.deepEqual(filter,{owner:"seller",shop:"shop",batch:"b",state:"waiting",_id:{$in:ids}});
    assert.equal(update.$set.state,"draft");
    assert.equal(update.$set.approval,null);
    assert.ok(!("d" in update.$set));
    return {modifiedCount:1};
  }})};
  const action = confirm => bulkAction(db,"seller",{shop:{id:"shop"}},{op:"keep-drafts",ids,batch:"b",confirm});
  await assert.rejects(action(false),/Confirm/);
  assert.deepEqual(await action(true),{kept:1});
});


test("a slow scheduled job does not race a second billable model", async () => {
  const { resetAiSpeed } = await import("../lib/services.js");
  resetAiSpeed();
  const db = fakeDB(1);
  const previous = process.env.GEMINI_MODEL;
  process.env.GEMINI_MODEL = "slow,fast";
  process.env.GEMINI_HEDGE_MS = "0";
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    await wait(20);
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({
      title:"Oval silver tone ring",description:"A smooth oval design with gently curved lines around the centre.",tags:["oval ring","curve","ring"]
    })}]}}]});
  };
  try {
    await aiJob(db);
    assert.equal(calls,1);
    assert.equal(db.rows[0].state,"draft");
  } finally {
    process.env.GEMINI_MODEL = previous;
    delete process.env.GEMINI_HEDGE_MS;
    resetAiSpeed();
  }
});

test("daily fallback releases only this shop's waiting rows, never writing or approved rows", async () => {
  const { bulkAction } = await import("../lib/bulk-server.js");
  const db = fakeDB(0);
  let writes = 0;
  db.collection("bulk").updateMany = async (query, patch) => {
    assert.deepEqual(query,{owner:"seller", shop:"rings", batch:"batch-1", state:"waiting"});
    assert.equal(patch.$set.state,"draft");
    assert.equal(patch.$set.approval,null);
    assert.equal(patch.$set.aiOutcome,"kept");
    assert.equal(patch.$set.d,undefined);
    assert.equal(patch.$inc.rev,1);
    writes++;
    return {modifiedCount:22};
  };
  const keep = () => bulkAction(db,"seller",{shop:{id:"rings"}},{op:"daily-drafts",batch:"batch-1"});
  assert.equal((await keep()).kept,0);
  await pauseAI(db,{retryAfter:42});
  assert.equal((await keep()).kept,0);
  await pauseAI(db,{retryAfter:3600,daily:true});
  assert.equal((await keep()).kept,22);
  assert.equal(writes,1);
  assert.equal(db.logs.at(-1).code,"aiKept");
});

test("daily 429 retains the current draft instead of queuing an hour-long retry",async () => {
  const { resetAiSpeed } = await import("../lib/services.js");
  resetAiSpeed();
  const db = fakeDB(1);
  db.rows[0].d.name = "Daily limit";
  db.rows[0].d.description = "Original description";
  globalThis.fetch = async () => new Response("requests per day",{status:429});
  await aiJob(db,"worker");
  assert.equal(db.rows[0].state,"draft");
  assert.equal(db.rows[0].retryAt,null);
  assert.equal(db.rows[0].d.description,"Original description");
  assert.equal(db.logs.at(-1).code,"aiDaily");
  resetAiSpeed();
});
