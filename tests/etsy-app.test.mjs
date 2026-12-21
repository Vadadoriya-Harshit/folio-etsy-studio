import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { beginSetup, finishSetup, input, savedApp } from "../lib/etsy-app.js";
import { link, workspace, verify } from "../lib/workspace.js";
import { authorize } from "../lib/services.js";

process.env.APP_KEY = randomBytes(32).toString("hex");
const app = { key: "exampleApp123", secret: "private-example-456" };
const auth = { owner: "seller", session: "session", state: "state" };
test("Strict setup rejects header delimiters and extra input fields", () => {
  assert.ok(input.safeParse(app).success);
  for (const fields of [
    { secret: "bad\r\nheader" },
    { key: "invalid:key" },
    { secret: "" },
    { owner: "another" },
  ])
    assert.ok(!input.safeParse({ ...app, ...fields }).success);
});
test("Pending credential and PKCE verifier are bound to seller, session and state", () => {
  const pending = { ...auth };
  beginSetup(pending, {}, app, "private-verifier");
  const url = authorize(auth.state, "private-verifier", app);
  assert.ok(!JSON.stringify(pending).includes(app.key));
  assert.doesNotMatch(
    JSON.stringify(pending) + url,
    /private-example-456|private-verifier/,
  );
  assert.equal(new URL(url).searchParams.get("client_id"), app.key);
  assert.deepEqual(finishSetup(pending, {}), {
    app,
    verifier: "private-verifier",
    custom: true,
  });
  for (const field of ["owner", "state", "session", "app"])
    assert.throws(() => finishSetup({ ...pending, [field]: "changed" }, {}));
  assert.throws(() => finishSetup(pending, { revision: "newer" }));
});
test("Shop verification refreshes tokens without losing or sharing credentials", async (t) => {
  let doc;
  const db = {
    collection: () => ({
      updateOne: async (q, u) => {
        if (u.$set) Object.assign(doc, u.$set);
        return { matchedCount: 1 };
      },
      replaceOne: async (q, d) => {
        doc = d;
      },
      insertOne: async () => {},
      findOne: async () => doc,
    }),
  };
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.redirect, "error");
    if (url.endsWith("/oauth/token")) {
      assert.equal(opts.body.get("client_id"), app.key);
      assert.equal(opts.body.get("refresh_token"), "private-refresh");
      return Response.json({
        access_token: "42.new",
        expires_in: 3600,
        refresh_token: "private-next",
      });
    }
    assert.equal(opts.headers["x-api-key"], app.key + ":" + app.secret);
    assert.equal(opts.headers.authorization, "Bearer 42.new");
    return Response.json({
      user_id: 42,
      shop_id: 7,
      shop_name: "A",
      currency_code: "USD",
    });
  });
  await link(
    db,
    "seller",
    { id: "7", name: "A", currency: "USD" },
    { access: "42.old", refresh: "private-refresh", until: 0 },
    app,
  );
  await verify(db, "seller", await workspace(db, "seller"));
  const ctx = await workspace(db, "seller");
  assert.doesNotMatch(JSON.stringify(doc), /private-|exampleApp123|42\.new/);
  assert.deepEqual(savedApp("seller", ctx), app);
  assert.throws(() => savedApp("other", ctx));
  assert.throws(() => savedApp("seller", { ...ctx, shop: { id: "8" } }));
  const pending = { ...auth };
  beginSetup(pending, ctx, undefined, "verifier");
  assert.deepEqual(finishSetup(pending, ctx).app, app);
});
