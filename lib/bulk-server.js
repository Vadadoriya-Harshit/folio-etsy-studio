import { aiPermit, pauseAI, pausedUntil } from "./ai-queue.js";
import { recordLog } from "./application-logs.js";
import sharp from "sharp";
// no image cache and few libvips threads: the server stays inside a small memory limit
sharp.cache(false);
sharp.concurrency(2);
import { z } from "zod";
import { hash, random, later, exclusive, audit } from "./store.js";
import { live, generate, push } from "./services.js";
import { storePhoto, readPhoto, removePhotos, removePhotoBatch } from "./media.js";
import { workspace, verify } from "./workspace.js";
import { choices } from "./shop.js";
import { keywords, rankTags } from "./market.js";
import { apiHeader } from "./etsy-app.js";
import { basicCopy } from "./fallback.js";
import { photoFlagsOf, AI_FLAG, STOCK_FLAG, SITE_FLAG, COPY_FLAG } from "./photocheck.js";
import { applyChart, guess } from "./pricing.js";
import { addWeight } from "./analyse.js";
import { empty, settings, editable, review, makeListing } from "./batch.js";

const text = z.string().trim().min(1).max(90);
const clock = () => new Date();
// A shop that suddenly shows dozens of new live listings can look like a bot to Etsy's fraud checks. Etsy publishes no
// such number, so this is a cautious default: at most LIVE_DAILY_CAP listings go live per shop in 24 hours (0 turns it off).
// Saving as an Etsy draft is not limited, and drafts can be sent live later, a few at a time.
const liveCap = () => {
  const raw = process.env.LIVE_DAILY_CAP;
  const n = raw === undefined || raw === "" ? 40 : Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 40;
};
export async function liveRoom(c, scope) {
  const cap = liveCap();
  if (!cap) return Infinity;
  const since = new Date(Date.now() - 864e5);
  const used = await c.countDocuments({
    ...scope,
    $or: [
      { state: "published", asDraft: { $ne: true }, publishedAt: { $gte: since } },
      { wentLiveAt: { $gte: since } },
      { state: { $in: ["queued", "checking", "publishing"] }, asDraft: { $ne: true } },
    ],
  });
  return Math.max(0, cap - used);
}
const liveLimitMessage = () => "Daily live limit reached (" + liveCap() + " listings in 24 hours). Save the rest as Etsy drafts and send them live tomorrow.";
const event = (state, message) => ({ state, message, at: clock() });
const history = (state, message) => ({
  history: { $each: [event(state, message)], $slice: -40 },
});
const idSchema = z.string().regex(/^[\w-]{43}$/);
const hasAI = () => !!process.env.GEMINI_API_KEY;
const safe = { projection: { pdf: 0, video: 0, owner: 0, permit: 0, lease: 0, editBatch: 0 } };
async function preparePhoto(f) {
  if (!f.size || f.size > 8388608) throw Error("Empty photo or larger than 8 MB");
  try {
    const raw = Buffer.from(await f.arrayBuffer());
    const flags = photoFlagsOf(raw);
    const src = sharp(raw, { limitInputPixels: 40000000 });
    const meta = await src.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format)) throw Error();
    // Fast path: a JPEG that is already small, upright and has no EXIF (the browser made it that way)
    // is kept as it is. No decode and no second compression, so it is quicker and loses no quality.
    const clean = meta.format === "jpeg" && !meta.exif && !meta.xmp && !meta.iptc && !meta.icc && (meta.orientation || 1) === 1 &&
      meta.width <= 2600 && meta.height <= 2600 && meta.channels === 3;
    const image = clean
      ? raw
      : await src
          .rotate()
          .resize(2600, 2600, { fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#fff" })
          .jpeg({ quality: 91 })
          .toBuffer();
    // stats() reads the original full image even after resize(). Materialise a
    // bounded luminance sample instead, allowing JPEG shrink-on-load.
    const pixels = await sharp(image, { limitInputPixels: 40000000 })
      .resize(160, 160, { fit: "inside", withoutEnlargement: true })
      .greyscale().raw().toBuffer();
    let sum = 0, squares = 0;
    for (const value of pixels) {
      sum += value;
      squares += value * value;
    }
    const low = squares / pixels.length - (sum / pixels.length) ** 2 < 12 ** 2;
    return { image, meta, flags, low };
  } catch {
    throw Error("Invalid photo: " + f.name.slice(0, 100));
  }
}

const photoDisclosure = "Note: some photos in this listing were created or edited with AI tools.";
const knownFlags = values => [AI_FLAG, STOCK_FLAG, SITE_FLAG, COPY_FLAG].filter(f => Array.isArray(values) && values.includes(f));
function photoError(message) { throw Object.assign(Error(message), { expose: true }); }

