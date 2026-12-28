import test from "node:test";
import assert from "node:assert/strict";
import { production, jobText, jobHtml, nextStage, tone, dueOf, STAGES } from "../lib/production.js";

const order = { id: "1001", buyer: "Anna Buyer", address: "1 Main St\nCanada", total: "120 USD", note: "Engrave: A+J", items: [{ title: "Oval Ring *14K*", sku: "R1", quantity: 1, options: "Metal: 14K Gold, Ring size: 7", shipBy: "2026-01-05" }] };
const now = Date.parse("2026-01-03T00:00:00Z");

test("job card has what the workshop needs and no buyer name or address", () => {
  const t = jobText(order, { stage: "casting", note: "use 1.2mm band", now });
  assert.match(t, /Order #1001/);
  assert.match(t, /Due: 2026-01-05 \(2 days\)/);
  assert.match(t, /Ring size: 7/);
  assert.match(t, /Stage: Casting/);
  assert.match(t, /Engrave: A\+J/);
  assert.doesNotMatch(t, /Anna|Main St|Canada|120/);
  assert.doesNotMatch(t, /\*14K\*/, "stars in titles would break WhatsApp bold");
});
test("printable cards escape text and carry no buyer details", () => {
  const html = jobHtml([{ ...order, note: "<script>x</script>" }], {}, now);
  assert.ok(!html.includes("<script>x"));
  assert.doesNotMatch(html, /Anna|Main St/);
  assert.equal((html.match(/<section>/g) || []).length, 1);
});
test("stages move one step and stop at the ends; late and soon orders are marked", () => {
  assert.equal(nextStage("new", -1), "new");
  assert.equal(nextStage("casting"), "setting");
  assert.equal(nextStage(STAGES.at(-1)[0]), "packed");
  assert.equal(tone(order, now), "soon");
  assert.equal(tone(order, Date.parse("2026-01-09T00:00:00Z")), "late");
  assert.equal(tone({ ...order, items: [{ ...order.items[0], shipBy: "2026-02-20" }] }, now), "");
  assert.equal(dueOf({ items: [] }), "");
});
function fakeDb() {
  const docs = new Map();
  return {
    docs,
    collection: () => ({
      find: (q) => ({ toArray: async () => [...docs.values()].filter((d) => d.owner === q.owner && d.shop === q.shop && q.order.$in.includes(d.order)) }),
      updateOne: async (f, u, o) => {
        const had = docs.get(f._id);
        const doc = had || { _id: f._id, ...(o.upsert ? u.$setOnInsert : {}) };
        Object.assign(doc, u.$set);
        if (had && u.$set.stage === undefined) {} // existing stage is kept
        docs.set(f._id, doc);
      },
    }),
  };
}
test("only order number, stage and the workshop note are stored, per owner and shop", async () => {
  const db = fakeDb();
  await production(db, "u1", 55, { op: "set", id: "1001", stage: "casting" });
  await production(db, "u1", 55, { op: "set", id: "1001", note: "rush" });
  await production(db, "u2", 55, { op: "set", id: "1001", stage: "polish" });
  const mine = await production(db, "u1", 55, { op: "get", ids: ["1001", "1002"] });
  assert.deepEqual(Object.keys(mine.stages), ["1001"]);
  assert.equal(mine.stages["1001"].stage, "casting");
  assert.equal(mine.stages["1001"].note, "rush");
  assert.deepEqual(Object.keys([...db.docs.values()][0]).sort(), ["_id", "note", "order", "owner", "shop", "stage", "updated"]);
  await assert.rejects(production(db, "u1", 55, { op: "set", id: "x1", stage: "casting" }));
  await assert.rejects(production(db, "u1", 55, { op: "set", id: "1", stage: "shipped" }));
  await assert.rejects(production(db, "u1", 55, { op: "wipe" }), /Unknown/);
});
