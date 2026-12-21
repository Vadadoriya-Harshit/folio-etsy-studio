import sharp from "sharp";
// Run against a freshly built server on loopback and a disposable, empty database only.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Secret, TOTP } from "otpauth";
import { database, random, seal, unseal } from "../lib/store.js";
import { invite } from "../lib/auth.js";
import { workspace, link } from "../lib/workspace.js";
const origin = process.env.APP_ORIGIN;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(
  process.env.MONGODB_URI,
  /^mongodb:\/\/127\.0\.0\.1:\d+\/folio_test_\w+$/,
);
assert.ok(
  !process.env.GEMINI_API_KEY &&
    !process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.ETSY_LIVE !== "true",
);
const db = await database();
function client() {
  const cookies = {};
  let seller = "";
  return async (action, body, status = 200) => {
    const multipart = body instanceof FormData;
    const r = await fetch(origin + "/api/" + action, {
      method: body ? "POST" : "GET",
      headers: {
        "x-folio": "1",
        "x-seller": seller,
        origin,
        cookie: Object.entries(cookies)
          .map(([k, v]) => k + "=" + v)
          .join("; "),
      },
      body: !body ? undefined : multipart ? body : JSON.stringify(body),
    });
    for (const entry of r.headers.getSetCookie()) {
      const [k, v] = entry.split(";")[0].split("=");
      cookies[k] = v;
    }
    if (r.status !== status)
      throw Error(
        action +
          " received " +
          r.status +
          " expected " +
          status +
          " " +
          (await r.text()).slice(0, 140),
      );
    if (r.headers.get("content-type").includes("image/jpeg"))
      return r.arrayBuffer();
    const out = await r.json();
    if (out.seller) seller = out.seller.id;
    return out;
  };
}
async function create() {
  const api = client(),
    email = random().slice(0, 10).toLowerCase() + "@example.org",
    password = random();
  const token = await invite(db, email);
  const creds = { email, password, invite: token };
  const setup = await api("login", creds);
  assert.ok(setup.qr.startsWith("data:image/png"));
  await api("list", null, 401);
  const otp = new TOTP({ secret: Secret.fromBase32(setup.secret) });
  const code = otp.generate();
  await api("otp", { code });
  await api("otp", { code }, 401);
  const data = await api("list");
  assert.equal(data.seller.email, email);
  await api("login", creds, 401);
  const check = client();
  const rejected = await check("login", { email, password: "wrong-wrong-wrong" }, 401);
  assert.match(rejected.error, /studio password/);
  assert.doesNotMatch(rejected.error, /choose Sign in|recovery key/i);
  assert.deepEqual(await check("login", { email, password }), {});
  await check("otp", { code }, 401);
  await check("otp", { code: otp.generate({ timestamp: Date.now() + 30000 }) });
  assert.equal((await check("list")).seller.id, data.seller.id);
  return { api, owner: data.seller.id, email };
}
try {
  const signup = client(),
    recovery = client(),
    email = random().slice(0, 10).toLowerCase() + "@example.org",
    password = random();
  assert.deepEqual(await signup("startup"), { ready: true });
  const creds = { email, kind: "signup", password };
  const enrol = await signup("login", creds);
  assert.ok(enrol.qr.startsWith("data:image/png"));
  assert.equal(enrol.recoveryKey.length, 43);
  assert.equal(await db.collection("users").findOne({ email }), null);
  await signup("list", null, 401);
  const competing = client();
  const second = await competing("login", creds);
  const factor = new TOTP({ secret: Secret.fromBase32(enrol.secret) });
  await signup("otp", { code: factor.generate() });
  assert.equal((await signup("list")).seller.email, email);
  await competing(
    "otp",
    { code: new TOTP({ secret: Secret.fromBase32(second.secret) }).generate() },
    401,
  );
  assert.match((await competing("login", creds, 401)).error, /choose Sign in/);
  const reset = {
    email,
    kind: "reset",
    password: random(),
    recoveryKey: enrol.recoveryKey,
  };
  assert.match((await recovery("login", { ...reset, recoveryKey: undefined }, 401)).error, /recovery key/);
  const replacement = await recovery("login", reset);
  assert.ok(
    replacement.recoveryKey && replacement.recoveryKey !== enrol.recoveryKey,
  );
  assert.equal(replacement.secret, undefined);
  await recovery("list", null, 401);
  await signup("list");
  await recovery("otp", {
    code: factor.generate({ timestamp: Date.now() + 30000 }),
  });
  await signup("list", null, 401);
  await recovery("list");
  await signup("login", reset, 401);
  await signup("login", { email, password }, 401);
  await signup("login", { email, password: reset.password });
  console.log(
    "TOTP signup, competing enrollment, recovery key rotation and session revocation passed",
  );
  const a = await create(),
    b = await create();
  console.log(
    "Invite, mandatory two steps, repeat login, replay and password checks passed",
  );
  const batch = "Launch";
  const buildForm = async (i) => {
    const f = new FormData();
    f.append("path", "Rings/Everyday silver ring " + i);
    f.append("batch", batch);
    f.append(
      "settings",
      JSON.stringify({
        category: "123",
        maker: "i_did",
        made: "made_to_order",
        price: "15",
        quantity: "2",
        facts:
          "A classic everyday design with a smooth polished finish for all occasions.",
      }),
    );
    const image = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: i * 2, g: 108, b: 60 },
      },
    })
      .png()
      .toBuffer();
    f.append("images", new Blob([image]), "main.png");
    return f;
  };
  const start = Date.now();
  for (let i = 0; i < 105; i += 3)
    await Promise.all(
      [i, i + 1, i + 2].map(async (n) =>
        a.api("bulk-upload", await buildForm(n)),
      ),
    );
  const load = async () => (await a.api("bulk", { op: "list", batch })).rows;
  assert.equal((await a.api("bulk-upload", await buildForm(1))).resumed, true);
  const batchRows = await load();
  assert.equal(batchRows.length, 105);
  assert.equal(batchRows.filter((x) => x.keys.length).length, 105);
  assert.equal((await b.api("bulk", { op: "list", batch })).rows.length, 0);
  await b.api("photo?key=" + batchRows[0].keys[0], null, 404);
  const refs = (rs) => rs.map((r) => ({ id: r._id, rev: r.rev }));
  const action = async (op, changes) =>
    a.api("bulk", { op, changes, confirm: true });
  assert.equal((await action("publish", refs(batchRows))).updated.length, 0);
  const edits = batchRows.map((r) => ({
    id: r._id,
    rev: r.rev,
    d: { ...r.d, tags: "silver ring, jewelry, silver band" },
  }));
  assert.equal((await action("edit", edits)).updated.length, 105);
  const latest = refs(await load());
  await a.api("bulk", { op: "approve", changes: latest }, 400);
  const approvedBatch = await action("approve", latest);
  assert.equal(
    approvedBatch.updated.length,
    105,
    approvedBatch.errors.slice(0, 2).join(),
  );
  const confirmed = refs(await load());
  assert.equal((await action("publish", confirmed)).updated.length, 105);
  assert.equal((await action("publish", confirmed)).updated.length, 0);
  assert.ok((await load()).every((r) => r.state === "simulated"));
  console.log(
    "105 unique products: import, isolation, resume, edits, approval, simulated publish & replay passed",
    Date.now() - start,
    "ms",
  );
  const form = new FormData();
  form.append(
    "product",
    JSON.stringify({
      name: "Ring",
      facts: "Silver ring",
      price: 20,
      quantity: 1,
      who_made: "i_did",
      when_made: "made_to_order",
    }),
  );
  form.append(
    "images",
    new Blob([await readFile("public/demo/00.jpg")], { type: "image/jpeg" }),
    "ring.jpg",
  );
  const row = await a.api("upload", form);
  assert.equal((await b.api("list")).items.length, 0);
  const key = "photo?key=" + row.keys[0];
  assert.ok((await a.api(key)).byteLength > 0);
  await b.api(key, null, 404);
  const body = { id: row.id, rev: row.rev };
  await b.api("approve", body, 404);
  await b.api("remove", body, 404);
  const approved = await a.api("approve", body);
  await a.api("approve", body, 400);
  assert.equal(
    (await a.api("publish", { ...body, rev: approved.rev, confirm: true }))
      .status,
    "simulated",
  );
  await a.api("templates", {
    list: [
      {
        title: "Test",
        kind: "Ring",
        label: "Size",
        sizes: "6,7",
        colours: "",
        extras: {},
      },
    ],
  });
  assert.equal((await b.api("list")).templates.length, 0);
  assert.equal((await a.api("list")).templates.length, 1);
  console.log(
    "Isolated photos, listings, approval versions, templates and simulated publishing passed",
  );
  await a.api("remove", { id: row.id, rev: approved.rev + 1 });
  await a.api(key, null, 404);
  const box = seal({ test: true }, a.owner);
  assert.throws(() => unseal(box, b.owner));
  const account = { id: "12345", name: "TestShop", currency: "USD" };
  await link(db, a.owner, account, { access: "test" });
  await assert.rejects(link(db, b.owner, account, { access: "test" }));
  assert.equal((await workspace(db, b.owner)).connected, false);
  await a.api("logout", {});
  await a.api("list", null, 401);
  await invite(db, b.email, true);
  await b.api("list", null, 401);
  console.log("Token binding, shop ownership, logout and reset checks passed");
} finally {
  await db.client.close();
}