export async function editPhoto(db, scope, form) {
  const id = idSchema.parse(form.get("id"));
  const rev = z.coerce.number().int().nonnegative().parse(form.get("rev"));
  const op = z.enum(["add", "replace", "remove"]).parse(form.get("op"));
  const c = db.collection("bulk");
  const filter = { ...scope, _id: id, rev, state: { $in: ["draft", "approved", "failed"] }, etsyId: { $in: [null, ""] } };
  const r = await c.findOne(filter, safe);
  if (!r) photoError("This draft changed or is locked. Refresh before editing photos.");
  const keys = [...r.keys], prints = [...r.prints];
  const at = op === "add" ? keys.length : keys.indexOf(form.get("key"));
  if (at < 0) photoError("Choose a photo in this draft.");
  if (op === "remove" && keys.length <= 1) photoError("Replace the last photo instead.");
  if (op === "add" && keys.length >= 10) photoError("A listing can have up to 10 photos.");
  const old = keys[at];
  const lines = (r.d.alt || "").split("\n");
  const alt = keys.map((_, i) => lines[i] || "");
  const flagsByKey = { ...r.flagsByKey };
  // Legacy metadata and visual findings cannot be assigned to one image.
  // Keep those checks until all affected originals have been replaced.
  const mapped = Object.values(flagsByKey).flat();
  const unknown = (r.photoFlags || []).filter(f => !mapped.includes(f) && !r.unassignedFlags?.includes(f));
  const unassigned = [...new Set([...(r.unassignedFlags || []), ...unknown])];
  const originalKeys = unknown.length ? keys.slice() : r.originalKeys || [];
  const candidate = form.get("image");
  let added;
  if (op !== "remove") {
    if (!candidate?.size || candidate.size > 8388608) photoError("Choose a JPG, PNG or WebP up to 8 MB.");
    const x = await preparePhoto(candidate).catch(() => photoError("This photo could not be read. Try another JPG, PNG or WebP."));
    const fingerprint = hash(x.image);
    if (prints.includes(fingerprint)) photoError("This photo is already in the listing.");
    let clientFlags = [];
    try { clientFlags = JSON.parse(form.get("flags") || "[]"); } catch {}
    added = await storePhoto(db, scope.owner, x.image);
    flagsByKey[added] = knownFlags([...x.flags, ...knownFlags(clientFlags)]);
    keys[at] = added;
    prints[at] = fingerprint;
    alt[at] = "";
  } else {
    keys.splice(at, 1);
    prints.splice(at, 1);
    alt.splice(at, 1);
  }
  if (old) delete flagsByKey[old];
  const originals = originalKeys.filter(key => keys.includes(key));
  const remaining = originals.length ? unassigned : [];
  const photoFlags = knownFlags([...remaining, ...Object.values(flagsByKey).flat()]);
  const patch = {
    keys, prints, flagsByKey, originalKeys: originals, unassignedFlags: remaining, photoFlags,
    fingerprint: hash([...prints].sort().join("|")), "d.alt": alt.join("\n").replace(/\n+$/, ""),
    photoOk: false, approval: null, state: "draft", message: "Photos updated · check text and alt text",
  };
  if (!photoFlags.includes(COPY_FLAG)) Object.assign(patch, { photoBrand: "", photoNotice: "", photoKey: "" });
  if (photoFlags.includes(AI_FLAG) && !/\bAI\b/.test(r.d.facts + " " + r.d.description)) {
    patch["d.facts"] = (r.d.facts ? r.d.facts + "\n\n" : "") + photoDisclosure;
    patch.autoPhotoDisclosure = true;
  } else if (!photoFlags.includes(AI_FLAG) && r.autoPhotoDisclosure) {
    // Never strip a seller-authored disclosure or infer ownership from missing metadata.
    if (r.d.facts === photoDisclosure || r.d.facts.endsWith("\n\n" + photoDisclosure))
      patch["d.facts"] = r.d.facts.slice(0, -photoDisclosure.length).trimEnd();
    patch.autoPhotoDisclosure = false;
  }
  const saved = await c.updateOne(filter, { $set: patch, $inc: { rev: 1 }, $push: history("draft", "Photo " + op) });
  if (!saved.matchedCount) {
    if (added) await removePhotos(db, scope.owner, [added]);
    photoError("This draft changed. Refresh and retry.");
  }
  let cleanupFailed = false;
  if (old) await removePhotos(db, scope.owner, [old]).catch(() => { cleanupFailed = true; });
  return { ok: true, cleanupFailed };
}

