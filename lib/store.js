import { appOrigin } from "./config.js";
import mongoose from "mongoose";
import crypto from "node:crypto";

export function configStatus() {
  const mongodb = /^mongodb(\+srv)?:\/\//i.test(
    process.env.MONGODB_URI?.trim() || "",
  );
  const appKey = /^([a-f0-9]{64})$/i.test(process.env.APP_KEY || "");
  const rawOrigin = appOrigin();
  let origin = false;
  try {
    const parsed = new URL(rawOrigin);
    origin =
      parsed.origin === rawOrigin &&
      (parsed.protocol === "https:" ||
        ["localhost", "127.0.0.1"].includes(parsed.hostname));
  } catch {}
  return { ready: mongodb && appKey && origin, mongodb, appKey, origin };
}
export function checkConfig() {
  const status = configStatus();
  if (!status.mongodb || !status.appKey) throw Error("Missing configuration");
  if (!status.origin) throw Error("Invalid origin");
}
async function open() {
  checkConfig();
  const c = await mongoose
    .createConnection(process.env.MONGODB_URI, {
      maxPoolSize: 12,
      serverSelectionTimeoutMS: 6000,
    })
    .asPromise();
  const db = c.db;
  try {
    await Promise.all([
      db
        .collection("bulk")
        .createIndex(
          { owner: 1, shop: 1, batch: 1, path: 1 },
          { unique: true },
        ),
      db.collection("bulk").createIndex({ owner: 1, shop: 1, keys: 1 }),
      db.collection("bulk").createIndex({ state: 1, created: 1 }),
      // lookups used by import, the AI job and publish: an index turns a scan of every row into a tree lookup
      db.collection("bulk").createIndex({ owner: 1, shop: 1, prints: 1 }),
      db.collection("bulk").createIndex({ owner: 1, shop: 1, fingerprint: 1 }),
      db.collection("bulk").createIndex({ owner: 1, shop: 1, "d.sku": 1 }),
      db.collection("bulk").createIndex({ owner: 1, shop: 1, "d.title": 1 }),
      db.collection("bulk").createIndex({ "d.description": "hashed" }),
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db
        .collection("accounts")
        .createIndex({ "profile.id": 1 }, { unique: true, sparse: true }),
      db
        .collection("listings")
        .createIndex({ owner: 1, shop: 1, "row.keys": 1 }),
      db.collection("listings").createIndex({ owner: 1, shop: 1, created: -1 }),
      db
        .collection("listings")
        .createIndex({ owner: 1, shop: 1, description: 1 }),
      ...[
        "sessions",
        "challenges",
        "oauth",
        "progress",
        "limits",
        "activity",
        "locks",
      ].map((name) =>
        db
          .collection(name)
          .createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      ),
    ]);
    return db;
  } catch (err) {
    await c.close();
    throw err;
  }
}
export function database() {
  return (globalThis.folioMongo ??= open().catch((err) => {
    delete globalThis.folioMongo;
    throw err;
  }));
}
export const later = (seconds) => new Date(Date.now() + seconds * 1000);
export const random = () => crypto.randomBytes(32).toString("base64url");
export const hash = (s) =>
  crypto.createHash("sha256").update(s).digest("base64url");
const key = () => Buffer.from(process.env.APP_KEY, "hex");
export function seal(data, scope) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(scope));
  const bytes = Buffer.concat([
    cipher.update(JSON.stringify(data)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString("base64");
}
export function unseal(value, scope) {
  const b = Buffer.from(value, "base64"),
    d = crypto.createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  d.setAAD(Buffer.from(scope));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([d.update(b.subarray(28)), d.final()]).toString(),
  );
}
export async function audit(db, owner, event) {
  await db
    .collection("activity")
    .insertOne({ owner, event, at: new Date(), expires: later(90 * 86400) });
}
export async function limit(db, key, max, seconds) {
  const _id = hash(key + ":" + Math.floor(Date.now() / 1000 / seconds));
  const v = await db
    .collection("limits")
    .findOneAndUpdate(
      { _id },
      { $inc: { count: 1 }, $setOnInsert: { expires: later(seconds * 2) } },
      { upsert: true, returnDocument: "after" },
    );
  return v.count <= max;
}
export async function exclusive(db, owner, fn) {
  const lease = random(),
    locks = db.collection("locks");
  try {
    await locks.updateOne(
      { _id: owner, expires: { $lte: new Date() } },
      { $set: { lease, expires: later(900) } },
      { upsert: true },
    );
  } catch (e) {
    if (e.code === 11000)
      throw Error("Etsy operation already running. Try again shortly.");
    throw e;
  }
  try {
    return await fn();
  } finally {
    await locks.deleteOne({ _id: owner, lease });
  }
}
