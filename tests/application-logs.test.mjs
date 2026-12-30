import assert from "node:assert/strict";
import test from "node:test";
import { logsEnabled, recordLog, importLog, readLogs } from "../lib/application-logs.js";

const scope = { owner: "one", shop: "shop" };
function fixture() {
  const docs = new Map();
  const db = { collection(name) {
    assert.equal(name, "activity");
    return {
      async findOne({ _id }) { return structuredClone(docs.get(_id)); },
      async updateOne({ _id }, { $push, $set }) {
        const entries = docs.get(_id)?.entries || [];
        docs.set(_id, { ...$set, entries: [...entries, ...$push.entries.$each].slice($push.entries.$slice) });
      },
    };
  } };
  return { db, docs };
}

test("logging defaults to off and cannot be enabled by truthy strings", async () => {
  const { db, docs } = fixture();
  for (const value of ["false", "", "1", "TRUE", "true "]) {
    process.env.APPLICATION_LOGS_ENABLED = value;
    assert.equal(logsEnabled(), false);
    await recordLog(db, scope, "main", "imported");
    assert.equal(await readLogs(db, scope), null);
  }
  assert.equal(docs.size, 0);
});

test("shop, seller and server isolation with fixed labels and capped history", async () => {
  process.env.APPLICATION_LOGS_ENABLED = "true";
  const { db, docs } = fixture();
  await importLog(db, scope, { processor: "worker", state: "draft", importMs: 40, message: "SECRET" }, 80);
  await recordLog(db, scope, "main", "SECRET");
  const view = await readLogs(db, scope);
  assert.equal(view.main.length, 1);
  assert.equal(view.main[0].ms, 80);
  assert.equal(view.worker[0].ms, 40);
  assert.ok(!JSON.stringify([...docs.values()]).includes("SECRET"));
  for (const other of [{...scope, owner:"two"}, {...scope, shop:"other"}]) {
    const logs = await readLogs(db, other);
    assert.equal(logs.main.length + logs.worker.length, 0);
  }
  for (let i = 0; i < 103; i++) await recordLog(db, scope, "main", "edit", "info", i);
  const logs = await readLogs(db, scope);
  assert.equal(logs.main.length, 100);
  assert.equal(logs.main[0].ms, 102);
  assert.equal(logs.worker.length, 1);
  for (const doc of docs.values()) doc.entries.forEach((entry) => { entry.at = 0; });
  assert.equal((await readLogs(db, scope)).main.length, 0);
  process.env.APPLICATION_LOGS_ENABLED = "false";
  assert.equal(await readLogs(db, scope), null);
});
