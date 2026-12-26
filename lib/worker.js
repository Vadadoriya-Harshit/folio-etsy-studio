// Run independently of the browser on long-lived Next.js Node servers.
// MongoDB leases protect every job across restarts and overlapping instances.
export async function startWorker() {
  if (
    !process.env.MONGODB_URI ||
    !process.env.APP_KEY ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    globalThis.folioWorker
  )
    return;
  const { database } = await import("./store.js");
  const { aiJob, publishJob, recover, purgeJob } = await import("./bulk-server.js");
  const { alertJob, enabled } = await import("./order-alerts.js");
  globalThis.folioWorker = true;
  function schedule(fn, idle) {
    async function next() {
      let delay = idle;
      try {
        if (await fn(await database())) delay = 150;
      } catch {
        delay = 12000;
        console.warn("Folio background job delayed");
      }
      setTimeout(next, delay).unref();
    }
    setTimeout(next, 1000).unref();
  }
  schedule(recover, 30000);
  schedule(purgeJob, 600000);
  // up to 5 products upload to Etsy at the same time (PUBLISH_WORKERS), each takes its own row
  for (let i = 0; i < Math.min(8, Math.max(1, Number(process.env.PUBLISH_WORKERS) || 3)); i++) schedule(publishJob, 4000);
  if (enabled()) schedule(alertJob, 120000);
  if (process.env.GEMINI_API_KEY)
    for (let i = 0; i < Math.min(12, Math.max(1, Number(process.env.GEMINI_WORKERS) || 6)); i++) schedule(aiJob, 1500);
}
