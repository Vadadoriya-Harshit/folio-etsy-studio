import crypto from "node:crypto";
import { z } from "zod";
import { limit, hash, later, random } from "./store.js";
import { appOrigin } from "./config.js";

export const address = z.string().trim().max(254).email().toLowerCase();
export const purpose = z.enum(["signup", "reset"]);
const digest = (nonce, code) =>
  crypto
    .createHmac("sha256", Buffer.from(process.env.APP_KEY, "hex"))
    .update("email:" + nonce + ":" + code)
    .digest();
async function deliver(email, kind, code) {
  const action =
    kind === "signup" ? "Create your account" : "Reset your password";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email],
      subject: "Folio Studio | " + action,
      text:
        action +
        " on " +
        appOrigin() +
        " using this code: " +
        code +
        "\n\nExpires in 10 minutes. Never share this code. If you did not request it, ignore this message.",
    }),
  });
  if (!response.ok) throw Error("Delivery unavailable");
}
// Do not look up seller records until the recipient proves mailbox ownership.
export async function requestCode(db, input, send = deliver) {
  const { email, kind } = z
    .object({ email: address, kind: purpose })
    .parse(input);
  if (
    !(await limit(db, "send:" + email, 1, 60)) ||
    !(await limit(db, "hour:" + email, 5, 3600)) ||
    !(await limit(db, "send-all", 60, 600))
  )
    return false;
  const nonce = random(),
    code = String(crypto.randomInt(100000000)).padStart(8, "0");
  const codes = db.collection("emailCodes"),
    _id = hash(email);
  await codes.replaceOne(
    { _id },
    {
      _id,
      kind,
      nonce,
      proof: digest(nonce, code).toString("hex"),
      attempts: 0,
      expires: later(600),
    },
    { upsert: true },
  );
  try {
    await send(email, kind, code);
  } catch {
    await codes.deleteOne({ _id, nonce });
    throw Error("Email delivery failed");
  }
  return true;
}
export async function consumeCode(db, email, kind, code) {
  const codes = db.collection("emailCodes"),
    _id = hash(email);
  const row = await codes.findOneAndUpdate(
    { _id, kind, expires: { $gt: new Date() }, attempts: { $lt: 5 } },
    { $inc: { attempts: 1 } },
  );
  if (
    !row ||
    !crypto.timingSafeEqual(
      digest(row.nonce, code),
      Buffer.from(row.proof, "hex"),
    )
  )
    return false;
  return !!(
    await codes.deleteOne({
      _id,
      nonce: row.nonce,
      expires: { $gt: new Date() },
    })
  ).deletedCount;
}
