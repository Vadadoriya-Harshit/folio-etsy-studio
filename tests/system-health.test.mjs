import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { importServer } from "../lib/import-http.js";
import { cpuReading, databaseHealth, systemHealth, healthAuthorized } from "../lib/system-health.js";
import { ticketAuth } from "../lib/import-dispatch.js";

test("CPU uses quota and falls back to process time per core", () => {
  const a = { time: 1, used: 1000, process: 200 };
  const b = { time: 1001, used: 51000, process: 30200 };
  assert.equal(cpuReading(a,b,"10000 100000").cpu,50);
  assert.deepEqual(cpuReading(a,b,"max 100000"),{cpu:3, cores:null, seconds:1});
});

test("missing stats permission does not change ping, failed ping stays unavailable", async () => {
  const db = {command: async q => { if (q.ping) return {ok:1}; throw Error("private"); }};
  assert.ok((await databaseHealth(db)).ping >= 0);
  assert.deepEqual(await databaseHealth({}), { unavailable: true });
});

test("private metrics require fresh signed headers and tolerate partial outages", async t => {
  const key = "a".repeat(64);
  const server = importServer({}, null, { IMPORT_WORKER_KEY:key });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/metrics";
  assert.equal((await fetch(url)).status,403);
  const stamp = String(Date.now()-60000);
  assert.equal(healthAuthorized({"x-health-time":stamp,authorization:ticketAuth(key,"health:"+stamp)},key),false);
  const result = await systemHealth({command: async () => ({ok:1,storageSize:1048576,indexSize:1048576})},
    {IMPORT_WORKER_KEY:key,IMPORT_WORKER_URL:"https://worker.test",IMPORT_VIDEO_WORKER_URL:"https://video.test"},
    (target,options) => target.includes("video") ? Promise.reject(Error("private")) : fetch(url,options));
  assert.ok(result.main.memory > 0);
  assert.ok(result.imports.memory > 0);
  assert.equal(result.video.unavailable,true);
  assert.equal(result.database.storage,2);
  assert.ok(!JSON.stringify(result).includes(key));
});
