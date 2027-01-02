import { quotaStatus } from "../../../lib/gemini-meter";
import { planPhoto } from "../../../lib/single-photo";
import { readAIStatus } from "../../../lib/ai-status.js";
import { systemHealth } from "../../../lib/system-health";
import { consoleAllowed, readConsole } from "../../../lib/server-console";
import { logsEnabled, readLogs, recordLog, importLog } from "../../../lib/application-logs";
import {
  input as etsyInput,
  beginSetup,
  finishSetup,
  savedApp,
} from "../../../lib/etsy-app";
import { diagnostic, uploadTrace } from "../../../lib/request-diagnostics";
import { uploadError } from "../../../lib/upload-error";
import { lightFolderBytes } from "../../../lib/lanes";
import { createDispatcher, routeFolder } from "../../../lib/import-dispatch";
import { bulkAction, ingest, editPhoto } from "../../../lib/bulk-server";
import {
  discover,
  choices,
  categories,
  validateDefaults,
} from "../../../lib/shop";
import { sales } from "../../../lib/sales";
import { orders } from "../../../lib/orders";
import { production } from "../../../lib/production";
import { insights } from "../../../lib/insights";
import { manage } from "../../../lib/manage";
import { photos as listingPhotos, addPhotos, removeListingPhoto } from "../../../lib/photos";
import { trending } from "../../../lib/trending";
import { finance } from "../../../lib/finance";
import { webTrends, REGIONS } from "../../../lib/webtrends";
import { z } from "zod";
import { variants, styles } from "../../../lib/jewellery";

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
  nameFolder, checkMarks,
} from "../../../lib/services";
// a small server has little memory: a 30 MB folder upload costs about three times that while it is decoded
const dispatchImport = createDispatcher(process.env);
// Folders with a video can go to their own worker (a second small service used only for them)
const dispatchVideo = createDispatcher({
  ...process.env,
  IMPORT_WORKER_URL: process.env.IMPORT_VIDEO_WORKER_URL,
  IMPORT_WORKER_KEY: process.env.IMPORT_VIDEO_WORKER_KEY || process.env.IMPORT_WORKER_KEY,
  IMPORT_WORKER_SLOTS: process.env.IMPORT_VIDEO_WORKER_SLOTS || process.env.IMPORT_WORKER_SLOTS,
});
let ingestBusy = 0;
const ingestWaiting = [];
const ingestMax = Math.max(1, Math.min(6, Number(process.env.INGEST_PARALLEL) || 4));
async function ingestSlot() {
  if (ingestBusy >= ingestMax) await new Promise((ok) => ingestWaiting.push(ok));
  else ingestBusy++;
  let once = false;
  return () => {
    if (once) return;
    once = true;
    const next = ingestWaiting.shift();
    if (next) next();
    else ingestBusy--;
  };
}

export const runtime = "nodejs";
import {
  database,
  configStatus,
  later,
  limit,
  exclusive,
  audit,
} from "../../../lib/store";
import { session, begin, finish, LoginThrottled, LoginBusy } from "../../../lib/auth";
import {
  workspace,
  link,
  verify,
  configured,
  saveDefaults,
  records,
} from "../../../lib/workspace";
import { storePhoto, readPhoto, removePhotos } from "../../../lib/media";
const e = process.env;
const json = (v, status = 200) =>
  NextResponse.json(v, { status, headers: { "Cache-Control": "no-store" } });
