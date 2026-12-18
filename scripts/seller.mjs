import { appOrigin } from "../lib/config.js";
import { database, random, audit } from "../lib/store.js";
import { address, invite } from "../lib/auth.js";
const [, , action, raw] = process.argv;
let db;
try {
  if (!["invite", "reset", "disable"].includes(action)) throw Error();
  const email = address.parse(raw);
  db = await database();
  if (action === "disable") {
    const result = await db
      .collection("users")
      .updateOne(
        { email },
        { $set: { disabled: true, version: random() }, $unset: { invite: "" } },
      );
    if (!result.matchedCount) throw Error();
    console.log("Access disabled.");
  } else {
    const token = await invite(db, email, action === "reset");
    console.log(
      "Private one-time link (24 hours): " +
        appOrigin() +
        "/#invite=" +
        token,
    );
  }
  const user = await db.collection("users").findOne({ email });
  await audit(db, user._id, "operator-" + action);
} catch {
  console.error(
    "Check configuration and seller email. Use invite for new accounts, reset only after verifying the owner, or disable to revoke access.",
  );
  process.exitCode = 1;
} finally {
  if (db) await db.client.close();
}
