import { test } from "node:test";
import assert from "node:assert/strict";
import { transition, fields } from "../lib/model.js";
import { push } from "../lib/services.js";
const product = {
  shop: { id: "123", shipping: "12", processing: "34" },
  title: "Test",
  description: "Blue vase",
  price: 12.99,
  quantity: 1,
  tags: ["blue vase"],
  taxonomy_id: 1,
  who_made: "i_did",
  when_made: "made_to_order",
  rev: 1,
  status: "review",
};
test("approval is bound to exact version", () => {
  assert.throws(() => transition(product, "publish", 1));
  const approved = transition(product, "approve", 1);
  assert.throws(() => transition(approved, "publish", 1));
  let edited = transition(approved, "edit", 2, {
    ...product,
    title: "New title",
    status: "approved",
    sandbox: false,
  });
  assert.equal(edited.status, "review");
  assert.throws(() => transition(edited, "publish", 3));
  assert.throws(() => transition(edited, "publish", 2));
  let pending = transition(approved, "publish", 2);
  assert.throws(() => transition(pending, "publish", 3));
});
test("invalid prices and duplicate tags fail", () => {
  assert.throws(() => fields.parse({ ...product, price: 0 }));
  assert.throws(() => fields.parse({ ...product, tags: ["Tag", "tag"] }));
});
test("mock Etsy uploads photos before activation", async (t) => {
  let calls = [];
  t.mock.method(globalThis, "fetch", async (url, { method }) => {
    calls.push(method);
    return Response.json({
      listing_id: 45,
      listing_image_id: 12,
      state: "active",
    });
  });
  assert.equal(
    await push(product, [new Uint8Array(), new Uint8Array()], "fake", (id) =>
      assert.equal(id, 45),
    ),
    45,
  );
  assert.deepEqual(calls, ["POST", "POST", "POST", "PATCH"]);
});
test("image failure blocks activation", async (t) => {
  let n = 0;
  t.mock.method(globalThis, "fetch", async () =>
    ++n === 1
      ? Response.json({ listing_id: 2 })
      : new Response("", { status: 400 }),
  );
  await assert.rejects(push(product, [new Uint8Array()], "fake", () => {}));
  assert.equal(n, 2);
});
