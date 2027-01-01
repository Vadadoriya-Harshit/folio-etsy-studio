import mongoose from "mongoose";
import { startAIQueue } from "../lib/ai-queue.js";
import { ingest, aiJob } from "../lib/bulk-server.js";
import { importServer } from "../lib/import-http.js";

// A dedicated process. No Next app, Etsy publishing, or Etsy account keys.
const env = process.env;
if (!env.MONGODB_URI) throw Error("Missing MONGODB_URI");
const media = [env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET];
if (media.some(Boolean) && !media.every((v) => v?.trim())) throw Error("Incomplete media configuration");
const connection = await mongoose.createConnection(env.MONGODB_URI, {
  maxPoolSize: 6, serverSelectionTimeoutMS: 6000,
}).asPromise();
globalThis.folioMeterDb = connection.db;
const stopQueue = startAIQueue(() => connection.db, aiJob, "worker");
const server = importServer(connection.db, ingest, env);
server.listen(Number(env.PORT || 8080), "0.0.0.0", () => console.info("Folio import worker ready"));
process.once("SIGTERM", () => {
  stopQueue();
  server.close(() => connection.close());
});