const fail = (message, status = 400) => json({ error: message }, status);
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
function validHost(r) {
  try {
    return r.headers.get("host") === new URL(origin).host;
  } catch {
    return false;
  }
}
const denied = () => fail("Sign in required", 401);
function configSummary(status = configStatus()) {
  const cloud = [
    e.CLOUDINARY_CLOUD_NAME,
    e.CLOUDINARY_API_KEY,
    e.CLOUDINARY_API_SECRET,
  ];
  return {
    mongodb: status.mongodb,
    appKey: status.appKey,
    origin: status.origin,
    etsy: configured(),
    https: callback.startsWith("https://"),
    gemini: !!e.GEMINI_API_KEY,
    live,
    cloudinary: cloud.every(Boolean)
      ? "configured"
      : cloud.some(Boolean)
        ? "incomplete"
        : "off",
  };
}
function stageFor(r, db, owner) {
  const job = r.headers.get("x-job");
  return async (message) => {
    if (/^[a-z0-9-]{36}$/i.test(job || ""))
      await db
        .collection("progress")
        .updateOne(
          { _id: hash(owner + job), owner },
          { $set: { message, expires: later(1800) } },
          { upsert: true },
        );
  };
}
const signin = (db, r) => session(db, r.cookies.get("folio")?.value);
export async function GET(r, { params }) {
  const { action } = await params;
  const status = configStatus();
  if (action === "health") return json({ ok: true });
  if (action === "startup") {
    const missing = [
      !status.mongodb && "MONGODB_URI",
      !status.appKey && "APP_KEY",
      (!status.origin || !validHost(r)) && "APP_ORIGIN",
    ].filter(Boolean);
    if (missing.length) return json({ missing, config: configSummary(status) });
    try {
      await (await database()).command({ ping: 1 });
    } catch {
      return fail(
        "The studio database is unavailable. Please try again shortly.",
        503,
      );
    }
    return json({ ready: true });
  }
  if (!status.ready) return fail("Studio setup required", 503);
  if (!validHost(r)) return fail("Invalid host", 403);
  try {
    const db = await database();
    const user = await signin(db, r);
    if (!user) return denied();
    const { owner, email } = user;
    if (action === "progress") {
      const job = r.nextUrl.searchParams.get("job");
      const entry = await db.collection("progress").findOne({
        _id: hash(owner + job),
        owner,
        expires: { $gt: new Date() },
      });
      return json({ message: entry?.message });
    }
    if (action === "callback") {
      const p = r.nextUrl.searchParams,
        nonce = r.cookies.get("oauth")?.value;
      const redirect = (reason) =>
        cookie(
          NextResponse.redirect(origin + "/?oauth=" + reason),
          "oauth",
          "",
          0,
        );
      const auth =
        nonce &&
        (await db.collection("oauth").findOneAndDelete({
          _id: hash(nonce),
          owner,
          session: user.session,
          state: p.get("state"),
          expires: { $gt: new Date() },
        }));
      if (!auth || !p.get("code")) return redirect("failed");
      try {
        return await exclusive(db, owner, async () => {
          const ctx = await workspace(db, owner);
          const { app, verifier, custom } = finishSetup(auth, ctx);
          const t = await token(
            {
              grant_type: "authorization_code",
              redirect_uri: callback,
              code: p.get("code"),
              code_verifier: verifier,
            },
            app,
          );
          const account = await discover(t.access, app);
          if (ctx.connected && ctx.shop.id !== account.id)
            return redirect("mismatch");
          if (!(await signin(db, r))) return redirect("failed");
          await link(db, owner, account, t, custom ? app : undefined);
          return redirect("linked");
        });
      } catch {
        return redirect("failed");
      }
    }
    const ctx = await workspace(db, owner),
      items = records(db, owner, ctx);
    if (action === "photo") {
      const k = r.nextUrl.searchParams.get("key");
      if (
        !/^[a-zA-Z0-9_-]{43}$/.test(k || "") ||
        (!(await items.canSee(k)) &&
          !(await db
            .collection("bulk")
            .findOne(
              { owner, shop: ctx.shop.id, keys: k },
              { projection: { _id: 1 } },
            )))
      )
        return fail("Missing photo", 404);
      const raw = await readPhoto(db, owner, k);
      const image = r.nextUrl.searchParams.has("thumb")
        ? await sharp(raw).resize(112, 112).jpeg({ quality: 78 }).toBuffer()
        : raw;
      return new Response(image, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private, no-store",
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      });
    }
    if (action === "video") {
      const id = r.nextUrl.searchParams.get("id") || "";
      const row = /^[\w-]{6,64}$/.test(id)
        ? await db.collection("bulk").findOne({ owner, shop: ctx.shop.id, _id: id }, { projection: { video: 1 } })
        : null;
      if (!row?.video) return fail("No video", 404);
      const bytes = Buffer.from(row.video.buffer || row.video);
      const mov = bytes.subarray(8, 12).toString() === "qt  ";
      const range = /bytes=(\d*)-(\d*)/.exec(r.headers.get("range") || "");
      const start = range?.[1] ? Math.min(+range[1], bytes.length - 1) : 0;
      const end = range?.[2] ? Math.min(+range[2], bytes.length - 1) : bytes.length - 1;
      return new Response(range ? bytes.subarray(start, end + 1) : bytes, {
        status: range ? 206 : 200,
        headers: {
          "Content-Type": mov ? "video/quicktime" : "video/mp4",
          "Accept-Ranges": "bytes",
          ...(range ? { "Content-Range": "bytes " + start + "-" + end + "/" + bytes.length } : {}),
          "Cache-Control": "private, no-store",
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      });
    }
    if (action !== "list") return fail("Unknown route", 404);
    return json({
      templates:
        (await db.collection("templates").findOne({ owner, shop: ctx.shop.id }))
          ?.list || [],
      seller: { email, id: owner },
      applicationLogs: logsEnabled(),
      serverConsole: consoleAllowed(owner),
      items: await items.list(),
      live,
      shop: ctx.shop,
      ai: !!e.GEMINI_API_KEY,
      connected: ctx.connected,
      configured: !!ctx.custom || configured(),
      savedApp: !!ctx.custom,
      callback,
      gated: true,
      config: configSummary(status),
    });
  } catch {
    return fail(
      "Studio unavailable. Check server configuration and MongoDB.",
      503,
    );
  }
}
async function upload(r, db, owner, ctx, items, readForm, mark) {
  const stage = stageFor(r, db, owner);
  const target = ctx.shop;
  if (live && (!ctx.connected || !target.shipping || !target.processing))
    return fail(
      "Connect Etsy and save shop defaults before adding live products.",
    );
  await stage("Reading product details");
  const f = await readForm(),
    files = f.getAll("images");
  if (!files.length || files.length > 10) return fail("Choose 1–10 images.");
  mark("image analysis");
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
    await stage("Preparing photo " + (keys.length + 1) + " of " + files.length);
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
    practice = !live && !ctx.connected;
  if (demo && ctx.connected)
    return fail("Sample imports are disabled while connected.");
  const photoId = hash([...keys].sort().join("|"));
  const id = hash(JSON.stringify([ctx.shop.id, demo, practice, live, photoId]));
  if (await items.find(id))
    return fail("These photos are already in the workspace.");
  let row = {
    ...p,
    id,
    keys,
    title: p.name,
    description: p.facts,
    tags: [],
    rev: Date.now(),
    status: "review",
    taxonomy_id: p.taxonomy_id ?? Number(ctx.shop.category || 0),
    ai: false,
    shop: ctx.shop,
    demo,
    practice,
    sandbox: !live || demo,
  };
  if (e.GEMINI_API_KEY && f.get("sample") !== "yes") {
    try {
      mark("AI writing");
      await stage("Gemini is writing the title, description and tags");
      Object.assign(row, await generate(row, images[0]), { ai: true });
    } catch {
      row.warning =
        "AI unavailable. Review the original details and edit manually.";
    }
  }

  if (await items.duplicate(row))
    row.warning = "Duplicate description. Edit before approval.";
  mark("photo storage");
  await stage("Saving private photos");
  row.keys = [];
  try {
    for (const bytes of images)
      row.keys.push(await storePhoto(db, owner, bytes));
    await items.add(row);
  } catch (err) {
    await removePhotos(db, owner, row.keys);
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
    return fail("Invalid origin", 403);
  const { action } = await params;
  let stageName = "session", logScope, logDb, operation;
  const trace = action === "bulk-upload" ? uploadTrace(r.headers) : "";
  async function readJSON() {
    stageName = "read JSON";
    const value = await r.json();
    if (action === "bulk" || action === "manage") operation = value?.op;
    stageName = "execute";
    return value;
  }
  async function readForm() {
    stageName = "read multipart data";
    const form = await r.formData();
    if (action === "edit-photo" || action === "single-photo") operation = form.get("op");
    stageName = "execute";
    return form;
  }
  const started = Date.now();
  const length = Number(r.headers.get("content-length"));
  if (
    !length ||
    length >
      (["upload", "bulk-upload", "edit-photo", "single-photo", "listingphotos"].includes(action)
        ? 32 * 1024 * 1024
        : action === "bulk"
          ? 4 * 1024 * 1024
          : ["name-folder","check-marks"].includes(action)
            ? 8 * 1024 * 1024
            : 64000)
  )
    return fail("Request too large or missing length.", 413);
  try {
    const db = await database();
    if (action === "login") {
      const input = await readJSON();
      const result = await begin(db, input);
      if (!result) {
        if (input.kind === "signup")
          return fail("Couldn’t create an account. If you already registered, choose Sign in.", 401);
        if (input.kind === "reset")
          return fail("Check your studio email and most recent recovery key.", 401);
        if (input.invite)
          return fail("This invitation is invalid or expired. Request a new one.", 401);
        return fail(
          "Couldn’t sign in. Check your studio email and studio password, or use Forgot password.",
          401,
        );
      }
      const { challenge, ...details } = result;
      return cookie(json(details), "challenge", challenge, 300);
    }
    if (action === "otp") {
      const sid = await finish(
        db,
        r.cookies.get("challenge")?.value,
        await readJSON(),
      );
      if (!sid)
        return fail(
          "Code invalid, used or expired. Try the next code or sign in again.",
          401,
        );
      return cookie(
        cookie(json({ ok: true }), "challenge", "", 0),
        "folio",
        sid,
        28800,
      );
    }
    const user = await signin(db, r);
    if (!user || r.headers.get("x-seller") !== user.owner) return denied();
    const { owner } = user;
    logDb = db;
    stageName = "execute";
    if (action === "gemini-quota") {
      if (!(await limit(db, "gemini-quota:" + owner, 24, 60))) return fail("Refresh in a minute.", 429);
      return json(await quotaStatus(db,consoleAllowed(owner)));
    }
    if (action === "system-health") {
      if (!consoleAllowed(owner)) return fail("Unknown route", 404);
      if (!(await limit(db, "health:" + owner, 18, 60))) return fail("Wait a minute before refreshing.", 429);
      return json(await systemHealth(db));
    }
    if (action === "server-console") {
      if (!consoleAllowed(owner)) return fail("Unknown route", 404);
      if (!(await limit(db, "console:" + owner, 24, 60))) return fail("Wait a minute before refreshing.", 429);
      const output = await readConsole(owner, await readJSON());
      return output.error ? fail(output.error, output.status) : json(output);
    }
    if (action === "ai-status") {
      if (!logsEnabled()) return fail("Unknown route", 404);
      if (!(await limit(db, "ai-status:" + owner, 24, 60))) return fail("Wait a minute before refreshing.", 429);
      const ctx = await currentWorkspace();
      const batch = (await readJSON())?.batch;
      if (typeof batch !== "string" || batch.length > 90) return fail("Invalid batch", 400);
      return json(await readAIStatus(db, { owner, shop: ctx.shop.id }, batch));
    }
    if (action === "application-logs") {
      if (!logsEnabled()) return fail("Unknown route", 404);
      if (!(await limit(db, "logs:" + owner, 30, 60))) return fail("Please wait before refreshing.", 429);
      const ctx = await currentWorkspace();
      return json(await readLogs(db, { owner, shop: ctx.shop.id }));
    }
    if (action === "session") return json({ ok: true });
    if (action === "logout") {
      await db.collection("oauth").deleteMany({ owner, session: user.session });
      await db.collection("sessions").deleteOne({ _id: user.session, owner });
      return cookie(json({}), "folio", "", 0);
    }
    if (action === "bulk" || action === "bulk-upload" || action === "edit-photo") {
      if (!(await limit(db, "bulk:" + owner, 850, 60)))
        return fail("Slow down and resume in a minute.", 429);
      stageName = "workspace";
      const [ctx, uploadAllowed] = await Promise.all([
        currentWorkspace(),
        action === "bulk-upload" ? limit(db, "photos:" + owner, 1500, 3600) : true,
      ]);
      logScope = { owner, shop: ctx.shop.id };
      if (action === "edit-photo") {
        if (length > 9 * 1024 * 1024) return fail("Photo too large. Choose an image up to 8 MB.", 413);
        if (!(await limit(db, "photos:" + owner, 1500, 3600))) return fail("Photo limit reached. Retry later.", 429);
        const release = await ingestSlot();
        try {
          const result = await editPhoto(db, logScope, await readForm());
          void recordLog(db, logScope, "main", "edit", "info", Date.now() - started);
          return json(result);
        } finally { release(); }
      }
      if (action === "bulk-upload") {
        if (!uploadAllowed)
          return fail("Upload quota reached. Resume later.", 429);
        // only a few uploads are held in memory at once (a folder can be 30 MB); the rest wait their turn
        // near the memory limit the server would be restarted by the host: ask the browser to wait instead
        if (process.memoryUsage().rss / 1048576 > (Number(process.env.MEMORY_GUARD_MB) || 400)) {
          void recordLog(db, logScope, "main", "busy", "warning");
          return fail("The server is busy. Retrying in a moment.", 503);
        }
        stageName = "wait for slot";
        let release = await ingestSlot(), held = true;
        // while a worker has the folder this server keeps no import slot, so the workers add to the speed
        const free = () => { if (held) { held = false; release(); } };
        try {
          const form = await readForm();
          stageName = "worker dispatch";
          const scope = { owner, shop: ctx.shop.id };
          const remote = await routeFolder(db, scope, form, ingestBusy > 1, free,
            dispatchVideo, dispatchImport, length > 0 && length <= lightFolderBytes);
          // the worker did not take it: wait for a slot here and import it locally
          if (!remote && !held) { release = await ingestSlot(); held = true; }
          stageName = "read batch";
          const result = remote || await ingest(db, scope, form, (stage) => {
            stageName = stage;
          });
          void importLog(db, scope, result, Date.now() - started);
          if (trace && !trace.endsWith(".1") && (result.resumed || ["draft","waiting"].includes(result.state))) {
            console.info("[Folio] retry saved api=bulk-upload upload=" + trace + " ms=" + (Date.now() - started));
            void recordLog(db, scope, "main", "retrySaved", "info", Date.now() - started, trace);
          }
          return json(result);
        } finally {
          if (held) release();
        }
      }
      const input = await readJSON();
      if (input.op === "ai") {
        // Start authenticated readiness probes during preflight, before any files arrive.
        if (input.warmVideo === true) void dispatchVideo(db, logScope, null, false);
        if (input.warmImport === true) void dispatchImport(db, logScope, null, false);
      }
      const result = await bulkAction(db, owner, ctx, input);
      // Wake a sleeping worker for rewrites too. No form or ticket is sent.
      if (input.op === "rewrite" && result.updated?.length)
        void dispatchImport(db, logScope, null, false);
      if (["edit", "approve", "publish", "rewrite", "delete"].includes(input.op)) {
        const partial = result.errors?.length;
        void recordLog(db, logScope, "main", partial ? "partial" : input.op,
          partial ? "warning" : "info", Date.now() - started);
      }
      return json(result);
    }
    if (!(await limit(db, "actions:" + owner, 200, 60)))
      return fail("Too many actions. Try again in a minute.", 429);
    if (action === "check-marks") {
      if (length > 1500000) return fail("Preview too large.",413);
      if (!(await limit(db,"marks:"+owner,300,3600))) return fail("Hourly visual check limit reached.",429);
      const image=(await readForm()).get("image");
      if (!image?.size) return fail("Photo required.");
      return json(await checkMarks(Buffer.from(await image.arrayBuffer())));
    }
    if (action === "name-folder") {
      if (!(await limit(db, "namer:" + owner, 300, 3600)))
        return fail("Too many folders named this hour. Try again later.", 429);
      const form = await readForm();
      const files = form.getAll("images").filter((f) => typeof f !== "string" && f.size && f.size <= 3 * 1024 * 1024).slice(0, 2);
      if (!files.length) return fail("Send one or two photos.", 400);
      return json(await nameFolder(await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())))));
    }
    if (action === "categories") {
      const ctx = await currentWorkspace();
      if (!ctx.custom && !configured()) return fail("Set up Etsy first.");
      return json({ options: await categories(savedApp(owner, ctx)) });
    }
    if (action === "connect") {
      if (!origin.startsWith("https://")) return fail("Etsy requires HTTPS.");
      if (length > 2048 || !(await limit(db, "connect:" + owner, 10, 600)))
        return fail("Check the form or try again in a few minutes.", 429);
      const body = await readJSON();
      const parsed = etsyInput.safeParse(body);
      const reuse =
        body && body.constructor === Object && !Object.keys(body).length;
      if (!reuse && (!parsed.success || parsed.data.key === parsed.data.secret))
        return fail("Check your Etsy keystring and shared secret.");
      const credentials = reuse ? undefined : parsed.data;
      return await exclusive(db, owner, async () => {
        const ctx = await currentWorkspace();
        if (!credentials && !ctx.custom && !configured())
          return fail("Enter your Etsy app credentials first.");
        const nonce = random(),
          state = random(),
          verifier = random();
        const auth = {
          _id: hash(nonce),
          owner,
          session: user.session,
          state,
          expires: later(600),
        };
        beginSetup(auth, ctx, credentials, verifier);
        await db
          .collection("oauth")
          .deleteMany({ owner, session: user.session });
        await db.collection("oauth").insertOne(auth);
        return cookie(
          json({
            url: authorize(
              state,
              verifier,
              credentials || savedApp(owner, ctx),
            ),
          }),
          "oauth",
          nonce,
          600,
        );
      });
    }
    async function currentWorkspace() {
      const ctx = await workspace(db, owner);
      if (ctx.shop.id !== (r.headers.get("x-shop") || ""))
        throw Error(
          "Etsy shop changed. Reload the studio and review the destination.",
        );
      return ctx;
    }
    // Several tabs can ask at once. Wait for the short Etsy check instead of failing.
    async function shared() {
      for (let i = 0; ; i++) {
        try {
          return await exclusive(db, owner, async () =>
            verify(db, owner, await currentWorkspace()),
          );
        } catch (e) {
          if (i < 12 && /already running/.test(e.message)) {
            await new Promise((ok) => setTimeout(ok, 400));
            continue;
          }
          throw e;
        }
      }
    }
    if (action === "orders") {
      const { account, access, client } = await shared();
      return json(await orders(access, account, client, await readJSON()));
    }
    if (action === "production") {
      const { account } = await shared();
      if (!(await limit(db, "prod:" + owner, 600, 3600))) return fail("Too many updates. Wait a few minutes.", 429);
      return json(await production(db, owner, account.id, await readJSON()));
    }
    if (action === "trending") {
      if (!(await limit(db, "trend:" + owner, 30, 600))) return fail("Too many searches. Wait a few minutes.", 429);
      const { client } = await shared();
      return json(await trending(client, (await readJSON()).topic));
    }
    if (action === "listingphotos") {
      if (!(await limit(db, "lphoto:" + owner, 40, 3600))) return fail("Hourly photo limit reached.", 429);
      const { account, access, client } = await shared();
      const form = await readForm();
      const id = z.string().regex(/^\d{1,20}$/).parse(String(form.get("id")));
      if (form.has("remove")) {
        return exclusive(db, owner, async () => {
          const image = z.string().regex(/^\d{1,20}$/).parse(form.get("remove"));
          const photos = await removeListingPhoto(access, account, client, id, image, form.get("confirm")==="yes");
          await audit(db, owner, "listing-photo-removed").catch(()=>{});
          return json({photos});
        });
      }
      const files = form.getAll("photo").filter((f) => typeof f !== "string");
      if (!files.length) return json({ photos: await listingPhotos(access, account, client, id) });
      const out = await addPhotos(access, account, client, id, files, form.get("mine") === "yes");
      await audit(db, owner, "listing-photos-added").catch(() => {});
      return json({ ...out, photos: await listingPhotos(access, account, client, id) });
    }
    if (action === "finance") {
      const { account, access, client } = await shared();
      return json(await finance(access, account, client, await readJSON()));
    }
    if (action === "webtrends") {
      const body = await readJSON();
      const region = String(body.region || "world");
      if (!REGIONS[region]) return fail("Choose a listed region.");
      const today = new Date().toISOString().slice(0, 10),
        key = "webtrends:" + region + ":" + today,
        col = db.collection("webtrends");
      const hit = await col.findOne({ _id: key });
      if (hit && !body.refresh) return json({ ...hit.value, cached: true });
      if (!(await limit(db, "webtrends:" + owner, 6, 86400))) return hit ? json({ ...hit.value, cached: true, note: "Daily refresh limit reached." }) : fail("Daily web trends limit reached. Try tomorrow.", 429);
      const value = await webTrends(region);
      await col.updateOne({ _id: key }, { $set: { value, expires: later(172800) } }, { upsert: true });
      return json(value);
    }
    if (action === "manage") {
      const { account, access, client } = await shared();
      const body = await readJSON();
      try {
        const out = await manage(access, account, client, body);
        if (body.op === "update") await audit(db, owner, "listing-edited").catch(() => {});
        if (body.op === "delete") {
          await audit(db, owner, "draft-deleted").catch(() => {});
          // the same product may sit in Products as "Etsy draft": drop that record too
          const gone = await db.collection("bulk").find({ owner, shop: { $in: [account.id, String(account.id), Number(account.id)] }, asDraft: true, etsyId: { $in: [out.deleted, Number(out.deleted)] } }, { projection: { keys: 1 } }).toArray().catch(() => []);
          for (const g of gone) {
            await db.collection("bulk").deleteOne({ _id: g._id }).catch(() => {});
            await removePhotos(db, owner, g.keys || []).catch(() => {});
          }
        }
        return json(out);
      } catch (e) {
        if (e.risks) return json({ error: e.message, risks: e.risks }, 422);
        throw e;
      }
    }
    if (action === "insights") {
      const { account, access, client } = await shared();
      return json(await insights(access, account, client));
    }
    if (action === "sales") {
      const { account, access, client } = await shared();
      return json(await sales(access, account, client));
    }
    const body = ["upload","single-photo"].includes(action) ? null : await readJSON();
    return await exclusive(db, owner, async () => {
      const ctx = await currentWorkspace();
      if (action === "templates") {
        const value = z.string().max(1200);
        const list = z
          .array(
            z.object({
              title: value,
              kind: z.enum(Object.keys(styles)),
              label: value,
              sizes: value,
              colours: value,
              extras: z.record(
                z.string().regex(/^\[/),
                z.union([value, z.number()]),
              ),
            }),
          )
          .max(80)
          .parse(body.list);
        await db
          .collection("templates")
          .updateOne(
            { _id: hash(owner + ":" + ctx.shop.id), owner, shop: ctx.shop.id },
            { $set: { list } },
            { upsert: true },
          );
        return json({ ok: true });
      }
      if (action === "disconnect") {
        await db.collection("oauth").deleteMany({ owner });
        await db.collection("accounts").deleteOne({ _id: owner });
        await audit(db, owner, action);
        return json({});
      }
      if (["verify", "defaults"].includes(action)) {
        const { account, access, client } = await verify(db, owner, ctx);
        const options = await choices(access, account.id, client);
        if (action === "defaults") {
          const values = validateDefaults(body, options, account.id);
          if (
            (ctx.shop.returns && options.errors.returns) ||
            (ctx.shop.category && options.errors.category)
          )
            return fail("Refresh Etsy settings first.");
          ctx.shop = await saveDefaults(db, owner, account, values);
          await audit(db, owner, action);
        }
        return json({ account, options, shop: ctx.shop });
      }
      const items = records(db, owner, ctx);
      logScope = { owner, shop: ctx.shop.id };
      if (action === "single-photo") {
        if (!(await limit(db, "single-photo:"+owner, 180, 3600))) return fail("Hourly photo limit reached.",429);
        const form = await readForm();
        const old = await items.find(form.get("id"));
        const {next, oldKey, file, index} = planPhoto(old, form);
        let added;
        if (file) {
          const source = sharp(Buffer.from(await file.arrayBuffer()), {limitInputPixels:40000000});
          const meta = await source.metadata().catch(()=>null);
          if (!["jpeg","png","webp"].includes(meta?.format)) return fail("Use JPG, PNG or WebP.");
          const bytes = await source.rotate().resize(2600,2600,{fit:"inside",withoutEnlargement:true})
            .flatten({background:"#fff"}).jpeg({quality:91}).toBuffer().catch(()=>null);
          if (!bytes) return fail("Could not read this photo.");
          added = await storePhoto(db,owner,bytes);
          next.keys[index] = added;
        }
        try {
          await items.change(next,old.rev);
        } catch (err) {
          if (added && /^Version changed/.test(err.message)) await removePhotos(db,owner,[added]);
          throw err;
        }
        if (oldKey) await removePhotos(db,owner,[oldKey]).catch(()=>console.warn("Single photo cleanup pending"));
        await audit(db,owner,"single-photo-updated").catch(()=>{});
        return json(next);
      }
      if (action === "upload") {
        if (!(await limit(db, "upload:" + owner, 60, 3600)))
          return fail("Hourly upload limit reached.", 429);
        const result = await upload(r, db, owner, ctx, items, readForm, name => { stageName = name; });
        void recordLog(db, logScope, "main", result.ok ? "single" : "error", result.ok ? "info" : "error", Date.now() - started);
        if (result.ok) await audit(db, owner, action);
        return result;
      }
      const { id, rev, input, confirm } = body;
      const old = await items.find(id);
      if (!old) return fail("Listing not found.", 404);
      if (
        action === "remove" &&
        old.rev === rev &&
        ["review", "approved", "simulated"].includes(old.status)
      ) {
        if (!(await items.remove(old))) return fail("Refresh and try again.");
        await removePhotos(db, owner, old.keys);
        await audit(db, owner, action);
        return json({});
      }
      if (action === "approve" && (await items.duplicate(old)))
        return fail("Duplicate description. Edit before approval.");
      const row = transition(old, action, rev, input);
      if (action === "edit") delete row.warning;
      if (action === "publish" && confirm !== true)
        return fail("Confirmation required");
      if (action !== "publish" || row.sandbox) {
        if (action === "publish") row.status = "simulated";
        await items.change(row, rev);
        void recordLog(db, logScope, "main", action === "publish" ? "simulated" : action);
        await audit(db, owner, action === "publish" ? "simulated" : action);
        return json(row);
      }
      if (
        !live ||
        !ctx.connected ||
        !row.taxonomy_id ||
        !ctx.shop.shipping ||
        !ctx.shop.processing
      )
        return fail("Check live mode, shop defaults and category.");
      const matches = await db.collection("bulk").find(
        {
          owner,
          shop: ctx.shop.id,
          state: { $in: ["publishing", "published", "check"] },
        },
        { projection: { fingerprint: 1 } },
      );
      for await (const match of matches)
        if (
          hash(
            JSON.stringify([
              ctx.shop.id,
              false,
              false,
              true,
              match.fingerprint,
            ]),
          ) === row.id
        )
          return fail("Duplicate product in bulk studio.");
      const stage = stageFor(r, db, owner);
      stageName = "verify shop";
      await stage("Verifying Etsy shop and owner");
      const { account, access, client } = await verify(db, owner, ctx);
      if (
        !account.active ||
        JSON.stringify(ctx.shop) !== JSON.stringify(row.shop) ||
        input?.member !== account.member ||
        input?.id !== account.id ||
        input?.name !== account.name
      )
        return fail("Etsy destination changed. Review again.");
      const photos = await Promise.all(
        row.keys.map((k) => readPhoto(db, owner, k)),
      );
      if (!(await signin(db, r))) return denied();
      row.destination = account;
      await items.change(row, rev);
      try {
        stageName = "publish listing";
        await push(
          row,
          photos,
          access,
          async (etsyId) => {
            row.etsyId = etsyId;
            await items.change(row, row.rev);
          },
          stage,
          client,
        );
        row.status = "published";
      } catch {
        row.status = "check";
        row.warning =
          "Check Etsy Shop Manager before retrying. This record is locked to prevent duplicates.";
      }
      await items.change(row, row.rev);
      void recordLog(db, logScope, "main", row.status, row.status === "published" ? "info" : "warning", Date.now() - started);
      await audit(db, owner, row.status);
      return json(row);
    });
  } catch (err) {
    const elapsed = Date.now() - started;
    const info = diagnostic({ action, op: operation, stage: stageName, elapsed, err,
      disconnected: r.signal.aborted, trace, length });
    if (logScope) void recordLog(logDb, logScope, "main", info.code,
      info.interrupted ? "warning" : "error", elapsed, info.detail);
    if (info.interrupted || info.timeout) {
      if (info.interrupted) console.info(info.message);
      else console.warn(info.message);
      // Only the existing duplicate-safe bulk uploader retries a 503 automatically.
      return fail(info.reading ? "Request interrupted while receiving data." :
        "Request interrupted. Check the saved status before trying again.", 503);
    }
    if (action === "bulk-upload") {
      const [status, message] = uploadError(err);
      console.warn(info.message, "status=" + status, message);
      return fail(message + " (" + stageName + ")", status);
    }
    if (err instanceof LoginThrottled)
      return fail("Too many attempts. Wait 10 minutes before trying again.", 429);
    if (err instanceof LoginBusy)
      return fail("Sign-in is busy. Try again in a few seconds.", 503);
    if (err.expose) return fail(err.message);
    if (err.name === "ZodError" || err instanceof SyntaxError)
      return fail("Check the required fields and try again.");
    if (
      /^(Version|Review|Listing|Already|Reconnect|Etsy|Options)/.test(
        err.message,
      )
    )
      return fail(err.message);
    console.warn(info.message);
    return fail(
      "Unable to complete this action. Check the studio configuration and try again.",
      503,
    );
  }
}
