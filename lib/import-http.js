import { measureServer, healthAuthorized } from "./system-health.js";
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { maxBytes, proof, validKey, ticketAuth } from "./import-dispatch.js";

export function importServer(db, ingest, env) {
  const key = env.IMPORT_WORKER_KEY;
  if (!validKey(key)) throw Error("Set a dedicated 256-bit IMPORT_WORKER_KEY");
  // one folder at a time unless the worker was given room for more (IMPORT_WORKER_SLOTS, at most 3)
  const slots = Math.max(1, Math.min(3, Math.floor(Number(env.IMPORT_WORKER_SLOTS)) || 1));
  let active = 0;
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const end = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(body && JSON.stringify(body));
    };
    if (req.method === "GET" && req.url === "/metrics") {
      if (!healthAuthorized(req.headers, key)) return end(403);
      try { return end(200, await measureServer()); }
      catch { return end(503); }
    }
    if (req.method === "GET" && req.url === "/health") return end(200, { ok: true });
    if (req.method === "GET" && req.url === "/ready") {
      const nonce = req.headers["x-challenge"];
      if (!/^[a-f0-9]{48}$/.test(nonce)) return end(400);
      res.setHeader("x-proof", proof(key, nonce, env.CLOUDINARY_CLOUD_NAME));
      return end(204);
    }
    if (req.method !== "POST" || req.url !== "/import") return end(404);
    const token = Buffer.from(req.headers.authorization || "");
    const id = req.headers["x-ticket"];
    if (!/^import:[a-f0-9]{48}$/.test(id)) return end(403);
    const auth = Buffer.from(ticketAuth(key, id));
    if (token.length !== auth.length || !timingSafeEqual(auth, token)) return end(403);
    const length = Number(req.headers["content-length"]);
    const type = req.headers["content-type"] || "";
    if (!length || length > maxBytes || !/^multipart\/form-data;/i.test(type)) return end(413);
    if (active >= slots || process.memoryUsage().rss / 1048576 > (Number(env.MEMORY_GUARD_MB) || 400))
      return end(503);
    active++;
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const ticket = await db.collection("locks").findOneAndDelete({
        _id: id, expires: { $gt: new Date() },
      });
      if (!ticket) return end(403);
      const form = await new Response(Buffer.concat(chunks), { headers: { "content-type": type } }).formData();
      chunks.length = 0;
      const result = await ingest(db, ticket.scope, form, undefined, ticket.ai);
      // Allow transient storage failures to retry on the main service.
      if (result.state === "failed" && /cloudinary|store the photos/i.test(result.message)) return end(502);
      console.info("Worker import complete", result.importMs || 0, "ms");
      return end(200, { resumed: result.resumed, state: result.state, importMs: result.importMs, timing: result.timing });
    } catch {
      return end(503);
    } finally {
      active--;
    }
  });
  server.requestTimeout = 45000;
  server.headersTimeout = 10000;
  return server;
}
