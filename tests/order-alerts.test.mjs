import test from "node:test";
import assert from "node:assert/strict";
import { message, alertJob } from "../lib/order-alerts.js";

const o = (id) => ({ id, buyer: "A", address: "1 Road", note: "", items: [{ title: "Ring", sku: "R1", quantity: 1, options: "Size: 7", shipBy: "2026-12-30" }] });
function fakeDb() {
  const accounts = [{ _id: "owner1" }], alerts = new Map();
  return {
    collection: (n) =>
      n === "accounts" ? { find: () => ({ toArray: async () => accounts }) }
      : n === "locks" ? { updateOne: async () => {}, deleteOne: async () => {} }
      : {
          findOne: async (q) => q._id ? alerts.get(q._id) : [...alerts.values()].find((v) => v.owner === q.owner),
          insertOne: async (d) => void alerts.set(d._id, d),
          updateOne: async (q, u) => void alerts.set(q._id, { _id: q._id, ...u.$set }),
        },
  };
}
test("address is left out unless enabled", () => {
  assert.ok(!message(o("1"), false).includes("1 Road"));
  assert.ok(message(o("1"), true).includes("1 Road"));
  assert.ok(message(o("1")).includes("Ring"));
});
test("first run is silent, later new orders are sent once", async () => {
  Object.assign(process.env, { WHATSAPP_TO: "+91 98765 43210", WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_ID: "1" });
  const db = fakeDb(), sent = [];
  let list = [o("10")];
  const deps = { send: async (t) => sent.push(t), workspace: async () => ({}), verify: async () => ({}), orders: async () => ({ orders: list }) };
  await alertJob(db, deps);
  assert.equal(sent.length, 0);
  list = [o("11"), o("10")];
  await alertJob(db, deps);
  await alertJob(db, deps);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /#11/);
});
