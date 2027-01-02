import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { address, otp, passwordHash } from "./auth.js";
import { audit, hash, later, limit, random, unseal } from "./store.js";
import { appOrigin } from "./config.js";

const failed = (error, status = 400) => ({ error, status });
const denied = () => failed("Sign in with your owner credentials and a fresh authenticator code.", 401);
const slow = () => failed("Too many attempts. Try again in 10 minutes.", 429);
const password = z.string().min(12).max(128);
const id = z.string().regex(/^[\w-]{43}$/);
const sessionLength = 900;

async function matches(value, record) {
  if (!record?.password || !record.salt) return false;
  const bytes = await passwordHash(password.parse(value), record.salt);
  if (!bytes) return false;
  return timingSafeEqual(bytes, Buffer.from(record.password, "hex"));
}

async function credential(value, user) {
  const next = z.string().min(16).max(128).parse(value);
  const check = await passwordHash(next, user.salt);
  if (!check || timingSafeEqual(check, Buffer.from(user.password, "hex"))) return null;
  const salt = random();
  const bytes = await passwordHash(next, salt);
  return bytes && { salt, password: bytes.toString("hex") };
}

function validStep(user, code) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const timestamp = Date.now();
  const secret = unseal(user.factor, "mfa:" + user._id);
  const delta = otp(user.email, secret).validate({ token: code, timestamp, window: 1 });
  if (delta === null) return null;
  const step = Math.floor(timestamp / 30000) + delta;
  return step > user.lastStep ? step : null;
}

// The configured owner ID, never a matching email or first visitor, controls enrollment.
// A single hashed session lives on that account, separate from seller sessions.
export async function ownerAction(db, input, sid) {
  const owner = process.env.SERVER_LOGS_ADMIN_ID?.trim();
  if (!id.safeParse(owner).success) return failed("Owner access is not configured.", 503);
  const users = db.collection("users");
  const op = input.op;
  if (op === "request") {
    const email = address.parse(input.email);
    if (!(await limit(db, "help-total", 60, 600)) ||
        !(await limit(db, "help:" + email, 3, 600))) return slow();
    const now = new Date();
    await users.updateOne({
      email, _id: { $ne: owner }, disabled: { $ne: true }, password: { $exists: true },
      $and: [
        { $or: [{ help: { $exists: false } }, { "help.until": { $lte: now } }] },
        { $or: [{ grant: { $exists: false } }, { "grant.until": { $lte: now } }] },
      ],
    }, { $set: { help: { id: random(), at: now, until: later(86400) } } });
    return { ok: true };
  }
  const signing = op === "setup" || op === "login";
  const filter = { _id: owner, disabled: { $ne: true } };
  if (!signing) {
    if (!sid || !id.safeParse(sid).success) return denied();
    Object.assign(filter, { "ownerSession.digest": hash(sid), "ownerSession.until": { $gt: new Date() } });
  } else {
    if (!(await limit(db, "owner-auth:" + hash(address.parse(input.email)), 8, 600)) ||
        !(await limit(db, "owner-total", 80, 600))) return slow();
    filter.email = address.parse(input.email);
  }
  const user = await users.findOne(filter);
  if (!user?.factor || !user.password || (!signing && user.ownerSession.version !== user.version)) return denied();
  filter.version = user.version;
  if (op === "logout") {
    await users.updateOne(filter, { $unset: { ownerSession: "" } });
    return { clear: true };
  }
  if (op === "list") {
    if (!(await limit(db, "owner-list", 60, 60))) return slow();
    const selection = { password: { $exists: true } };
    if (input.email) selection.email = address.parse(input.email);
    else if (input.pending) selection["help.until"] = { $gt: new Date() };
    const rows = await users.find(selection, { projection: {
      email: 1, disabled: 1, version: 1, help: 1, "grant.until": 1,
    }}).sort({email: 1}).limit(51).toArray();
    return { email: user.email, until: user.ownerSession.until, more: rows.length > 50,
      rows: rows.slice(0,50).map(row => ({
        id: row._id, email: row.email, owner: row._id === owner, disabled: !!row.disabled,
        revision: hash(row.version), request: row.help?.until > new Date() ? row.help : null,
        grantUntil: row.grant?.until > new Date() ? row.grant.until : null,
      })) };
  }
  if (!signing && !(await limit(db, "owner-step", 20, 600))) return slow();
  const setup = op === "setup";
  if (signing || op === "rotate") {
    if ((setup && user.ownerAuth) || !(await matches(input.password, setup ? user : user.ownerAuth)))
      return signing ? denied() : failed("Check your current admin password.");
  }
  const step = validStep(user, input.code);
  if (step === null) return signing ? denied() : failed("Enter the next unused authenticator code.");
  filter.lastStep = { $lt: step };
  if (signing || op === "rotate") {
    const fields = { lastStep: step };
    if (setup || op === "rotate") {
      if (input.password === input.next) return failed("Use a different admin password.");
      fields.ownerAuth = await credential(input.next, user);
      if (!fields.ownerAuth) return failed("Use a different password from the studio password, then try again.");
    }
    if (setup) filter.ownerAuth = { $exists: false };
    else filter["ownerAuth.password"] = user.ownerAuth.password;
    const token = random();
    fields.ownerSession = { digest: hash(token), until: later(sessionLength), version: user.version };
    if (!signing) filter["ownerSession.until"] = { $gt: new Date() };
    if (!(await users.updateOne(filter, { $set: fields })).modifiedCount) return denied();
    await audit(db, owner, "owner-" + op);
    return { token, maxAge: sessionLength };
  }
  if (!["email", "approve", "reject", "revoke", "sessions"].includes(op)) return failed("Unknown operation.");
  const target = await users.findOne({ _id: id.parse(input.id), password: { $exists: true } });
  if (!target || input.revision !== hash(target.version) || target.disabled)
    return failed("Account unavailable or changed. Refresh the list.");
  if (target._id === owner && op !== "email") return failed("Owner recovery requires independent verification.");
  const where = { _id: target._id, version: target.version, disabled: { $ne: true } };
  let update, link;
  if (op === "email" || op === "sessions") {
    const fields = { version: random() };
    if (op === "email") {
      fields.email = address.parse(input.email);
      if (fields.email === target.email) return failed("Enter a different email address.");
    }
    update = { $set: fields, $unset: { help: "", grant: "", ownerSession: "" } };
  } else if (op === "revoke") {
    where["grant.until"] = { $gt: new Date(), $eq: new Date(input.grantUntil) };
    update = { $unset: { grant: "" } };
  } else {
    where["help.id"] = id.parse(input.request);
    where["help.until"] = { $gt: new Date() };
    update = { $unset: { help: "" } };
    if (op === "approve") {
      const token = random();
      update.$set = { grant: { digest: hash(token), until: later(900), version: target.version } };
      link = appOrigin() + "/#invite=" + token;
    }
  }
  if (!(await users.updateOne(filter, { $set: { lastStep: step } })).modifiedCount) return denied();
  try {
    if (!(await users.updateOne(where, update)).modifiedCount) return failed("The request changed. Refresh the list.");
  } catch (error) {
    if (error.code === 11000) return failed("This email is already in use.");
    throw error;
  }
  await audit(db, target._id, "owner-" + op);
  return { ok: true, link, clear: target._id === owner };
}