export async function ingest(db, scope, form, stage = () => {}, queueAI = hasAI()) {
  const batch = text.parse(form.get("batch")),
    path = z.string().min(1).max(600).parse(form.get("path"));
  const c = db.collection("bulk"),
    _id = random();
  const t0 = Date.now(),
    timing = {};
  const prior = await c.findOne({ ...scope, batch, path }, { projection: { keys: 1, rev: 1 } });
  if (prior?.keys.length) return { resumed: true };
  const d = settings.parse({ ...empty, ...JSON.parse(form.get("settings")) });
  d.name = path.split("/").pop().slice(0, 120);
  d.title = d.name;
  // an auto-built details block goes under the description, it is not the description
  d.description = d.facts.startsWith("Product details:") ? "" : d.facts;
  d.sku =
    (d.name.replace(/[^a-z0-9-]/gi, "").slice(0, 18) || "SKU") +
    "-" +
    _id.slice(0, 7);
  const files = form.getAll("images"),
    pdf = form.get("pdf"),
    warnings = [],
    photoFlags = [],
    keys = [],
    prints = [];
  const ignored = String(form.get("ignored") || "").slice(0, 300);
  if (ignored) warnings.push("Skipped, not photos: " + ignored);
  let message = String(form.get("error") || "").slice(0, 240),
    file = "",
    bytes;
  try {
    if (!message && (!files.length || files.length > 10))
      message = "Choose 1–10 JPG, PNG or WebP photos.";
    if (!message && pdf) {
      if (!pdf.size || pdf.size > 8 * 1024 * 1024) message = "PDF exceeds 8 MB";
      else {
        bytes = Buffer.from(await pdf.arrayBuffer());
        if (bytes.subarray(0, 5).toString() !== "%PDF-")
          message = "Invalid PDF";
        else file = pdf.name.slice(0, 120);
      }
    }
    const clip = form.get("video");
    let videoBytes, videoName = "";
    if (!message && clip && typeof clip !== "string" && clip.size) {
      if (clip.size > 14 * 1024 * 1024) warnings.push("Video skipped · over 14 MB");
      else {
        const raw = Buffer.from(await clip.arrayBuffer());
        if (raw.subarray(4, 8).toString() !== "ftyp") warnings.push("Video skipped · not a valid MP4 or MOV");
        else {
          videoBytes = raw;
          videoName = clip.name.slice(0, 120);
          warnings.push("Video attached · uploads to Etsy after the photos");
        }
      }
    }
    // Decode and shrink up to 3 photos at once; the order of the photos never changes.
    // flags the browser read before it shrank the photos (only the two known messages are accepted)
    try {
      for (const f of JSON.parse(form.get("flags") || "[]")) if ([AI_FLAG, STOCK_FLAG, SITE_FLAG, COPY_FLAG].includes(f)) photoFlags.push(f);
    } catch {}
    const flagsByKey = {};
    let flagsByIndex = [];
    try { flagsByIndex = JSON.parse(form.get("imageFlags") || "[]"); } catch {}
    if (!message) {
      stage("image analysis");
      // each photo goes to storage as soon as it is ready, while the next ones are still being shrunk
      const stored = new Map();
      let done = [];
      const tPrep = Date.now();
      try {
        const out = new Array(files.length);
        let next = 0;
        let halt = false;
        const workers = await Promise.allSettled(
          Array.from({ length: Math.min(3, files.length) }, async () => {
            while (next < files.length && !halt) {
              const i = next++;
              const x = await preparePhoto(files[i]).catch((e) => ((halt = true), Promise.reject(e)));
              // Storage may finish out of order. Preserve the first occurrence in
              // folder order while sharing one pending write per distinct image.
              const fingerprint = hash(x.image);
              if (!stored.has(fingerprint)) {
                const key = storePhoto(db, scope.owner, x.image);
                key.catch(() => {});
                stored.set(fingerprint, key);
              }
              out[i] = { fingerprint, flags: [...x.flags, ...knownFlags(flagsByIndex?.[i])], width: x.meta.width, height: x.meta.height, low: x.low };
            }
          }),
        );
        const bad = workers.find((w) => w.status === "rejected");
        if (bad) throw bad.reason;
        done = out;
      } catch (err) {
        message = err.message;
      }
      timing.prep = Date.now() - tPrep;
      stage("photo storage");
      const tStore = Date.now();
      const results = await Promise.allSettled(stored.values());
      timing.store = Date.now() - tStore;
      const unused = [];
      for (const r of results) if (r.status === "fulfilled") unused.push(r.value);
      const failedStore = results.find((r) => r.status === "rejected");
      if (failedStore && !message) message = failedStore.reason?.message || "Could not store the photos";
      if (!message) {
        for (const x of done) {
          const { fingerprint, width, height } = x;
          photoFlags.push(...x.flags);
          const key = await stored.get(fingerprint);
          flagsByKey[key] = [...new Set([...(flagsByKey[key] || []), ...x.flags])];
          if (prints.includes(fingerprint)) {
            warnings.push("Repeated photo removed");
            continue;
          }
          if (Math.min(width, height) < 800) warnings.push("Small photo · " + width + " × " + height);
          if (x.low) warnings.push("Low contrast · check lighting");
          prints.push(fingerprint);
          keys.push(key);
        }
      } else await removePhotos(db, scope.owner, unused).catch(() => {});
    }
    if (message) {
      await removePhotos(db, scope.owner, keys);
      keys.length = 0;
      prints.length = 0;
    }
    // Etsy requires AI use to be disclosed: a photo that says it was made with AI tools adds a plain line to the details
    const autoPhotoDisclosure = photoFlags.includes(AI_FLAG) && !/\bAI\b/.test(d.facts + " " + d.description);
    if (autoPhotoDisclosure) d.facts = (d.facts ? d.facts + "\n\n" : "") + photoDisclosure;
    applyChart(d, path);
    if (!d.description) d.description = basicCopy(d);
    stage("save listing");
    const fingerprint = hash([...prints].sort().join("|"));
    if (
      keys.length &&
      (await c.findOne({
        ...scope,
        prints: { $in: prints },
        _id: { $ne: _id },
      }, { projection: { _id: 1 } }))
    )
      warnings.push("Image reused in another product");
    const state = message ? "failed" : queueAI ? "waiting" : "draft";
    const row = {
      ...scope,
      _id,
      batch,
      path,
      keys,
      prints,
      fingerprint,
      d,
      file,
      ...(file && !message ? { pdf: bytes } : {}),
      ...(videoBytes && !message ? { video: videoBytes, videoName } : {}),
      warnings: [...new Set(warnings)],
      photoFlags: [...new Set(photoFlags)], autoPhotoDisclosure, flagsByKey: message ? {} : flagsByKey,
      rev: (prior?.rev || 0) + 1,
      created: clock(),
      importMs: Date.now() - t0,
      timing,
      state,
      message,
      history: [event(state, message || "Imported")],
    };
    if (prior) {
      const result = await c.replaceOne(
        { _id: prior._id, ...scope, rev: prior.rev },
        { ...row, _id: prior._id },
      );
      if (!result.matchedCount) throw Error("Version changed");
    } else await c.insertOne(row);
    timing.total = Date.now() - t0;
    if (process.env.IMPORT_LOG) console.log("[import]", path.slice(-60), JSON.stringify(timing));
    return { state, message, importMs: timing.total, timing };
  } catch (err) {
    await removePhotos(db, scope.owner, keys);
    if (err.code === 11000 && (await c.findOne({ ...scope, batch, path })))
      return { resumed: true };
    throw err;
  }
}
async function duplicate(c, row) {
  const match = await c.findOne(
    {
      owner: row.owner,
      shop: row.shop,
      _id: { $ne: row._id },
      $and: [
        {
          $or: [
            { created: { $lt: row.created } },
            { created: row.created, _id: { $lt: row._id } },
            {
              state: {
                $in: ["queued", "checking", "publishing", "published", "check"],
              },
            },
          ],
        },
        { $or: [{ fingerprint: row.fingerprint }, { "d.sku": row.d.sku }] },
      ],
      "keys.0": { $exists: true },
    },
    { projection: { path: 1 } },
  );
  return match ? "Duplicate photos or SKU · " + match.path : "";
}
// Guard every row at write time. AI claims can change state without bumping rev.
// A partial delete needs a second read because deleteMany reports only a count.
async function removeRows(db, query, revisions) {
  const c = db.collection("bulk");
  const rows = await c.find(query, { projection: { keys: 1, state: 1, rev: 1 } }).toArray();
  const targets = revisions ? rows.filter(r => revisions.get(r._id) === r.rev && editable(r)) : rows;
  let removed = 0, cleanupFailed = 0;
  for (let i = 0; i < targets.length; i += 500) {
    const part = targets.slice(i, i + 500);
    const groups = new Map();
    for (const r of part) {
      const key = r.state + ":" + r.rev;
      if (!groups.has(key)) groups.set(key, { state: r.state, rev: r.rev, _id: { $in: [] } });
      groups.get(key)._id.$in.push(r._id);
    }
    const { deletedCount } = await c.deleteMany({ ...query, $or: [...groups.values()] });
    if (!deletedCount) continue;
    removed += deletedCount;
    let gone = part;
    if (deletedCount !== part.length) {
      // A row may have moved to another shop or changed state. Look up IDs
      // without the original batch, shop or state restrictions.
      const remaining = await c.find(
        { owner: query.owner, _id: { $in: part.map(r => r._id) } },
        { projection: { _id: 1 } },
      ).toArray();
      const keep = new Set(remaining.map(r => r._id));
      gone = part.filter(r => !keep.has(r._id));
    }
    cleanupFailed += await removePhotoBatch(db, query.owner, gone.flatMap(r => r.keys || []));
  }
  return { removed, skipped: (revisions?.size ?? rows.length) - removed, cleanupFailed };
}

