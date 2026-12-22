import test from "node:test";
import assert from "node:assert/strict";
import { variants, inventory, confirmInventory } from "../lib/jewellery.js";
import { transition } from "../lib/model.js";
import { push } from "../lib/services.js";
const v = {
  kind: "Ring",
  axes: [
    { name: "Ring size (US)", values: ["6", "7"] },
    { name: "Colour", values: ["Gold tone", "Silver tone"] },
  ],
  rows: [35, 30, 35, 30].map((price, i) => ({
    sku: "R" + i,
    price,
    stock: i === 3 ? 0 : 2,
  })),
};
const base = {
  name: "Ring",
  shop: { id: "123", shipping: "12", processing: "34" },
  title: "Ring",
  description: "Ring",
  quantity: 1,
  price: 30,
  tags: [],
  taxonomy_id: 1,
  who_made: "i_did",
  when_made: "made_to_order",
  status: "approved",
  rev: 1,
};
test("Combinations reset approval, preserve stock and exclude disabled offers", () => {
  const x = transition(base, "variants", 1, v);
  assert.deepEqual([x.status, x.price, x.quantity], ["review", 30, 6]);
  assert.equal(transition(x, "edit", 2, base).quantity, 6);
  assert.throws(() => transition(x, "publish", 2));
  const p = inventory(v, 4);
  assert.deepEqual(p.price_on_property, [514]);
  assert.deepEqual(p.quantity_on_property, [513, 514]);
  assert.equal(p.products[3].offerings[0].is_enabled, false);
  assert.equal(p.products[1].property_values[1].values[0], "Silver tone");
  confirmInventory(p, p);
  assert.throws(() => confirmInventory(p, { products: [] }));
});
test("Reject partial inventory, empty stock and duplicate SKUs", () => {
  for (const rows of [
    v.rows.slice(1),
    v.rows.map((r) => ({ ...r, stock: 0 })),
    v.rows.map((r) => ({ ...r, sku: "DUP" })),
  ])
    assert.throws(() => variants({ ...v, rows }));
});
test("Publish requires matching Etsy inventory before activation", async (t) => {
  let ok = false,
    steps = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (opts.method) steps.push(opts.method); // writes only; property lookup is a read
    if (opts.method === "PUT") {
      assert.ok(url.endsWith("/listings/42/inventory"));
      return Response.json(ok ? JSON.parse(opts.body) : { products: [] });
    }
    return Response.json({
      listing_id: 42,
      listing_image_id: 1,
      state: "active",
    });
  });
  const run = () =>
    push({ ...base, ...variants(v) }, [new Uint8Array()], "fake", () => {});
  await assert.rejects(run());
  assert.deepEqual(steps, ["POST", "POST", "PUT"]);
  ok = true;
  steps = [];
  assert.equal(await run(), 42);
  assert.deepEqual(steps, ["POST", "POST", "PUT", "PATCH"]);
});
