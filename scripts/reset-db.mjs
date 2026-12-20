import env from "@next/env";
import mongoose from "mongoose";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const names = [
  "sessions", "challenges", "oauth", "bulk", "bulkPrefs", "listings",
  "photos", "templates", "settings", "accounts", "users", "activity",
  "progress", "locks", "limits", "emailCodes",
];

async function main() {
  const development = process.env.NODE_ENV !== "production";
  env.loadEnvConfig(process.cwd(), development);
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    console.error("Missing MONGODB_URI. Check the project root .env.local or .env file.");
    process.exitCode = 1;
    return;
  }
  const client = new mongoose.mongo.MongoClient(uri, {
    serverSelectionTimeoutMS: 10000,
  });
  try {
    await client.connect();
    const db = client.db();
    const name = db.databaseName;
    console.log("Connected to", client.options.srvHost || client.options.hosts[0].host, "/", name);
    const list = await db.listCollections({}, {nameOnly:true}).toArray();
    if (!list.length) {
      console.log("No collections here. Check that the app uses this database.");
      return;
    }
    const collections = new Set(list.map(c => c.name));
    const targets = names.filter(n => collections.has(n));
    const foreign = list.filter(c => !names.includes(c.name) && !c.name.startsWith("system."));
    if (["admin","local","config"].includes(name) || foreign.length ||
        !collections.has("users") || !collections.has("challenges") ||
        !collections.has("sessions") || !collections.has("accounts") ||
        !(await db.collection("users").indexes()).some(i => i.unique && i.key.email === 1) ||
        !(await db.collection("accounts").indexes()).some(i => i.unique && i.key["profile.id"] === 1)) {
      console.error("Stopped. This is not a dedicated Folio database or it has unrelated collections. No data deleted.");
      process.exitCode = 1;
      return;
    }
    let total = 0;
    for (const n of targets) {
      const count = await db.collection(n).countDocuments();
      console.log(n, count);
      total += count;
    }
    if (!total) {
      console.log("Already empty. You can sign up.");
      return;
    }
    console.log("This permanently deletes ALL sellers, drafts, photos, TOTP and Etsy connections in this database.");
    console.log("Stop all app and worker instances first. External Etsy listings and Cloudinary files are unchanged.");
    const prompt = createInterface({ input:stdin, output:stdout });
    const phrase = "RESET " + name;
    let reply;
    try {
      reply = await prompt.question('Type "' + phrase + '" to delete or press Enter to cancel: ');
    } finally {
      prompt.close();
    }
    if (reply !== phrase) {
      console.log("Cancelled. No data deleted.");
      return;
    }
    for (const n of targets) {
      const result = await db.collection(n).deleteMany({});
      console.log(n, "deleted", result.deletedCount);
    }
    for (const n of targets) {
      if (await db.collection(n).findOne({}, {projection:{_id:1}})) {
        console.error("Reset incomplete. Stop all writers and check the database.");
        process.exitCode = 1;
        return;
      }
    }
    console.log("Reset verified. Restart Folio and create a new account.");
  } finally {
    await client.close();
  }
}
main().catch(e => {
  const reason = e.code === 18 || e.code === 8000 ? "Check your MongoDB username and password."
    : e.code === 13 ? "Database user lacks required permissions."
    : e.name === "MongoParseError" ? "Check the format of MONGODB_URI."
    : "Check MongoDB connectivity, Atlas network access and database permissions.";
  console.error("Reset failed.", e.name, e.code || "", reason, "Check counts before retrying.");
  process.exitCode = 1;
});