export async function bulkAction(db, owner, ctx, body) {
  const scope = { owner, shop: ctx.shop.id },
    c = db.collection("bulk"),
    prefs = db.collection("bulkPrefs"),
    pref = { _id: hash(JSON.stringify([owner, scope.shop])), ...scope };
  if (body.op === "adopt") {
    if (
      !ctx.connected ||
      body.confirm !== true ||
      body.destination !== scope.shop
    )
      throw Error("Review the destination first.");
    const batch = text.parse(body.batch);
    if (await c.findOne({ ...scope, batch }))
      throw Error("Listing batch name already used in this shop.");
    if (
      await c.findOne({
        owner,
        shop: "",
        batch,
        state: { $in: ["waiting", "writing"] },
      })
    )
      throw Error(
        "Listing generation is still running. Try again when all drafts are ready.",
      );
    const result = await c.updateMany(
      {
        owner,
        shop: "",
        batch,
        "keys.0": { $exists: true },
        state: { $in: ["draft", "approved", "failed"] },
      },
      {
        $set: {
          shop: scope.shop,
          state: "draft",
          message: "Check currency and profiles",
          "d.price": "",
          "d.shipping": String(ctx.shop.shipping || ""),
          "d.processing": String(ctx.shop.processing || ""),
          approval: null,
        },
        $inc: { rev: 1 },
        $push: history("draft", "Moved to " + ctx.shop.name),
      },
    );
    return { updated: result.modifiedCount };
  }
  if (body.op === "ai") {
    // Gemini's daily allowance is shared by every server; once it is used up, titles and tags cannot be written today
    const pause = hasAI() ? await pausedUntil(db) : null;
    return { daily: !!(pause?.dailyUntil > new Date()), until: pause?.dailyUntil?.getTime?.() || null };
  }
  if (body.op === "prefs") {
    const master = settings.parse({ ...empty, ...body.master });
    const templates = z
      .array(z.object({ label: text, d: settings }))
      .max(60)
      .parse(body.templates);
    await prefs.updateOne(
      pref,
      { $set: { master, templates } },
      { upsert: true },
    );
    return { ok: true };
  }
  if (body.op === "list") {
    const batches = (
      await c
        .aggregate([
          { $match: scope },
          { $group: { _id: "$batch", recent: { $max: "$created" } } },
          { $sort: { recent: -1 } },
        ])
        .toArray()
    ).map((b) => b._id);
    const batch = body.batch ? text.parse(body.batch) : batches[0] || "";
    const rows = await c
      .find({ ...scope, batch }, safe)
      .sort({ path: 1 })
      .toArray();
    const seen = new Set();
    const others = await c
      .find(
        {
          ...scope,
          batch: { $ne: batch },
          "keys.0": { $exists: true },
          $or: [
            { fingerprint: { $in: rows.map((r) => r.fingerprint) } },
            { "d.sku": { $in: rows.map((r) => r.d.sku) } },
          ],
        },
        { projection: { created: 1, fingerprint: 1, "d.sku": 1 } },
      )
      .toArray();
    for (const r of [...rows, ...others].sort(
      (a, b) => a.created - b.created || (a._id < b._id ? -1 : 1),
    )) {
      if (r.keys && !r.keys.length) continue;
      const keys = [r.fingerprint, "sku:" + r.d.sku];
      if (keys.some((k) => seen.has(k)))
        r.duplicate = "Duplicate photos or SKU";
      keys.forEach((k) => seen.add(k));
    }
    const pause = rows.some(r => r.state === "waiting" || r.state === "writing")
      ? await pausedUntil(db) : null;
    return {
      rows,
      queueClock: {
        now: Date.now(), until: pause?.expires?.getTime() || 0,
        daily: !!pause && pause.dailyUntil > clock(),
      },
      unlinked: ctx.connected
        ? await c.distinct("batch", {
            owner,
            shop: "",
            state: { $in: ["draft", "approved", "failed"] },
            "keys.0": { $exists: true },
          })
        : [],
      batches,
      batch,
      ...(body.initial
        ? {
            prefs: await prefs.findOne(pref, {
              projection: { master: 1, templates: 1 },
            }),
          }
        : {}),
    };
  }
  if (body.op === "daily-drafts") {
    // Limit fallback to the open seller batch and only while a real daily
    // cooldown is active. Never touch claimed jobs or replace seller copy.
    const batch = text.parse(body.batch);
    const pause = await pausedUntil(db);
    if (!pause || !(pause.dailyUntil > clock())) return { kept: 0 };
    const result = await c.updateMany(
      { ...scope, batch, state: "waiting" },
      { $set: { state: "draft", aiOutcome: "kept", approval: null,
          message: "Original text · review now or rewrite later" },
        $unset: { retryAt: "", lease: "", expires: "" }, $inc: { rev: 1 },
        $push: history("draft", "Daily AI allowance reached · existing text retained") },
    );
    if (result.modifiedCount) void recordLog(db, scope, "main", "aiKept");
    return { kept: result.modifiedCount };
  }
  if (body.op === "keep-drafts") {
    if (body.confirm !== true) throw Error("Confirm before stopping generation.");
    const ids = z.array(idSchema).min(1).max(500).parse(body.ids);
    // A worker that already claimed a product owns it until its lease ends.
    const result = await c.updateMany(
      { ...scope, batch: text.parse(body.batch), _id: { $in: ids }, state: "waiting" },
      { $set: { state: "draft", message: "Existing copy kept · review or rewrite later", aiOutcome: "kept", approval: null },
        $unset: { retryAt: "", lease: "", expires: "" }, $inc: { rev: 1 },
        $push: history("draft", "Seller kept existing copy") },
    );
    if (result.modifiedCount) void recordLog(db, scope, "main", "aiKept");
    return { kept: result.modifiedCount };
  }
  if (body.op === "drop") {
    if (body.confirm !== true) throw Error("Confirm before deleting.");
    // published, queued and in-progress rows stay, so nothing gets listed twice
    const query = {
      ...scope,
      batch: String(body.batch),
      state: { $in: ["draft", "approved", "failed", "waiting", "simulated"] },
    };
    return removeRows(db, query);
  }
  // A product stuck in failed / test run / interrupted can go back to draft, and any finished or stuck record can be removed.
  if (body.op === "reset" || body.op === "forget") {
    const ids = z.array(idSchema).min(1).max(500).parse(body.ids);
    const stuck = ["failed", "simulated", "check"];
    if (body.op === "reset") {
      // an interrupted send may already exist on Etsy: the seller must say they checked Shop Manager first
      const rows = await c.find({ ...scope, _id: { $in: ids }, state: { $in: stuck } }, { projection: { state: 1, etsyId: 1 } }).toArray();
      if (rows.some((r) => (r.state === "check" || r.etsyId) && body.checked !== true))
        throw Error("Check Etsy Shop Manager first: this product may already be there. Confirm that it is not.");
      const out = await c.updateMany(
        { ...scope, _id: { $in: rows.map((r) => r._id) } },
        {
          $set: { state: "draft", message: "", attempt: 0, approval: null },
          $unset: { etsyId: "", lease: "" },
          $inc: { rev: 1 },
          $push: history("draft", "reset"),
        },
      );
      return { reset: out.modifiedCount };
    }
    return removeRows(db, {
      ...scope, _id: { $in: ids }, state: { $in: ["published", "simulated", "check", "failed"] },
    });
  }
  if (body.op === "golive") {
    // activate listings that are already saved as drafts on Etsy; nothing is created a second time
    if (!live) throw Error("Live publishing is off. Set ETSY_LIVE=true first.");
    if (!ctx.connected || body.confirm !== true) throw Error("Review and confirm first.");
    const ids = z.array(idSchema).min(1).max(50).parse(body.ids);
    const { account, access, client } = await exclusive(db, owner, () => verify(db, owner, ctx));
    if (!account.active || body.destination !== account.id) throw Error("Etsy destination changed. Refresh the shop.");
    const errors = [],
      updated = [];
    let room = await liveRoom(c, scope);
    if (room <= 0) throw Error(liveLimitMessage());
    for (const id of ids) {
      if (room <= 0) {
        errors.push("Not sent today · " + liveLimitMessage());
        break;
      }
      const r = await c.findOne(
        { ...scope, _id: id, state: "published", asDraft: true, etsyId: { $exists: true } },
        { projection: { "d.name": 1, etsyId: 1 } },
      );
      if (!r) {
        errors.push("Not an Etsy draft saved from this app.");
        continue;
      }
      const res = await fetch("https://api.etsy.com/v3/application/shops/" + account.id + "/listings/" + r.etsyId, {
        method: "PATCH",
        headers: { "x-api-key": apiHeader(client), authorization: "Bearer " + access },
        body: new URLSearchParams({ state: "active" }),
        signal: AbortSignal.timeout(30000),
        redirect: "error",
      }).catch(() => null);
      if (!res?.ok) {
        let why = "";
        try {
          why = String((await res?.json())?.error || "").slice(0, 160);
        } catch {}
        errors.push((r.d?.name || r.etsyId) + " · Etsy did not publish it" + (res ? " (HTTP " + res.status + ")" : "") + (why ? ": " + why : "") + ". Check it in Shop Manager.");
        continue;
      }
      await c.updateOne(
        { ...scope, _id: id },
        { $set: { asDraft: false, wentLiveAt: clock(), message: "Active on Etsy" }, $inc: { rev: 1 }, $push: history("published", "golive") },
      );
      room--;
      updated.push(id);
    }
    await audit(db, owner, "bulk-golive").catch(() => {});
    return { errors, updated };
  }
  if (body.op === "confirm-photos") {
    const result = await c.updateOne(
      { ...scope, _id: idSchema.parse(body.id), rev: z.number().int().parse(body.rev),
        state: { $in: ["draft", "approved"] }, etsyId: { $in: [null, ""] } },
      { $set: { photoOk: true, approval: null, state: "draft" }, $inc: { rev: 1 },
        $push: history("draft", "Photo rights confirmed") },
    );
    if (!result.matchedCount) photoError("Photos changed. Review the current photos first.");
    return { ok: true };
  }
  if (body.op === "photoOk") {
    const ids = z.array(idSchema).min(1).max(500).parse(body.ids);
    await c.updateMany(
      { ...scope, _id: { $in: ids }, state: { $in: ["draft", "waiting", "approved"] } },
      { $set: { photoOk: true, approval: null, state: "draft" }, $inc: { rev: 1 } },
    );
    return { ok: ids.length };
  }
  if (body.op === "market") {
    if (!ctx.connected) throw Error("Connect Etsy to fetch market tags.");
    const ids = z.array(idSchema).min(1).max(25).parse(body.ids);
    const { client } = await exclusive(db, owner, () => verify(db, owner, ctx));
    let done = 0;
    for (const id of ids) {
      const r = await c.findOne({ ...scope, _id: id }, { projection: { pdf: 0, video: 0 } });
      if (!r || !editable(r)) continue;
      const words = keywords(r.d.name);
      const res = await fetch(
        "https://api.etsy.com/v3/application/listings/active?limit=100&sort_on=score&keywords=" +
          encodeURIComponent(words),
        { headers: { "x-api-key": apiHeader(client) }, signal: AbortSignal.timeout(15000) },
      );
      if (!res.ok) throw Error("Etsy search failed (" + res.status + "). Updated " + done + ".");
      const tags = rankTags((await res.json()).results || [], r.d.tags);
      const out = await c.updateOne(
        { ...scope, _id: id, rev: r.rev },
        { $set: { "d.tags": tags, state: "draft", approval: null }, $inc: { rev: 1 } },
      );
      done += out.matchedCount;
      await new Promise((ok) => setTimeout(ok, 250));
    }
    return { done };
  }
  const changes = z
    .array(
      z.object({
        id: idSchema,
        rev: z.number().int(),
        d: settings.optional(),
        order: z.array(idSchema).max(10).optional(),
      }),
    )
    .min(1)
    .max(500)
    .parse(body.changes);
  const op = z
    .enum(["edit", "approve", "publish", "rewrite", "delete"])
    .parse(body.op);
  if ((op === "approve" || op === "publish") && body.confirm !== true)
    throw Error("Review and confirm first.");
  if (op === "rewrite" && !hasAI())
    throw Error("Listing AI is unavailable. Configure Gemini.");
  if (op === "rewrite" && (await pausedUntil(db))?.dailyUntil > clock())
    throw Error("AI writing is unavailable today. Your text is safe to edit. Try Rewrite after the quota resets.");
  let options, permit;
  if (live && (op === "approve" || op === "publish")) {
    if (!ctx.connected) throw Error("Reconnect Etsy to publish.");
    const { account, access, client } = await exclusive(db, owner, () =>
      verify(db, owner, ctx),
    );
    if (
      !account.active ||
      body.destination !== account.id ||
      body.member !== account.member ||
      body.currency !== account.currency ||
      body.shopName !== account.name
    )
      throw Error("Etsy destination changed. Refresh the shop.");
    options = await choices(access, account.id, client);
    permit = {
      id: account.id,
      member: account.member,
      currency: account.currency,
      name: account.name,
      returns: ctx.shop.returns || "",
    };
  }
  const errors = [],
    updated = [];
  let room = live && op === "publish" && body.draft !== true ? await liveRoom(c, scope) : Infinity;
  if (op === "delete") {
    const revisions = new Map(changes.map(change => [change.id, change.rev]));
    if (revisions.size !== changes.length) throw Error("Repeated listing ID");
    const result = await removeRows(db, { ...scope, _id: { $in: [...revisions.keys()] } }, revisions);
    return { ...result, errors: Array(result.skipped).fill("Locked or changed row. Refresh and retry."), updated };
  }
  // Keep approval and publication on their sequential validation paths.
  const batchEdit = changes.length > 1 && (op === "edit" || op === "rewrite");
  const writes = [], editBatch = batchEdit ? random() : null;
  let snapshot;
  if (batchEdit) {
    const ids = changes.map((change) => change.id);
    if (new Set(ids).size !== ids.length) throw Error("Repeated listing ID");
    const rows = await c.find({ ...scope, _id: { $in: ids } },
      { projection: { keys: 1, prints: 1, state: 1, rev: 1 } }).toArray();
    snapshot = new Map(rows.map((row) => [row._id, row]));
  }
  for (const change of changes) {
    const filter = { ...scope, _id: change.id, rev: change.rev };
    const r = batchEdit ? snapshot.get(change.id) : await c.findOne(filter, { projection: { pdf: 0, video: 0 } });
    if (!r || r.rev !== change.rev || !editable(r) || !r.keys.length) {
      errors.push("Locked or changed row. Refresh and retry.");
      continue;
    }
    let state = "draft",
      patch = { message: "", attempt: 0 };
    if (op === "edit") {
      if (!change.d) throw Error("Listing fields required");
      patch.d = change.d;
      if (change.order) {
        if ([...r.keys].sort().join() !== [...change.order].sort().join())
          throw Error("Listing images changed");
        patch.keys = change.order;
        if (r.prints?.length === r.keys.length)
          patch.prints = change.order.map(key => r.prints[r.keys.indexOf(key)]);
      }
    } else if (op === "rewrite") {
      state = "waiting";
      Object.assign(patch, { quotaHits: 0, retryAt: clock(), aiOutcome: "pending" });
    }
    else {
      r.duplicate = await duplicate(c, r);
      const result = review(r, options, live);
      // a seller may knowingly send a listing whose only issues are style advice; the choice is kept in the history
      const accepted =
        result.reasons.length > 0 && result.soft && (op === "approve" ? body.accept === true : r.approval?.accepted === true);
      if (result.reasons.length && !accepted) {
        errors.push(r.d.name + " · " + result.reasons[0]);
        continue;
      }
      if (op === "approve") {
        state = "approved";
        patch.approval = { live, permit: permit || null, ...(accepted ? { accepted: true } : {}) };
      } else {
        if (
          r.state !== "approved" ||
          r.approval?.live !== live ||
          JSON.stringify(r.approval.permit) !== JSON.stringify(permit || null)
        ) {
          errors.push(r.d.name + " · approve this version first");
          continue;
        }
        if (live && body.draft !== true && room <= 0) {
          errors.push(r.d.name + " · " + liveLimitMessage());
          continue;
        }
        if (live && body.draft !== true) room--;
        state = live ? "queued" : "simulated";
        patch.permit = permit || null;
        patch.asDraft = body.draft === true;
      }
    }
    if (op !== "approve" && op !== "publish") patch.approval = null;
    const update = {
      $set: { ...patch, state },
      $inc: { rev: 1 },
      $push: history(state, op === "approve" && patch.approval?.accepted ? "approve · seller accepted the review notes" : op),
    };
    if (batchEdit) {
      update.$set.editBatch = editBatch;
      writes.push({ updateOne: { filter: { ...filter, state: r.state }, update } });
      continue;
    }
    const result = await c.updateOne(filter, update);
    if (!result.matchedCount) errors.push("Version changed. Review again.");
    else updated.push(change.id);
  }
  if (writes.length) {
    const ids = writes.map(({ updateOne }) => updateOne.filter._id);
    const result = await c.bulkWrite(writes);
    if (result.matchedCount === ids.length) updated.push(...ids);
    else {
      // A competing edit can increment rev too. Only acknowledge our own writes.
      const saved = await c.find({ ...scope, _id: { $in: ids }, editBatch },
        { projection: { _id: 1 } }).toArray();
      const matched = new Set(saved.map((row) => row._id));
      for (const id of ids) {
        if (matched.has(id)) updated.push(id);
        else errors.push("Version changed. Review again.");
      }
    }
  }
  return { errors, updated };
}

