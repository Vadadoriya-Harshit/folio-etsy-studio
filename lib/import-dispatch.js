import { recordLog } from "./application-logs.js";
import { createHmac, randomBytes } from "node:crypto";

export const maxBytes = 32 * 1024 * 1024;
export const validKey = (key) => /^(?:[a-f0-9]{64}|[a-z0-9+/]{43}=)$/i.test(key || "");
export const ticketAuth = (key, id) => "Folio " + createHmac("sha256", key).update(id).digest("hex");
export const proof = (key, nonce, cloud) => createHmac("sha256", key)
  .update(JSON.stringify(["folio-import-v1", nonce, cloud || ""])).digest("hex");

// No traffic unless explicitly enabled. A cold worker wakes in the background.
// Its proof must match our deployment and media store before we send photos.
export function createDispatcher(env, request = fetch) {
  const key = env.IMPORT_WORKER_KEY;
  let origin;
  try {
    const url = new URL(env.IMPORT_WORKER_URL);
    if (url.protocol === "https:" && !url.username && !url.password &&
        url.pathname === "/" && !url.search && !url.hash && validKey(key) && key !== env.APP_KEY)
      origin = url.origin;
  } catch {}
  // a small free worker takes one folder at a time; a worker given more memory can take IMPORT_WORKER_SLOTS
  const slots = Math.max(1, Math.min(3, Math.floor(Number(env.IMPORT_WORKER_SLOTS)) || 1));
  let probing, readyUntil = 0, retryAt = 0, active = 0;
  const options = { cache: "no-store", redirect: "error" };
  function backoff() {
    readyUntil = 0;
    retryAt = Date.now() + 30000;
  }
  async function warm(db, scope) {
    const nonce = randomBytes(24).toString("hex");
    try {
      const response = await request(origin + "/ready", {
        ...options, headers: { "x-challenge": nonce }, signal: AbortSignal.timeout(65000),
      });
      if (response.status !== 204 ||
          response.headers.get("x-proof") !== proof(key, nonce, env.CLOUDINARY_CLOUD_NAME))
        throw Error();
      readyUntil = Date.now() + 60000;
    } catch {
      backoff();
      void recordLog(db, scope, "main", "workerUnavailable", "warning");
      console.warn("Import worker unavailable. Continuing locally.");
    }
  }
  return async function dispatch(db, scope, form, parallel, onRemote) {
    if (!origin || active >= slots || Date.now() < retryAt) return null;
    if (Date.now() >= readyUntil) {
      if (!probing) probing = warm(db, scope).finally(() => { probing = null; });
      return null;
    }
    if (!parallel) return null;
    active++;
    const id = "import:" + randomBytes(24).toString("hex");
    const tickets = db.collection("locks");
    try {
      // A one-use ticket binds the job to the authenticated shop and database.
      // Never forward seller cookies, OAuth tokens or client-supplied scope.
      await tickets.insertOne({
        _id: id, scope, ai: !!env.GEMINI_API_KEY, expires: new Date(Date.now() + 90000),
      });
      // the main server's own import slot is free again: the worker does the heavy work from here
      onRemote?.();
      const response = await request(origin + "/import", {
        ...options, method: "POST", body: form, signal: AbortSignal.timeout(60000),
        headers: { authorization: ticketAuth(key, id), "x-ticket": id },
      });
      if (!response.ok) {
        void recordLog(db, scope, "worker", response.status === 403 ? "rejected" : "workerFailed", "error");
        throw Error();
      }
      const result = await response.json();
      if (result.resumed === true) return { resumed: true, processor: "worker" };
      if (!["waiting", "draft", "failed"].includes(result.state)) throw Error();
      return { state: result.state, importMs: result.importMs, timing: result.timing, processor: "worker" };
    } catch {
      backoff();
      await tickets.deleteOne({ _id: id }).catch(() => {});
      void recordLog(db, scope, "main", "fallback", "warning");
      console.warn("Import worker request failed. Retrying locally.");
      // ingest rechecks the unique owner/shop/batch/path before saving. If the
      // remote commit raced a timeout the losing writer removes its own assets.
      return null;
    } finally {
      active--;
    }
  };
}

// A worker calls release only after it has accepted a ticket. After that
// point a lost response must fall back to the local idempotent ingest.
export async function routeFolder(db, scope, form, parallel, release, videoWorker, importWorker, light) {
  if (!form.has("video")) return importWorker(db, scope, form, parallel, release);
  let handedOff = false;
  const result = await videoWorker(db, scope, form, true, () => {
    handedOff = true;
    release();
  });
  if (result || handedOff || !light) return result;
  return importWorker(db, scope, form, true, release);
}
