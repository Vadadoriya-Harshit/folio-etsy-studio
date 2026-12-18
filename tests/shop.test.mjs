import test from "node:test";
import assert from "node:assert/strict";
import { discover, choices, validateDefaults } from "../lib/shop.js";
import { authorize, push } from "../lib/services.js";
const info = {
  shop_id: 54,
  user_id: 12,
  shop_name: "MyPearls",
  currency_code: "INR",
};
test("Etsy login finds and verifies the token owner's shop", async (t) => {
  assert.ok(
    new URL(authorize("state", "challenge")).searchParams
      .get("scope")
      .split(" ")
      .includes("shops_r"),
  );
  const paths = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    paths.push(url.split("/application/")[1]);
    return Response.json(info);
  });
  const a = await discover("12.mock");
  assert.deepEqual(paths, ["users/12/shops", "shops/54"]);
  assert.deepEqual([a.id, a.name, a.currency], ["54", "MyPearls", "INR"]);
  await assert.rejects(discover("15.mock"));
  await assert.rejects(discover("bad"));
});
test("Profile selection checks membership and shop ID, with optional category", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("shipping-profiles"))
      return Response.json({
        results: [{ shipping_profile_id: 66, title: "Standard" }],
      });
    if (url.endsWith("readiness-state-definitions"))
      return Response.json({
        results: [
          {
            readiness_state_id: 33,
            readiness_state: "made_to_order",
            min_processing_days: 2,
            max_processing_days: 5,
          },
        ],
      });
    if (url.endsWith("policies/return"))
      return Response.json({
        results: [{ return_policy_id: 11, accepts_returns: false }],
      });
    if (url.endsWith("seller-taxonomy/nodes"))
      return Response.json({
        results: [
          { id: 2, name: "Jewelry", children: [{ id: 3, name: "Rings" }] },
        ],
      });
    throw Error("unknown endpoint");
  });
  const list = await choices("mock", "54");
  assert.deepEqual(list.errors, {});
  assert.match(list.processing[0].label, /2–5 days/);
  assert.equal(list.category[1].label, "Jewelry / Rings");
  const d = { id: "54", shipping: "66", processing: "33" };
  assert.deepEqual(validateDefaults(d, list, "54"), {
    shipping: "66",
    processing: "33",
  });
  assert.equal(
    validateDefaults({ ...d, returns: "11", category: "3" }, list, "54")
      .returns,
    "11",
  );
  for (const k of ["id", "shipping", "processing", "category", "returns"])
    assert.throws(() => validateDefaults({ ...d, [k]: "9" }, list, "54"));
});
test("Publishing targets only the shop and profiles saved on the approved row", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, { body, method }) => {
    assert.ok(
      url.startsWith("https://api.etsy.com/v3/application/shops/54/listings"),
    );
    if (method === "POST") {
      assert.equal(body.get("shipping_profile_id"), "66");
      assert.equal(body.get("readiness_state_id"), "33");
      assert.equal(body.get("return_policy_id"), "11");
    }
    return Response.json({ listing_id: 1, state: "active" });
  });
  const row = {
    shop: { id: "54", shipping: "66", processing: "33", returns: "11" },
    title: "Ring",
    description: "Ring",
    tags: [],
    price: 30,
    quantity: 1,
    taxonomy_id: 3,
    who_made: "i_did",
    when_made: "made_to_order",
  };
  await push(row, [], "mock", () => {});
  await assert.rejects(push({ ...row, shop: {} }, [], "mock", () => {}));
});
