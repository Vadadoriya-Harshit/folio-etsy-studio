// Run only against a disposable Mongo database. All provider calls are intercepted.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { database, random } from "../lib/store.js";
assert.match(
  process.env.MONGODB_URI,
  /^mongodb:\/\/127\.0\.0\.1:\d+\/folio_test_\w+$/,
);
assert.ok(!process.env.CLOUDINARY_CLOUD_NAME);
Object.assign(process.env, {
  ETSY_LIVE: "true",
  GEMINI_API_KEY: "mock",
  GEMINI_GAP_MS: "0",
  ETSY_KEY: "mock",
  ETSY_SECRET: "mock",
});
let requests = 0,
  active = 0,
  mode = "ok";
globalThis.fetch = async (url, init) => {
  const json = Response.json;
  if (url.includes("generativelanguage.googleapis.com")) {
    const result = {
      title: "Curved everyday band",
      description:
        "A smooth, open band with simple curves and an understated polished look.",
      tags: ["curved ring", "open band", "ring"],
      category: "Rings",
      alt: ["Curved band"],
    };
    return json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }],
    });
  }
  if (url.endsWith("/shops/54"))
    return json({
      shop_id: 54,
      user_id: 12,
      shop_name: "Studio",
      currency_code: "USD",
    });
  if (url.endsWith("/shipping-profiles"))
    return json({ results: [{ shipping_profile_id: 66, title: "Standard" }] });
  if (url.endsWith("/readiness-state-definitions"))
    return json({
      results: [{ readiness_state_id: 33, readiness_state: "made_to_order" }],
    });
  if (url.endsWith("/policies/return")) return json({ results: [] });
  if (url.endsWith("/seller-taxonomy/nodes"))
    return json({ results: [{ id: 3, name: "Rings" }] });
  if (url.endsWith("/listings") && mode === "limited")
    return new Response("", { status: 429, headers: { "retry-after": "120" } });
  if (url.endsWith("/listings")) return json({ listing_id: ++requests });
  if (url.endsWith("/images")) {
    if (mode === "interrupted") throw Error("Connection dropped");
    return json({ listing_image_id: 5 });
  }
  if (url.endsWith("/inventory")) return json(JSON.parse(init.body));
  if (init.method === "PATCH") {
    active++;
    return json({ state: "active" });
  }
  throw Error("Unexpected provider request");
};
const { ingest, bulkAction, aiJob, publishJob, recover } =
  await import("../lib/bulk-server.js");
const { link, workspace } = await import("../lib/workspace.js");
const db = await database(),
  owner = random(),
  shop = "54",
  scope = { owner, shop },
  c = db.collection("bulk");
try {
  await db
    .collection("users")
    .insertOne({ _id: owner, email: random() + "@example.org" });
  await link(
    db,
    owner,
    { id: shop, name: "Studio", currency: "USD" },
    { access: "12.mock", until: Date.now() + 3600000 },
  );
  const ctx = await workspace(db, owner);
  for (const n of [0, 1]) {
    const form = new FormData();
    form.append("path", "Ring " + n);
    form.append("batch", "Batch");
    form.append(
      "settings",
      JSON.stringify({
        category: "3",
        price: "35",
        maker: "i_did",
        made: "made_to_order",
        shipping: "66",
        processing: "33",
      }),
    );
    form.append(
      "images",
      new Blob([await readFile("public/demo/" + n + "0.jpg")]),
      "main.jpg",
    );
    await ingest(db, scope, form);
  }
  await Promise.all([aiJob(db), aiJob(db), aiJob(db)]);
  const rows = () => c.find(scope).sort({ path: 1 }).toArray();
  assert.ok(
    (await rows()).every((r) => r.ai && r.suggestions.category === "Rings"),
  );
  const action = async (op, changes) =>
    bulkAction(db, owner, ctx, {
      op,
      confirm: true,
      member: "12",
      destination: "54",
      currency: "USD",
      shopName: "Studio",
      changes,
    });
  const refs = async () =>
    (await rows()).map((r) => ({ id: r._id, rev: r.rev }));
  assert.equal((await action("publish", await refs())).updated.length, 0);
  assert.equal((await action("approve", await refs())).updated.length, 2);
  assert.equal(requests, 0);
  assert.equal((await action("publish", await refs())).updated.length, 2);
  mode = "limited";
  await publishJob(db);
  assert.equal(requests, 0);
  assert.equal(await publishJob(db), false);
  await db.collection("limits").deleteOne({ _id: "etsy-paused" });
  await c.updateMany(scope, { $unset: { retryAt: "" } });
  mode = "ok";
  await publishJob(db);
  mode = "interrupted";
  await publishJob(db);
  await recover(db);
  await publishJob(db);
  assert.equal(requests, 2);
  assert.equal(active, 1);
  assert.deepEqual((await rows()).map((r) => r.state).sort(), [
    "check",
    "published",
  ]);
  assert.ok((await rows()).every((r) => r.etsyId));
  console.log(
    "Mock Gemini and Etsy worker passed: approval gate, activation, checkpoint, interrupted write and no replay",
  );
} finally {
  await db.client.close();
}
