import { createHash } from "node:crypto";

export const logsEnabled = () => process.env.APPLICATION_LOGS_ENABLED === "true";
const day = 86400000;
const labels = {
  imported: "Product imported",
  resumed: "Previously saved product skipped",
  invalid: "Product import failed",
  workerUnavailable: "Worker readiness check failed. Continuing locally",
  fallback: "Worker request failed. Retrying locally",
  rejected: "Worker rejected the import ticket",
  workerFailed: "Worker returned an unsuccessful response",
  delegated: "Worker handled the import",
  single: "Single listing uploaded",
  edit: "Listing changes saved",
  approve: "Approval recorded",
  rewrite: "AI rewrite requested",
  publish: "Publish request processed",
  delete: "Listings removed",
  simulated: "Test publish completed",
  aiDone: "AI draft prepared",
  aiDaily: "Daily Gemini quota reached · existing text kept for review",
  aiLimited: "Temporary Gemini rate limit · automatic retry scheduled",
  aiKept: "Waiting products moved to review with existing text",
  aiRetry: "AI generation scheduled for retry",
  aiFailed: "AI generation incomplete",
  publishing: "Etsy upload started",
  published: "Listing sent to Etsy",
  etsyDraft: "Draft saved on Etsy",
  queued: "Etsy upload scheduled for retry",
  check: "Verify listing in Etsy Shop Manager",
  failed: "Etsy upload failed",
  partial: "Some changes could not be saved",
  interrupted: "Request interrupted · check saved status",
  requestTimeout: "Request timed out",
  retrySaved: "Upload confirmed after retry",
  error: "Listing request failed",
  busy: "Memory limit approached. Upload deferred",
};
function key({ owner, shop }, source) {
  return "app-log:" + createHash("sha256").update(JSON.stringify([owner, shop, source])).digest("hex");
}

// One capped buffer per seller, shop and process. The existing activity TTL
// index removes inactive buffers. Never store exception text or request data.
export async function recordLog(db, scope, source, code, level = "info", ms, detail) {
  if (!logsEnabled() || !scope?.owner || scope.shop == null ||
      !["main", "worker"].includes(source) || !Object.hasOwn(labels, code) ||
      !["info", "warning", "error"].includes(level)) return;
  const at = Date.now();
  const entry = { at, code, level, ms: Number.isFinite(ms) ? Math.max(0, Math.round(ms)) : null };
  if (typeof detail === "string" && /^[\w .·]{1,80}$/.test(detail)) entry.detail = detail;
  try {
    await db.collection("activity").updateOne(
      { _id: key(scope, source) },
      { $push: { entries: { $each: [entry], $slice: -100 } },
        $set: { expires: new Date(at + 7 * day) } },
      { upsert: true },
    );
  } catch {
    // Logging must never fail an import or cause another Etsy request.
    console.warn("Application log unavailable");
  }
}

export async function readLogs(db, scope) {
  if (!logsEnabled() || !scope?.owner || scope.shop == null) return null;
  const read = async (source) => {
    const doc = await db.collection("activity").findOne({ _id: key(scope, source) },
      { projection: { entries: 1 } });
    return (doc?.entries || []).filter((e) => e.at >= Date.now() - 7 * day &&
      Object.hasOwn(labels, e.code) && ["info", "warning", "error"].includes(e.level))
      .reverse().map(({ at, level, code, ms, detail }) => ({ at, level, message: labels[code], ms, detail }));
  };
  const [main, worker] = await Promise.all([read("main"), read("worker")]);
  return { main, worker, configured: !!(process.env.IMPORT_WORKER_URL && process.env.IMPORT_WORKER_KEY) };
}

const seconds = (ms) => Math.round((ms || 0) / 100) / 10;
// Where one folder's server time went, so a slow batch shows which step to fix.
export const timingText = (t) => t && Number.isFinite(t.total)
  ? "photos " + seconds(t.prep) + " s · storage " + seconds(t.store) + " s · save " + seconds(t.total - (t.prep || 0) - (t.store || 0)) + " s"
  : undefined;

export function importLog(db, scope, result, elapsed) {
  const remote = result.processor === "worker";
  const failed = result.state === "failed";
  if (remote) void recordLog(db, scope, "main", "delegated", "info", elapsed);
  return recordLog(db, scope, remote ? "worker" : "main",
    failed ? "invalid" : result.resumed ? "resumed" : "imported",
    failed ? "error" : "info", remote ? result.importMs : elapsed, timingText(result.timing));
}
