import crypto from "node:crypto";
import { promisify } from "node:util";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import { z } from "zod";
import { audit, hash, random, limit, later, seal, unseal } from "./store.js";

const scrypt = promisify(crypto.scrypt);
export const address = z.string().trim().max(254).email().toLowerCase();
// Bound memory usage even when many login requests arrive together.
let hashing = 0;
export async function passwordHash(password, salt) {
  if (hashing >= 2) return null;
  hashing++;
  try {
    return await scrypt(password, salt, 64, {
      N: 131072,
      r: 8,
      p: 1,
      maxmem: 192 * 1024 * 1024,
    });
  } finally {
    hashing--;
  }
}
export const otp = (label, secret) =>
  new TOTP({
    issuer: "Veyra Studio",
    label,
    secret: Secret.fromBase32(secret),
    digits: 6,
    period: 30,
  });
export async function invite(db, email, reset = false) {
  email = address.parse(email);
  const token = random(),
    version = random();
  const users = db.collection("users");
  const fields = {
    disabled: false,
    selfSignup: false,
    version,
    invite: hash(token),
    until: later(86400),
  };
  if (reset) {
    const result = await users.updateOne(
      { email },
      {
        $set: fields,
        $unset: {
          salt: "",
          password: "",
          factor: "",
          lastStep: "",
          recoveryHash: "",
        },
      },
    );
    if (!result.matchedCount) throw Error("Unknown seller");
  } else {
    await users.updateOne(
      { email, password: { $exists: false } },
      { $set: fields, $setOnInsert: { _id: random() } },
      { upsert: true },
    );
  }
  return token;
}
export class LoginThrottled extends Error {}
export class LoginBusy extends Error {}

export async function begin(db, input) {
  const { email, password, invite, kind, recoveryKey } = z
    .object({
      email: address,
      kind: z.enum(["signup", "reset"]).optional(),
      recoveryKey: z.string().trim().max(64).optional(),
      password: z.string().min(12).max(128),
      invite: z
        .string()
        .regex(/^[\w-]{43}$/)
        .optional(),
    })
    .parse(input);
  if (
    !(await limit(db, "login:" + email, 8, 600)) ||
    !(await limit(db, "login-total", 120, 60))
  )
    throw new LoginThrottled();
  const users = db.collection("users");
  if (kind && invite) return null;
  const signup = kind === "signup",
    resetting = kind === "reset";
  let user = await users.findOne({ email });
  if (user?.disabled) return null;
  // Registration lives only in the expiring challenge until the app code is proven.
  if (signup) {
    if (user) return null;
    user = { _id: random(), email, version: random() };
  }
  if (
    resetting &&
    (!user?.password ||
      !user.factor ||
      !recoveryKey ||
      user.recoveryHash !== hash(recoveryKey))
  )
    return null;
  // An approved recovery leaves all existing credentials intact until OTP succeeds.
  const grant = invite && user?.password && user.grant?.digest === hash(invite)
    && user.grant.until > new Date() && user.grant.version === user.version;
  const salt = resetting || grant ? random() : user?.salt || random();
  const bytes = await passwordHash(password, salt);
  if (!bytes) throw new LoginBusy();
  const challenge = random();
  const entry = { _id: hash(challenge), attempts: 0, expires: later(300) };
  const response = { challenge };
  if (resetting || signup || invite) {
    response.recoveryKey = random();
    entry.recoveryHash = hash(response.recoveryKey);
  }
  if (resetting) entry.reset = { salt, password: bytes.toString("hex") };
  else if (signup || invite) {
    if (
      !signup && !grant &&
      (!user ||
        user.password ||
        hash(invite) !== user.invite ||
        user.until <= new Date())
    )
      return null;
    if (signup) entry.signup = email;
    if (grant) entry.grant = user.grant.digest;
    const secret = new Secret({ size: 20 }).base32;
    entry.setup = {
      salt,
      password: bytes.toString("hex"),
      factor: seal(secret, "mfa:" + user._id),
      ...(signup || grant ? {} : { invite: user.invite }),
    };
    response.qr = await QRCode.toDataURL(otp(email, secret).toString(), {
      width: 216,
      margin: 2,
    });
    response.secret = secret;
  } else if (
    !user?.password ||
    !crypto.timingSafeEqual(bytes, Buffer.from(user.password, "hex"))
  )
    return null;
  await db
    .collection("challenges")
    .insertOne({ ...entry, owner: user._id, version: user.version });
  return response;
}
export async function finish(db, challenge, input) {
  const code = z
    .string()
    .regex(/^\d{6}$/)
    .parse(input.code);
  const challenges = db.collection("challenges");
  const c = await challenges.findOneAndUpdate(
    {
      _id: hash(challenge || ""),
      expires: { $gt: new Date() },
      attempts: { $lt: 5 },
    },
    { $inc: { attempts: 1 } },
  );
  if (!c || !(await limit(db, "otp:" + c.owner, 10, 600))) return null;
  const users = db.collection("users"),
    filter = { _id: c.owner, version: c.version, disabled: { $ne: true } };
  const u = c.signup
    ? { _id: c.owner, email: c.signup, version: c.version }
    : await users.findOne(filter);
  if (!u) return null;
  const secret = unseal(c.setup?.factor || u.factor, "mfa:" + u._id);
  const timestamp = Date.now(),
    delta = otp(u.email, secret).validate({
      token: code,
      timestamp,
      window: 1,
    });
  if (delta === null) return null;
  const step = Math.floor(timestamp / 30000) + delta;
  if (!c.setup && step <= u.lastStep) return null;
  if (!(await challenges.deleteOne({ _id: c._id })).deletedCount) return null;
  const update = { $set: { lastStep: step } };
  if (c.recoveryHash) update.$set.recoveryHash = c.recoveryHash;
  if (c.signup) {
    try {
      // A unique email index resolves competing signups without overwriting a seller.
      await users.insertOne({ ...u, ...c.setup, ...update.$set });
    } catch (err) {
      if (err.code === 11000) return null;
      throw err;
    }
  } else if (c.grant) {
    filter["grant.digest"] = c.grant;
    filter["grant.until"] = { $gt: new Date() };
    Object.assign(update.$set, c.setup, { version: random() });
    update.$unset = { grant: "", help: "", invite: "", until: "" };
  } else if (c.setup) {
    const { invite, ...fields } = c.setup;
    Object.assign(filter, {
      invite,
      until: { $gt: new Date() },
      password: { $exists: false },
    });
    Object.assign(update.$set, fields);
    update.$unset = { invite: "", until: "", selfSignup: "" };
  } else filter.lastStep = { $lt: step };
  if (c.reset) {
    Object.assign(update.$set, c.reset, { version: random() });
    update.$unset = { grant: "", help: "" };
  }
  if (!c.signup && !(await users.updateOne(filter, update)).modifiedCount)
    return null;
  const sid = random();
  await audit(
    db,
    u._id,
    c.grant ? "recovered" : c.setup ? "enrolled" : c.reset ? "password-reset" : "login",
  );
  await db.collection("sessions").insertOne({
    _id: hash(sid),
    owner: u._id,
    version: update.$set.version || u.version,
    expires: later(28800),
  });
  return sid;
}
export async function session(db, sid) {
  if (!sid) return null;
  const s = await db
    .collection("sessions")
    .findOne({ _id: hash(sid), expires: { $gt: new Date() } });
  if (!s) return null;
  const user = await db
    .collection("users")
    .findOne(
      { _id: s.owner, version: s.version, disabled: { $ne: true } },
      { projection: { email: 1 } },
    );
  return user && { owner: s.owner, email: user.email, session: s._id };
}
