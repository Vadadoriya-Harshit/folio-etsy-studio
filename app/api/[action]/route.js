import {
  discover,
  choices,
  categories,
  validateDefaults,
} from "../../../lib/shop";
import { visible, sales } from "../../../lib/sales";
import { variants } from "../../../lib/jewellery";
import crypto from "node:crypto";
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { NextResponse } from "next/server";
import { product, transition } from "../../../lib/model";
import {
  origin,
  live,
  callback,
  hash,
  random,
  token,
  authorize,
  generate,
  push,
  verifyShop,
} from "../../../lib/services";
export const runtime = "nodejs";
const e = process.env;
let db;
function init() {
  if (db) return;
  process.umask(0o077);
  mkdirSync(".folio", { recursive: true, mode: 0o700 });
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  db = new DatabaseSync(".folio/store.db");
  db.exec(
    "CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY,v TEXT); CREATE TABLE IF NOT EXISTS photos (k TEXT PRIMARY KEY,v BLOB)",
  );
}
const get = (k) =>
  JSON.parse(db.prepare("SELECT v FROM kv WHERE k=?").get(k)?.v || "null");
const put = (k, v) =>
  db.prepare("INSERT OR REPLACE INTO kv VALUES(?,?)").run(k, JSON.stringify(v));
const photo = (k) =>
  Buffer.from(db.prepare("SELECT v FROM photos WHERE k=?").get(k).v);
const json = (v, status = 200) =>
  NextResponse.json(v, { status, headers: { "Cache-Control": "no-store" } });
const fail = (message, status = 400) => json({ error: message }, status);
const gated = () =>
  !!(e.ADMIN_PASSWORD || live || e.GEMINI_API_KEY || e.ETSY_KEY);
