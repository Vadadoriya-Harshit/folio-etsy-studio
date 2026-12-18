import { requestCode } from "../lib/email.js";
import { hash } from "../lib/store.js";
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
  await check("login", { email, password: "wrong-wrong-wrong" }, 401);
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
  assert.deepEqual(await signup("startup"), { email: false });
  await signup("email-code", { email, kind: "signup" }, 503);
  let emailCode;
  const capture = async (to, kind, code) => {
    assert.equal(to, email);
    emailCode = code;
  };
  const input = { email, kind: "signup" };
  assert.ok(await requestCode(db, input, capture));
  assert.equal(await requestCode(db, input, capture), false);
  const creds = { ...input, password, emailCode };
  await signup("login", { ...creds, kind: "reset" }, 401);
  await signup(
    "login",
    { ...creds, emailCode: emailCode === "00000000" ? "11111111" : "00000000" },
    401,
  );
  const enrol = await signup("login", creds);
  await signup("login", creds, 401);
  await signup("list", null, 401);
  const factor = new TOTP({ secret: Secret.fromBase32(enrol.secret) });
  await signup("otp", { code: factor.generate() });
  assert.equal((await signup("list")).seller.email, email);
  async function resend(kind) {
    await db
      .collection("limits")
      .deleteOne({
        _id: hash("send:" + email + ":" + Math.floor(Date.now() / 60000)),
      });
    assert.ok(await requestCode(db, { email, kind }, capture));
    return { email, kind, emailCode, password: random() };
  }
  await signup("login", await resend("signup"), 401);
  const reset = await resend("reset");
  assert.deepEqual(await recovery("login", reset), {});
  await recovery("list", null, 401);
  await signup("list");
  await recovery("otp", {
    code: factor.generate({ timestamp: Date.now() + 30000 }),
  });
  await signup("list", null, 401);
  await recovery("list");
  await signup("login", { email, password }, 401);
  await signup("login", { email, password: reset.password });
  console.log(
    "Self-service signup, code binding, reuse, takeover prevention, reset and session revocation passed",
  );
  const a = await create(),
    b = await create();
  console.log(
    "Invite, mandatory two steps, repeat login, replay and password checks passed",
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
