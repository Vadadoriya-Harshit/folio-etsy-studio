import test from "node:test";
import assert from "node:assert/strict";
import { push } from "../lib/services.js";

test("Etsy draft is created without activating it", async (t) => {
  const writes = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    writes.push(opts.method);
    return Response.json({ listing_id: 42, listing_image_id: 1 });
  });
  const row = {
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
    asDraft: true,
  };
  assert.equal(await push(row, [new Uint8Array()], "fake", () => {}), 42);
  assert.ok(!writes.includes("PATCH"));
});
