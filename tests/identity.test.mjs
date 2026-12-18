import test from "node:test";
import assert from "node:assert/strict";
import { verifyShop, push } from "../lib/services.js";
const good = {
  shop_id: 123,
  user_id: 79,
  shop_name: "BluePottery",
  currency_code: "USD",
};
const expected = { id: "123", currency: "USD" };
test("Uses the shop name from Etsy and exposes only the numeric seller ID", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "https://api.etsy.com/v3/application/shops/123");
    return Response.json(good);
  });
  const account = await verifyShop("79.fake", expected);
  assert.equal(account.member, "79");
  assert.equal(account.name, "BluePottery");
  assert.equal(account.active, true);
  assert.ok(!JSON.stringify(account).includes("fake"));
});
test("A different owner, wrong shop or missing identity cannot be verified", async (t) => {
  let reply;
  t.mock.method(globalThis, "fetch", async () => Response.json(reply));
  for (let change of [
    { user_id: 2 },
    { shop_id: 900 },
    { user_id: null },
    { shop_name: "" },
  ]) {
    reply = { ...good, ...change };
    await assert.rejects(verifyShop("79.fake", expected));
  }
  await assert.rejects(verifyShop("fake", expected));
});
test("Reports the real upload phase before each Etsy request", async (t) => {
  const stages = [];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ listing_id: 2, listing_image_id: 3, state: "active" }),
  );
  await push(
    {
      shop: { id: "123", shipping: "12", processing: "34" },
      title: "Vase",
      description: "A ceramic vase",
      tags: [],
      price: 14,
      quantity: 1,
      taxonomy_id: 1,
      who_made: "i_did",
      when_made: "made_to_order",
    },
    [new Uint8Array(), new Uint8Array()],
    "fake",
    () => {},
    (s) => stages.push(s),
  );
  assert.deepEqual(stages, [
    "Creating Etsy draft",
    "Uploading photo 1 of 2",
    "Uploading photo 2 of 2",
    "Activating listing on Etsy",
  ]);
});
