import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { createDispatcher, ticketAuth } from "../lib/import-dispatch.js";
import { importServer } from "../lib/import-http.js";
import { ingest } from "../lib/bulk-server.js";

const env = {
  IMPORT_WORKER_KEY: randomBytes(32).toString("hex"),
  IMPORT_WORKER_URL: "https://worker.example",
  MEMORY_GUARD_MB: "2048",
  GEMINI_API_KEY: "mock",
};
const scope = { owner: "seller", shop: "shop" };
const settle = () => new Promise((ok) => setImmediate(ok));

test("disabled, insecure, cold and mismatched workers do not receive seller data", async () => {
  let calls = 0;
  const probe = async (url, opts) => {
    calls++;
    assert.equal(opts.body, undefined);
    assert.equal(opts.headers.authorization, undefined);
    return new Response(null, { status: 204 });
  };
  for (const config of [{}, { ...env, IMPORT_WORKER_URL: "http://worker.example" },
      { ...env, IMPORT_WORKER_KEY: "short" }]) {
    assert.equal(await createDispatcher(config, probe)(null, scope, {}, true), null);
  }
  assert.equal(calls, 0);
  const send = createDispatcher(env, probe);
  assert.equal(await send(null, scope, {}, true), null);
  await settle();
  assert.equal(await send(null, scope, {}, true), null);
  assert.equal(calls, 1);
});

test("100 imports split over HTTP, one-use shop scope, lost response and offline fallback", async (t) => {
  for (const key of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"])
    delete process.env[key];
  const tickets = new Map(), rows = new Map(), photos = [];
  const db = { collection(name) {
    if (name === "locks") return {
      async insertOne(doc) { tickets.set(doc._id, doc); },
      async deleteOne(q) { tickets.delete(q._id); },
      async findOneAndDelete(q) {
        const doc = tickets.get(q._id);
        if (!doc || doc.expires <= q.expires.$gt) return null;
        tickets.delete(q._id);
        return doc;
      },
    };
    return {
      async findOne(q) { return rows.get(q.path); },
      async insertOne(doc) {
        if (name === "photos") photos.push(doc);
        else rows.set(doc.path, doc);
      },
    };
  }};
  const server = importServer(db, ingest, env);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = "http://127.0.0.1:" + server.address().port;
  const image = await sharp({create:{width:100,height:100,channels:3,background:"red"}}).png().toBuffer();
  function folder(i) {
    const f = new FormData();
    f.set("batch", "test");
    f.set("path", "ring" + i);
    f.set("owner", "untrusted");
    f.set("shop", "untrusted");
    f.set("settings", "{}");
    f.append("images", new Blob([image]), "ring.png");
    return f;
  }
  let last, ready, drop = false, offline = false;
  const request = async (url, opts) => {
    if (offline) throw Error("network error");
    const response = fetch(base + new URL(url).pathname, opts);
    if (!opts.body) ready = response;
    else {
      last = opts;
      if (drop) {
        await (await response).text();
        throw Error("response lost");
      }
    }
    return response;
  };
  const send = createDispatcher(env, request);
  assert.equal(await send(db, scope, folder(0), false), null);
  await ready;
  await settle();
  let count = 0;
  async function run(i) {
    const form = folder(i);
    const result = await send(db, scope, form, true);
    if (result) count++;
    return result || ingest(db, scope, form, undefined, true);
  }
  for (let i = 0; i < 100; i += 2) {
    const pair = await Promise.all([run(i), run(i + 1)]);
    assert.ok(pair.every((r) => r.state === "waiting"));
  }
  assert.equal(count, 50);
  assert.equal(rows.size, 100);
  assert.equal(photos.length, 100);
  assert.ok([...rows.values()].every((r) => r.owner === scope.owner && r.shop === scope.shop));
  assert.equal((await fetch(base + "/import", last)).status, 403);
  const bad = { ...last, headers: { ...last.headers, authorization: ticketAuth("wrong", last.headers["x-ticket"]) } };
  assert.equal((await fetch(base + "/import", bad)).status, 403);
  drop = true;
  assert.equal((await run(100)).resumed, true);
  assert.equal(photos.length, 101);
  assert.equal(tickets.size, 0);
  offline = true;
  assert.equal((await run(101)).state, "waiting");
  assert.equal(rows.size, 102);
  // A new dispatcher's ready check succeeds, then the actual upload fails.
  offline = false;
  const next = createDispatcher(env, request);
  await next(db, scope, folder(102), true);
  await ready;
  await settle();
  offline = true;
  assert.equal(await next(db, scope, folder(102), true), null);
  assert.equal(tickets.size, 0);
  assert.equal(rows.size, 102);
});

import { createDispatcher as makeDispatcher, proof as makeProof } from "../lib/import-dispatch.js";
test("worker slots allow that many folders at once and no more", async () => {
  const key = "a".repeat(64);
  const sent = [];
  let release;
  const gate = new Promise((ok) => (release = ok));
  const request = async (url, opts) => {
    if (url.endsWith("/ready")) {
      return { status: 204, headers: { get: () => makeProof(key, opts.headers["x-challenge"], "") } };
    }
    sent.push(url);
    await gate;
    return { ok: true, json: async () => ({ state: "draft", importMs: 5 }) };
  };
  const tickets = [];
  const db = { collection: () => ({ insertOne: async (t) => tickets.push(t), deleteOne: async () => {} }) };
  const dispatch = makeDispatcher({ IMPORT_WORKER_URL: "https://video.example.com", IMPORT_WORKER_KEY: key, IMPORT_WORKER_SLOTS: "2" }, request);
  const scope = { owner: "o", shop: 1 };
  await dispatch(db, scope, new FormData(), true); // first call only wakes the worker
  await new Promise((ok) => setTimeout(ok, 20));
  const a = dispatch(db, scope, new FormData(), true), b = dispatch(db, scope, new FormData(), true);
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(await dispatch(db, scope, new FormData(), true), null, "a third folder stays local");
  release();
  assert.equal((await a).processor, "worker");
  assert.equal((await b).processor, "worker");
  assert.equal(sent.length, 2);
});

test("the main server frees its import slot as soon as a worker has the folder, and not when it stays local", async () => {
  const nonceOf = {};
  const request = async (url, opts) => {
    if (url.endsWith("/ready")) {
      const { proof } = await import("../lib/import-dispatch.js");
      return new Response(null, { status: 204, headers: { "x-proof": proof(env.IMPORT_WORKER_KEY, opts.headers["x-challenge"], undefined) } });
    }
    nonceOf.sawFreed = freed;
    return Response.json({ state: "draft", importMs: 5 });
  };
  let freed = 0;
  const db = { collection: () => ({ async insertOne() {}, async deleteOne() {} }) };
  const send = createDispatcher(env, request);
  assert.equal(await send(db, scope, {}, true, () => freed++), null); // cold: warms up, stays local
  assert.equal(freed, 0);
  await settle();
  const done = await send(db, scope, {}, true, () => freed++);
  assert.equal(done.state, "draft");
  assert.equal(freed, 1);
  assert.equal(nonceOf.sawFreed, 1, "slot was freed before the request was sent");
  assert.equal(await send(db, scope, {}, false, () => freed++), null); // not parallel: local
  assert.equal(freed, 1);
});
