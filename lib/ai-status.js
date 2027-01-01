import { pausedUntil } from "./ai-queue.js";

export function productStatus(row, now) {
  const d = row.d || {};
  const tags = String(d.tags || "").split(",").map(t => t.trim()).filter(Boolean);
  const tagsOK = tags.length >= 3 && tags.length <= 13 && tags.every(t => t.length <= 20)
    && new Set(tags.map(t => t.toLowerCase())).size === tags.length;
  const expired = row.state === "writing" && row.expires && +row.expires <= now;
  const retry = row.state === "waiting" && +row.retryAt > now;
  // Active rewrites take precedence over the previous saved AI result.
  const status = expired || retry ? "Retry"
    : row.state === "writing" ? "Writing"
    : row.state === "waiting" ? "Waiting"
    : row.aiOutcome === "failed" ? "AI failed"
    : row.aiOutcome === "kept" ? "Original text"
    : row.aiOutcome === "generated" || row.ai === true ? "AI draft"
    : row.state === "failed" ? "Other failure" : "No AI record";
  const server = row.aiServer === "main" ? "Main" : row.aiServer === "worker" ? "Worker" : "";
  const seconds = status === "Writing" && row.aiStart ? Math.max(0, now - row.aiStart) / 1000
    : status === "AI draft" && row.aiMs != null ? row.aiMs / 1000 : null;
  return {
    id: String(row._id), name: d.name || d.title || row.path || "Unnamed", sku: d.sku || "",
    status, server, seconds, tags: tags.length, tagsOK, state: row.state,
    note: expired ? "Interrupted · awaiting pickup"
      : retry ? "Retry in " + Math.ceil((row.retryAt - now) / 1000) + "s"
      : status === "Original text" ? (/quota/i.test(row.message || "") ? "Quota reached" : "Existing text retained")
      : status === "AI failed" ? "Review seller facts" : ""
  };
}

export async function readAIStatus(db, { owner, shop }, selected = "") {
  if (typeof selected !== "string" || selected.length > 90 || !owner || typeof shop !== "string")
    throw Error("Invalid batch selection");
  const c = db.collection("bulk");
  const batches = (await c.aggregate([
    { $match: { owner, shop } },
    { $group: { _id: "$batch", recent: { $max: "$created" } } },
    { $sort: { recent: -1, _id: -1 } }
  ], { maxTimeMS: 5000 }).toArray()).map(b => b._id);
  const batch = selected || batches[0] || "";
  const projection = { _id:1, path:1, "d.name":1, "d.title":1, "d.sku":1, "d.tags":1,
    state:1, ai:1, aiOutcome:1, aiStart:1, aiMs:1, aiServer:1, expires:1, retryAt:1, message:1 };
  const [raw, pause] = await Promise.all([
    batches.includes(batch) ? c.find({ owner, shop, batch }, { projection, maxTimeMS:5000 }).sort({path:1}).toArray() : [],
    pausedUntil(db)
  ]);
  const now = Date.now();
  const rows = raw.map(r => productStatus(r, now));
  return { batch, batches, rows, now, pause: pause ? {
    daily: pause.dailyUntil > now, until: +pause.expires
  } : null };
}