async function aiJob(db, source = "main", onClaim = () => {}) {
  const c = db.collection("bulk"),
    lease = random();
  const r = await c.findOneAndUpdate(
    {
      $or: [
        { state: "waiting", retryAt: { $not: { $gt: clock() } } },
        { state: "writing", expires: { $lte: clock() } },
      ],
    },
    {
      $set: {
        state: "writing",
        lease,
        expires: later(180),
        aiServer: source,
        message: "Generating copy",
        aiStart: Date.now(),
      },
    },
    { sort: { created: 1 }, projection: { pdf: 0, video: 0 } },
  );
  if (!r) return false;
  onClaim();
  const t0 = Date.now();
  const match = { _id: r._id, lease, state: "writing" };
  // Keep long content retries under the same lease. A crashed server stops
  // renewing, so either process can recover the item after expiry.
  const renew = setInterval(() => {
    c.updateOne(match, { $set: { expires: later(180) } }).catch(() => {});
  }, 45000);
  renew.unref();
  let patch, quotaEvent;
  try {
    // generate() already resizes these photos. Avoid a second JPEG encoding.
    const photos = await Promise.all(r.keys.slice(0, 2).map((key) => readPhoto(db, r.owner, key)));
    const { suggestions, photoNotice, photoBrand, ...copy } = await generate(r, photos, true,
      (gap, signal) => aiPermit(db, gap, signal));
    const same = [{ "d.title": copy.title }, { "d.description": copy.description }];
    if (await c.findOne({ owner: r.owner, shop: r.shop, _id: { $ne: r._id }, $or: same }))
      throw Error("Duplicate AI copy");
    // Everything Gemini can safely fill is applied now. Colours and variations stay manual
    // because they create options buyers can order.
    const extra = {};
    if (!r.d.materials && suggestions.materials) extra.materials = suggestions.materials;
    if (!r.d.attributes) {
      const lines = String(suggestions.attributes || "")
        .split(/\n|;/).map((v) => v.trim())
        .filter((v) => /^(Style|Pattern|Shape|Occasion|Color|Finish): .{1,40}$/i.test(v))
        .slice(0, 5);
      if (lines.length) {
        extra.attributes = lines.join("\n");
        const t = r.d.template || "{description}";
        if (!t.includes("{attributes}")) extra.template = t + "\n\n{attributes}";
      }
    }
    // the folder name had no weight: Gemini picks a band from the seller's own sheet, prices come from the sheet
    const band = r.d.chart === "auto" ? guess(suggestions.band) : null;
    if (band) Object.assign(extra, { chart: band.chart, price: band.price, facts: addWeight(r.d.facts, band.key) });
    // one alt text per photo, built from the title, so the seller never has to type it
    if (!r.d.alt && copy.title)
      extra.alt = r.keys.map((_, i) => (copy.title.slice(0, 140) + (i ? " - photo " + (i + 1) : "")).trim()).join("\n");
    patch = {
      d: settings.parse({ ...r.d, ...copy, ...extra }),
      suggestions,
      // a photo that looks copied must be confirmed again, even if "photos are mine" was ticked before
      ...(photoNotice || photoBrand
        ? (() => {
            // asked once per finding: a rewrite that sees the same thing does not undo the seller's confirmation
            const key = (photoNotice + "|" + photoBrand).toLowerCase();
            return {
              photoFlags: [...new Set([...(r.photoFlags || []), COPY_FLAG])],
              photoOk: r.photoOk === true && r.photoKey === key,
              photoKey: key,
              photoNotice: photoNotice || "",
              photoBrand: photoBrand || "",
            };
          })()
        : {}),
      state: "draft",
      aiMs: Date.now() - t0,
      waitMs: Math.max(0, t0 - new Date(r.created).getTime()),
      message: band ? "AI draft · price band guessed " + band.label + ", check it" : "AI draft · verify claims",
      ai: true, aiOutcome: "generated", quotaHits: 0, attempt: 0,
    };
  } catch (err) {
    const limited = !!err.retryAfter;
    if (err.daily) quotaEvent = "aiDaily";
    if (limited && !err.sharedPause) await pauseAI(db, err).catch(() => {});
    // Only real provider rejections consume the quota retry budget. A job
    // stopped by another lane's cooldown has not sent a request.
    const quotaHits = (r.quotaHits || 0) + (limited && !err.sharedPause ? 1 : 0);
    const attempt = (r.attempt || 0) + (limited ? 0 : 1);
    const spec = err.message === "Unconfirmed AI specification";
    const finished = !!err.daily || !!err.fatal || attempt >= 5 || quotaHits >= 3;
    if (!finished && limited) quotaEvent = "aiLimited";
    const delay = limited ? err.retryAfter : 8 * attempt ** 2;
    patch = {
      attempt, quotaHits,
      state: finished ? (spec ? "failed" : "draft") : "waiting",
      aiOutcome: finished ? (spec ? "failed" : "kept") : "pending",
      retryAt: finished ? null : later(delay),
      message: finished
        ? spec ? "AI claim not supported by seller facts · review or rewrite"
          : limited ? "Gemini quota reached · existing copy kept, rewrite later"
          : "AI unavailable · existing copy kept, review or rewrite later"
        : limited ? (err.daily ? "Gemini daily quota · automatic retry scheduled" : "Gemini rate limit · automatic retry scheduled")
          : "AI busy · retry scheduled",
    };
  } finally {
    clearInterval(renew);
  }
  const saved = await c.updateOne(match, {
    $set: patch,
    $inc: { rev: 1 },
    $push: history(patch.state, patch.message),
  });
  if (saved?.matchedCount) {
    const retry = patch.state === "waiting";
    const failed = patch.aiOutcome === "failed" || patch.aiOutcome === "kept";
    void recordLog(db, r, source, quotaEvent || (retry ? "aiRetry" : failed ? "aiFailed" : "aiDone"),
      retry || quotaEvent ? "warning" : failed ? "error" : "info", Date.now() - t0);
  }
  return true;
}
// Parallel publishers queue for the short check step instead of failing when another one holds the lock.
async function lockedSoon(db, owner, fn) {
  for (let i = 0; ; i++) {
    try {
      return await exclusive(db, owner, fn);
    } catch (e) {
      if (!/already running/.test(e.message) || i >= 40) throw e;
      await new Promise((ok) => setTimeout(ok, 250 + Math.random() * 250));
    }
  }
}
async function publishJob(db) {
  const c = db.collection("bulk"),
    lease = random();
  if (
    await db
      .collection("limits")
      .findOne({ _id: "etsy-paused", expires: { $gt: clock() } })
  )
    return false;
  const r = await c.findOneAndUpdate(
    { state: "queued", retryAt: { $not: { $gt: clock() } } },
    {
      $set: {
        state: "checking",
        lease,
        expires: later(180),
        message: "Verifying shop",
      },
    },
    { sort: { created: 1 } },
  );
  if (!r) return false;
  let sent = false;
  const match = { _id: r._id, lease };
  const update = async (state, message, extra = {}) => {
    const result = await c.updateOne(match, {
      $set: { state, message, ...extra },
      $push: history(state, message),
      $inc: { rev: 1 },
    });
    if (result?.matchedCount) void recordLog(db, r, "main",
      state === "published" && r.asDraft ? "etsyDraft" : state,
      state === "failed" ? "error" : ["queued", "check"].includes(state) ? "warning" : "info");
    return result;
  };
  try {
    // Only the checks (shop, token refresh, duplicates) hold the per-shop lock. The slow Etsy upload runs
    // after it, so several products can upload at the same time. Two copies of one product block each other.
    const prep = await lockedSoon(db, r.owner, async () => {
      const ctx = await workspace(db, r.owner),
        p = r.permit;
      if (
        !live ||
        !p ||
        !ctx.connected ||
        ctx.shop.id !== r.shop ||
        !(await db
          .collection("users")
          .findOne({ _id: r.owner, disabled: { $ne: true } }))
      )
        throw Error("Reconnect and reapprove.");
      const { account, access, client } = await verify(db, r.owner, ctx);
      if (
        !account.active ||
        account.member !== p.member ||
        account.name !== p.name ||
        account.currency !== p.currency ||
        account.id !== p.id ||
        (ctx.shop.returns || "") !== p.returns
      )
        throw Error("Etsy shop changed");
      if (await duplicate(c, r)) throw Error("Duplicate product");
      const listing = makeListing(r.d, ctx.shop);
      if (listing.digital) listing.pdf = Buffer.from(r.pdf.buffer);
      if (r.video) listing.video = Buffer.from(r.video.buffer);
      const legacy = hash(
        JSON.stringify([r.shop, false, false, true, r.fingerprint]),
      );
      if (
        await db
          .collection("listings")
          .findOne({ owner: r.owner, shop: r.shop, "row.id": legacy })
      )
        throw Error("Duplicate in individual listings");
      if (
        !(
          await update("publishing", "Starting Etsy request", {
            expires: later(1800),
          })
        ).matchedCount
      )
        return null;
      sent = true;
      return { listing, access, client };
    });
    if (prep) {
      const { listing, access, client } = prep;
      const photos = await Promise.all(r.keys.map((k) => readPhoto(db, r.owner, k)));
      const payload = { ...listing, bulk: true, asDraft: r.asDraft === true };
      const etsyId = await push(
        payload,
        photos,
        access,
        async (id) => {
          if (
            !(await c.updateOne(match, { $set: { etsyId: id } })).matchedCount
          )
            throw Error();
        },
        async (message) => {
          await c.updateOne(match, { $set: { message } });
        },
        client,
      );
      await update(
        "published",
        r.asDraft ? "Saved as Etsy draft · publish it in Shop Manager" : "Active on Etsy",
        {
          etsyId,
          publishedAt: clock(),
          ...(payload.videoError
            ? { warnings: [...new Set([...(r.warnings || []), "Etsy video not added · " + payload.videoError])] }
            : {}),
        },
      );
      await audit(db, r.owner, "bulk-published").catch(() =>
        console.warn("Bulk audit unavailable"),
      );
    }
  } catch (e) {
    const attempt = (r.attempt || 0) + 1;
    if (e.rateWait) {
      const until = later(e.rateWait);
      await db
        .collection("limits")
        .updateOne(
          { _id: "etsy-paused" },
          { $max: { expires: until } },
          { upsert: true },
        );
      if (e.draftRejected) {
        await update(
          attempt <= 3 ? "queued" : "failed",
          "Etsy rate limited · retry after " + until.toISOString(),
          { retryAt: until, attempt },
        );
        return true;
      }
    }
    if (sent)
      await update(
        "check",
        "Check Etsy before retrying · " +
          (/^Etsy HTTP/.test(e.message) ? e.message : "Unconfirmed write"),
      );
    else
      await update(
        attempt < 3 ? "queued" : "failed",
        /^(Etsy|Duplicate|Reconnect)/.test(e.message)
          ? e.message
          : "Preflight failed · refresh shop and review again",
        { attempt, retryAt: later(5 * attempt) },
      );
  }
  return true;
}
// Etsy keeps the listing and its photos; this app only needs a small record. After KEEP_PUBLISHED_DAYS
// (default 2) the photos, video and PDF of a published product are removed so the free database never fills up.
export async function purgeJob(db) {
  const c = db.collection("bulk");
  const days = Number(process.env.KEEP_PUBLISHED_DAYS);
  const keep = Number.isFinite(days) && days >= 0 ? days : 2;
  // rows published before this feature have no time yet: start their clock now
  await c.updateMany({ state: "published", publishedAt: { $exists: false } }, { $set: { publishedAt: clock() } });
  const r = await c.findOne(
    { state: "published", purged: { $ne: true }, publishedAt: { $lt: new Date(Date.now() - keep * 86400000) } },
    { projection: { owner: 1, keys: 1 } },
  );
  if (!r) return false;
  await removePhotos(db, r.owner, r.keys || []);
  await c.updateOne(
    { _id: r._id, state: "published" },
    {
      $set: { keys: [], purged: true, message: "Photos cleared from this app to save space. The listing is on Etsy." },
      $unset: { video: "", pdf: "" },
    },
  );
  return true;
}
export async function recover(db) {
  const c = db.collection("bulk");
  await c.updateMany(
    { state: "checking", expires: { $lt: clock() } },
    { $set: { state: "queued", lease: null } },
  );
  await c.updateMany(
    { state: "publishing", expires: { $lt: clock() } },
    {
      $set: {
        state: "check",
        lease: null,
        message: "Interrupted write · check Etsy Shop Manager",
      },
    },
  );
}
export { aiJob, publishJob };
