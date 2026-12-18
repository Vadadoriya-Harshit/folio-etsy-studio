import test from "node:test";
import assert from "node:assert/strict";
import { configStatus, checkConfig } from "../lib/store.js";
import { createPreviewSession } from "../lib/preview.js";

const validKey = "a".repeat(64);

test("configStatus reports missing or invalid configuration without throwing", () => {
  const prev = {
    MONGODB_URI: process.env.MONGODB_URI,
    APP_KEY: process.env.APP_KEY,
    APP_ORIGIN: process.env.APP_ORIGIN,
  };
  try {
    delete process.env.MONGODB_URI;
    delete process.env.APP_KEY;
    delete process.env.APP_ORIGIN;
    assert.deepEqual(configStatus(), {
      ready: false,
      mongodb: false,
      appKey: false,
      origin: true,
    });
    assert.throws(() => checkConfig(), /Missing configuration/);

    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/folio";
    process.env.APP_KEY = validKey;
    assert.equal(configStatus().ready, true);
    assert.doesNotThrow(() => checkConfig());

    process.env.APP_ORIGIN = "not-a-url";
    assert.equal(configStatus().origin, false);
    assert.equal(configStatus().ready, false);
    assert.throws(() => checkConfig(), /Invalid origin/);
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("createPreviewSession supports upload, edit, approve, simulate publish and remove", async () => {
  const session = createPreviewSession({
    callback: "http://127.0.0.1:3000/api/callback",
    config: { mongodb: false, appKey: false, origin: true },
  });
  const initial = session.list();
  assert.equal(initial.preview, true);
  assert.equal(initial.live, false);
  assert.equal(initial.gated, false);
  assert.deepEqual(initial.items, []);

  const form = new FormData();
  form.append(
    "product",
    JSON.stringify({
      demo: true,
      name: "Silver Ring",
      facts: "Handcrafted silver band",
      price: 42,
      quantity: 3,
      who_made: "i_did",
      when_made: "made_to_order",
    }),
  );
  form.append("images", new File(["fake-jpeg-bytes"], "0.jpg"));

  const created = await session.call("upload", form);
  assert.equal(created.status, "review");
  assert.equal(created.sandbox, true);
  assert.ok(session.photo(created.keys[0]).startsWith("blob:"));
  await assert.rejects(
    session.call("upload", form),
    /already in the workspace/,
  );

  const edited = await session.call("edit", {
    id: created.id,
    rev: created.rev,
    input: {
      ...created,
      title: "Minimalist Silver Ring",
      description: "Clean sterling silver ring",
      tags: ["silver ring"],
    },
  });
  assert.equal(edited.title, "Minimalist Silver Ring");

  const approved = await session.call("approve", {
    id: edited.id,
    rev: edited.rev,
  });
  assert.equal(approved.status, "approved");

  const published = await session.call("publish", {
    id: approved.id,
    rev: approved.rev,
    confirm: true,
  });
  assert.equal(published.status, "simulated");

  await session.call("remove", { id: published.id, rev: published.rev });
  assert.equal(session.list().items.length, 0);
});
