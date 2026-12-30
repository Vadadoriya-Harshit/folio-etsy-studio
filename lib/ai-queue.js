// The limits collection already has a TTL index on expires. Mongo assigns
// start times across processes, including model fallbacks and content retries.
const slot = { _id: "bulk-ai:pace" };
const cooldown = { _id: "bulk-ai:cooldown" };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function pauseAI(db, err) {
  const expires = new Date(Date.now() + err.retryAfter * 1000);
  console.warn(err.daily ? "Gemini daily quota pause" : "Gemini rate limit pause", err.retryAfter, "seconds");
  await db.collection("limits").updateOne(cooldown,
    { $max: err.daily ? { expires, dailyUntil: expires } : { expires } },
    { upsert: true });
}

export async function pausedUntil(db) {
  const row = await db.collection("limits").findOne(cooldown);
  return row?.expires > new Date() ? row : null;
}

export async function aiPermit(db, gap, signal) {
  signal.throwIfAborted();
  const spacing = Math.min(10000, Math.max(0, Math.ceil(Number(gap) || 0)));
  if (spacing) {
    const reserved = await db.collection("limits").findOneAndUpdate(slot, [
      { $set: { start: { $max: ["$$NOW", { $ifNull: ["$next", "$$NOW"] }] } } },
      { $set: { next: { $add: ["$start", spacing] }, expires: { $add: ["$start", 60000] } } },
    ], { upsert: true, returnDocument: "after" });
    const delay = reserved.start.getTime() - Date.now();
    if (delay > 0) await wait(delay);
  }
  signal.throwIfAborted();
  const paused = await pausedUntil(db);
  if (paused) throw Object.assign(Error("Gemini quota cooldown"), {
    retryAfter: Math.max(1, Math.ceil((paused.expires - Date.now()) / 1000)),
    daily: paused.dailyUntil > new Date(), sharedPause: true,
  });
}

// Use one idle poll per server. Fill lanes only when there is queued work.
export function startAIQueue(database, job, source, env = process.env) {
  if (!env.GEMINI_API_KEY?.trim()) return () => {};
  const remote = source === "worker";
  const count = Math.min(remote ? 4 : 12, Math.max(1, Math.floor(Number(env.GEMINI_WORKERS) || (remote ? 3 : 6))));
  let stopped = false, running = 0, timer, checking = false;
  function schedule(delay) {
    if (stopped || timer || checking) return;
    timer = setTimeout(pump, delay);
    timer.unref();
  }
  async function pump() {
    timer = null;
    if (stopped || running >= count) return;
    checking = true;
    let delay = 1500, claimed = false;
    try {
      const db = await database();
      const pause = await pausedUntil(db);
      if (pause) {
        delay = Math.min(60000, Math.max(500, pause.expires - Date.now()));
        return;
      }
      if (stopped || process.memoryUsage().rss / 1048576 > (Number(env.MEMORY_GUARD_MB) || 400)) return;
      const started = () => { claimed = true; checking = false; schedule(70); };
      running++;
      try {
        const worked = await job(db, source, started);
        if (worked) delay = 100;
      } finally {
        running--;
      }
    } catch {
      delay = 10000;
      console.warn("Gemini queue delayed");
    } finally {
      if (!claimed) checking = false;
      schedule(delay);
    }
  }
  schedule(500);
  return () => { stopped = true; clearTimeout(timer); };
}