function allowed(r) {
  if (!gated()) return true;
  const sid = r.cookies.get("folio")?.value;
  return sid && get("session:" + hash(sid + e.ADMIN_PASSWORD)) > Date.now();
}
function cookie(response, name, value, maxAge) {
  response.cookies.set(name, value, {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  return response;
}
const validHost = (r) => r.headers.get("host") === new URL(origin).host;
const config = () => !!(e.ETSY_KEY && e.ETSY_SECRET);
const activeKey = () => "active:" + hash(e.ETSY_KEY || "demo");
const shop = () => {
  const profile = config() && get(activeKey());
  if (!profile) return { id: "", name: "My Studio", currency: "USD" };
  return { ...profile, ...get("defaults:" + profile.id) };
};
function remember({ id, name, currency }) {
  put(activeKey(), { id, name, currency });
}
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    fn();
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
function saveDefaults(id, defaults) {
  transaction(() => {
    put("defaults:" + id, defaults);
    const current = shop();
    // Rebind editable drafts only, invalidating approvals when their destination settings change.
    const records = db
      .prepare(
        "SELECT k,v FROM kv WHERE k LIKE 'item:%' AND json_extract(v,'$.shop.id')=? AND json_extract(v,'$.status') IN ('review','approved')",
      )
      .all(id);
    for (const { k, v } of records) {
      const row = JSON.parse(v);
      if (row.shop.currency !== current.currency || row.demo || row.practice)
        continue;
      if (
        JSON.stringify(row.shop) === JSON.stringify(current) &&
        (row.taxonomy_id || !current.category)
      )
        continue;
      put(k, {
        ...row,
        shop: current,
        taxonomy_id: row.taxonomy_id || Number(current.category || 0),
        status: "review",
        rev: row.rev + 1,
      });
    }
  });
}
const tokenKey = () => "oauth:" + shop().id + ":" + e.ETSY_KEY;
function cipherKey() {
  return crypto
    .createHash("sha256")
    .update(e.ETSY_SECRET + "|" + tokenKey())
    .digest();
}
function storeToken(value) {
  const iv = crypto.randomBytes(12),
    c = crypto.createCipheriv("aes-256-gcm", cipherKey(), iv);
  const bytes = Buffer.concat([
    c.update(JSON.stringify(value), "utf8"),
    c.final(),
  ]);
  put(
    tokenKey(),
    Buffer.concat([iv, c.getAuthTag(), bytes]).toString("base64"),
  );
}
function readToken() {
  try {
    const buf = Buffer.from(get(tokenKey()), "base64");
    const d = crypto.createDecipheriv(
      "aes-256-gcm",
      cipherKey(),
      buf.subarray(0, 12),
    );
    d.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString(),
    );
  } catch {
    return null;
  }
}
async function verified(t) {
  if (!t || !config()) throw Error("Reconnect Etsy to verify the seller.");
  if (t.until < Date.now() + 60000) {
    t = await token({ grant_type: "refresh_token", refresh_token: t.refresh });
    storeToken(t);
  }
  const account = await verifyShop(t.access, shop()).catch((err) => {
    throw Error(
      err.message.startsWith("Etsy ")
        ? err.message
        : "Etsy verification unavailable. Retry in a moment.",
    );
  });
  remember(account);
  return { account, access: t.access };
}
function stageFor(r) {
  const job = r.headers.get("x-job");
  return (message) => {
    if (!/^[a-z0-9-]{36}$/i.test(job || "")) return;
    db.exec(
      "DELETE FROM kv WHERE k LIKE 'progress:%' AND rowid NOT IN (SELECT rowid FROM kv WHERE k LIKE 'progress:%' ORDER BY rowid DESC LIMIT 75)",
    );
    put("progress:" + job, { message });
  };
}
export async function GET(r, { params }) {
  if (!validHost(r)) return fail("Open " + origin, 403);
  init();
  let { action } = await params;
  if (!allowed(r)) return fail("Sign in required", 401);
  if (action === "progress")
    return json(get("progress:" + r.nextUrl.searchParams.get("job")) || {});
  if (action === "callback") {
    const p = r.nextUrl.searchParams,
      nonce = r.cookies.get("oauth")?.value;
    let auth = nonce && get("auth:" + hash(nonce));
    if (
      !auth ||
      auth.expires < Date.now() ||
      auth.state !== p.get("state") ||
      !p.get("code")
    )
      return NextResponse.redirect(origin + "/?oauth=failed");
    put("auth:" + hash(nonce), null);
    try {
      if (get("busy") > Date.now())
        return NextResponse.redirect(origin + "/?oauth=busy");
      put("busy", Date.now() + 60000);
      try {
        const t = await token({
          grant_type: "authorization_code",
          redirect_uri: callback,
          code: p.get("code"),
          code_verifier: auth.verifier,
        });
        const account = await discover(t.access);
        transaction(() => {
          if (get(activeKey())) put(tokenKey(), null);
          remember(account);
          storeToken(t);
        });
      } finally {
        put("busy", 0);
      }
    } catch {
      return NextResponse.redirect(origin + "/?oauth=failed");
    }
    return NextResponse.redirect(origin + "/?oauth=linked");
  }
  const connected = !!readToken(),
    current = shop().id;
  if (action === "photo") {
    let k = r.nextUrl.searchParams.get("key");
    if (!/^[a-zA-Z0-9_-]{43}$/.test(k)) return fail("Invalid photo");
    try {
      const owners = db
        .prepare(
          "SELECT kv.v FROM kv,json_each(kv.v,'$.keys') j WHERE kv.k LIKE 'item:%' AND j.value=?",
        )
        .all(k);
      if (!owners.some((x) => visible(JSON.parse(x.v), current, connected)))
        return fail("Missing photo", 404);
      return new Response(photo(k), {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private, no-store",
        },
      });
    } catch {
      return fail("Missing photo", 404);
    }
  }
  if (action !== "list") return fail("Unknown route", 404);
  return json({
    items: db
      .prepare("SELECT v FROM kv WHERE k LIKE 'item:%' ORDER BY rowid DESC")
      .all()
      .map((x) => JSON.parse(x.v))
      .filter((x) => visible(x, current, connected)),
    live,
    shop: shop(),
    ai: !!e.GEMINI_API_KEY,
    connected,
    configured: config(),
    callback,
    gated: gated(),
  });
}
async function upload(r) {
  const stage = stageFor(r);
  const target = shop();
  if (live && (!readToken() || !target.shipping || !target.processing))
    return fail(
      "Connect Etsy and save shop defaults before adding live products.",
    );
  stage("Reading product details");
  const f = await r.formData(),
    files = f.getAll("images");
  if (!files.length || files.length > 10) return fail("Choose 1–10 images.");
  let parsed = product.safeParse(JSON.parse(f.get("product")));
  if (!parsed.success)
    return fail(
      "Check product.json • " +
        parsed.error.issues
          .map((x) => x.path.join(".") + " " + x.message)
          .join(", "),
    );
  let p = parsed.data,
    keys = [],
    images = [];
  if (p.variants !== undefined) Object.assign(p, variants(p.variants));
  for (let file of files) {
    stage("Preparing photo " + (keys.length + 1) + " of " + files.length);
    if (!file.size || file.size > 8 * 1024 * 1024)
      return fail("Each photo must be under 8 MB.");
    const pipeline = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 40000000,
    });
    if (!["jpeg", "png", "webp"].includes((await pipeline.metadata()).format))
      return fail("Use JPG, PNG or WebP.");
    let bytes = await pipeline
      .rotate()
      .resize(2600, 2600, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff" })
      .jpeg({ quality: 91 })
      .toBuffer();
    keys.push(hash(bytes));
    images.push(bytes);
  }
  const demo = !!p.demo || f.get("sample") === "yes",
    practice = !live && !readToken();
  if (demo && readToken())
    return fail("Sample imports are disabled while connected.");
  const photoId = hash([...keys].sort().join("|"));
  const previous = get("item:" + photoId);
  if (previous && visible(previous, shop().id, !!readToken()))
    return fail("These photos are already in the workspace.");
  let id = hash(JSON.stringify([shop().id, demo, practice, live, photoId]));
  if (get("item:" + id))
    return fail("These photos are already in the workspace.");
  if (JSON.stringify(target) !== JSON.stringify(shop()))
    return fail("Shop changed. Reload and review your product.");
  let row = {
    ...p,
    id,
    keys,
    title: p.name,
    description: p.facts,
    tags: [],
    rev: Date.now(),
    status: "review",
    taxonomy_id: p.taxonomy_id ?? Number(shop().category || 0),
    ai: false,
    shop: shop(),
    demo,
    practice,
    sandbox: !live || demo,
  };
  if (e.GEMINI_API_KEY && f.get("sample") !== "yes") {
    try {
      stage("Gemini is writing the title, description and tags");
      Object.assign(row, await generate(row, images[0]), { ai: true });
    } catch {
      row.warning =
        "AI unavailable. Review the original details and edit manually.";
    }
  }
  if (JSON.stringify(target) !== JSON.stringify(shop()))
    return fail("Shop changed. Reload and review your product.");
  if (get("item:" + id)) return fail("Duplicate import.");
  if (
    db
      .prepare(
        "SELECT 1 FROM kv WHERE k LIKE 'item:%' AND json_extract(v,'$.shop.id')=? AND coalesce(json_extract(v,'$.demo'),0)=? AND coalesce(json_extract(v,'$.practice'),0)=? AND lower(trim(json_extract(v,'$.description')))=lower(trim(?))",
      )
      .get(shop().id, +demo, +practice, row.description)
  )
    row.warning =
      "Same description as another listing. Edit the copy before approval.";
  stage("Saving preview");
  db.exec("BEGIN IMMEDIATE");
  try {
    keys.forEach((k, i) =>
      db.prepare("INSERT OR IGNORE INTO photos VALUES(?,?)").run(k, images[i]),
    );
    put("item:" + id, row);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return json(row);
}
export async function POST(r, { params }) {
  if (
    !validHost(r) ||
    r.headers.get("origin") !== origin ||
    r.headers.get("x-folio") !== "1"
  )
    return fail("Invalid origin. Open " + origin, 403);
  init();
  let { action } = await params;
  if (
    !(
      Number(r.headers.get("content-length")) <=
      (action === "upload" ? 32 * 1024 * 1024 : 64000)
    ) ||
    !r.headers.has("content-length")
  )
    return fail("Request too large or missing length.");
  try {
    if (action === "login") {
      if ((e.ADMIN_PASSWORD || "").length < 16)
        return fail("Set ADMIN_PASSWORD to 16+ characters and restart.");
      let throttle = get("throttle") || [];
      throttle = throttle.filter((t) => Date.now() - t < 60000);
      if (throttle.length >= 8)
        return fail("Wait one minute before trying again.", 429);
      if ((await r.json()).password !== e.ADMIN_PASSWORD) {
        put("throttle", [...throttle, Date.now()]);
        return fail("Incorrect password.");
      }
      let sid = random();
      put("session:" + hash(sid + e.ADMIN_PASSWORD), Date.now() + 28800000);
      return cookie(json({ ok: true }), "folio", sid, 28800);
    }
    if (!allowed(r)) return fail("Sign in required", 401);
    if (action === "logout") {
      put(
        "session:" + hash(r.cookies.get("folio")?.value + e.ADMIN_PASSWORD),
        0,
      );
      return cookie(json({}), "folio", "", 0);
    }
    if (action === "categories" && config())
      return json({ options: await categories() });
    if (["sales", "verify", "defaults", "disconnect"].includes(action)) {
      const input = action === "defaults" ? await r.json() : null;
      if (get("busy") > Date.now())
        return fail("Another Etsy operation is running. Try again shortly.");
      if (action === "disconnect") {
        transaction(() => {
          put(tokenKey(), null);
          put(activeKey(), null);
        });
        return json({ ok: true });
      }
      put("busy", Date.now() + 150000);
      try {
        const { access, account } = await verified(readToken());
        if (action === "sales")
          return sales(access, account)
            .then(json)
            .catch((err) =>
              fail(
                /^(Etsy|Reconnect)/.test(err.message)
                  ? err.message
                  : "Etsy sales unavailable.",
              ),
            );
        const options = await choices(access, account.id);
        if (action === "defaults") {
          const defaults = validateDefaults(input, options, account.id);
          if (
            (shop().returns && options.errors.returns) ||
            (shop().category && options.errors.category)
          )
            return fail(
              "Refresh Etsy settings before changing your saved choices.",
            );
          saveDefaults(account.id, defaults);
        }
        return json({ account, options, shop: shop() });
      } finally {
        put("busy", 0);
      }
    }
    if (action === "connect" && config()) {
      if (!origin.startsWith("https://"))
        return fail(
          "Etsy requires HTTPS. Configure APP_ORIGIN and the callback URL in Settings.",
        );
      let nonce = random(),
        state = random(),
        verifier = random();
      put("auth:" + hash(nonce), {
        state,
        verifier,
        expires: Date.now() + 600000,
      });
      return cookie(
        json({ url: authorize(state, verifier) }),
        "oauth",
        nonce,
        600,
      );
    }
    if (action === "upload") return await upload(r);
    let { id, rev, input, confirm } = await r.json();
    let key = "item:" + id,
      old = get(key);
    if (!old || !visible(old, shop().id, !!readToken()))
      return fail("Listing not found.");
    if (
      action === "remove" &&
      old.rev === rev &&
      ["review", "approved", "simulated"].includes(old.status)
    ) {
      db.prepare("DELETE FROM kv WHERE k=?").run(key);
      db.exec(
        "DELETE FROM photos WHERE k NOT IN (SELECT j.value FROM kv, json_each(kv.v,'$.keys') j WHERE kv.k LIKE 'item:%')",
      );
      return json({});
    }
    if (
      action === "approve" &&
      db
        .prepare(
          "SELECT 1 FROM kv WHERE k LIKE 'item:%' AND k<>? AND json_extract(v,'$.shop.id')=? AND coalesce(json_extract(v,'$.demo'),0)=? AND coalesce(json_extract(v,'$.practice'),0)=? AND lower(trim(json_extract(v,'$.description')))=lower(trim(?))",
        )
        .get(key, shop().id, +!!old.demo, +!!old.practice, old.description)
    )
      return fail("Duplicate description. Edit the text before approval.");
    let row = transition(old, action, rev, input);
    if (action === "edit") delete row.warning;
    if (action !== "publish") {
      put(key, row);
      return json(row);
    }
    if (confirm !== true) return fail("Confirmation required");
    if (row.sandbox) {
      row.status = "simulated";
      put(key, row);
      return json(row);
    }
    let t = readToken();
    if (
      !live ||
      !config() ||
      !t ||
      !row.taxonomy_id ||
      !shop().shipping ||
      !shop().processing ||
      JSON.stringify(row.shop) !== JSON.stringify(shop())
    )
      return fail(
        "Verify live mode, Etsy connection, category and shop defaults. Reimport if shop settings changed.",
      );
    if (get("busy") > Date.now())
      return fail("Publishing in progress. Try again shortly.");
    put("busy", Date.now() + 600000);
    try {
      const stage = stageFor(r);
      stage("Verifying Etsy shop and owner");
      const { account, access } = await verified(t);
      if (!account.active || account.currency !== row.shop.currency)
        return fail("Check shop availability and currency before publishing.");
      if (
        input?.member !== account.member ||
        input?.name !== account.name ||
        input?.id !== account.id
      )
        return fail(
          "Etsy destination changed. Refresh and confirm the shop again.",
        );
      if (JSON.stringify(row.shop) !== JSON.stringify(shop()))
        return fail("Etsy settings changed. Review the listing again.");
      const current = get(key);
      if (
        current?.rev !== rev ||
        current.status !== "approved" ||
        readToken()?.access !== access
      )
        return fail("Listing or account changed. Review again.");
      row.destination = account;
      put(key, row);
      try {
        await push(
          row,
          row.keys.map(photo),
          access,
          (id) => {
            row.etsyId = id;
            put(key, row);
          },
          stage,
        );
        row.status = "published";
      } catch (err) {
        row.status = "check";
        row.warning =
          (err.message.startsWith("Etsy HTTP") ? err.message + ". " : "") +
          "Check Etsy Shop Manager before any retry. This record is locked to prevent duplicates.";
      }
      put(key, row);
      return json(row);
    } finally {
      put("busy", 0);
    }
  } catch (err) {
    return fail(
      err.name === "ZodError"
        ? "Check title, price, quantity, description and tags."
        : /^(Version|Review|Listing|Already|Reconnect|Etsy|Options)/.test(
              err.message,
            )
          ? err.message
          : "Invalid input. Check file format and try again.",
    );
  }
}
