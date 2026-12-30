# Optional Folio import worker

Use this worker only on infrastructure trusted to handle the same private product photos, PDFs, videos and listing data as the main app. One service still works by itself. No browser changes or Etsy callback changes are required.

## Render setup

1. Deploy the main service from `studio-update` first. This creates the unique listing index and ticket expiry index. Leave the worker variables unset for now.
2. In Render, create a new Blueprint for this repo from `studio-update`, using `deploy/import/render.yaml` as the Blueprint path. Review the proposed plan before applying. It should create only one free web service. For a manual Web Service, use Node 24, build with `npm ci --omit=dev`, start with `node --max-old-space-size=256 scripts/import-worker.mjs` and set the health check to `/health`. Prefer the same region as the main app.
3. Set the worker's `MONGODB_URI` to the same Folio database. Use a dedicated database user with find/insert/update on bulk, find/insert/remove on photos and find/remove on locks. Allow its outbound addresses in Atlas. The worker needs no access to accounts or sessions. If the main app uses Cloudinary, copy its three Cloudinary variables to the worker before enabling dispatch. Otherwise leave all three unset on both services.
4. The Blueprint generates `IMPORT_WORKER_KEY`. For manual setup, generate a fresh key locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Set this key in both services via Render's secret environment settings. Keep APP_KEY and Etsy secrets only on the main service. Do not post secrets in chat or Git.
5. Set `IMPORT_WORKER_URL` on the main service to the worker's HTTPS origin, without a path. Keep INGEST_PARALLEL at 2 or 3. Redeploy the main service. Use a small draft-only batch first. Confirm "Worker import complete" in worker logs during overlapping uploads. A sleeping worker may miss the first short batch. Compare the same 100 folders in separate fresh batches before and after enabling the worker.

## Operation

The main app authenticates and rate limits every upload. A background challenge checks worker readiness and media account compatibility. One parallel folder at a time can be forwarded over HTTPS per main process. The worker accepts a signed, single-use ticket tied to the seller and shop in MongoDB. It processes photos and stores drafts using the same ingest function. Only the main app handles shop connections, order alerts and Etsy publishing. The worker does not send keepalives.

If a probe fails, imports stay local. If forwarding fails the main service retries locally and backs off for 30 seconds. A late response can cause repeated processing. The unique owner/shop/batch/path index protects the saved listing. Check and retry failed rows in Folio. No automatic publication.

## Costs and rollback

Both services share workspace hours and bandwidth. A second always-on monitor can exhaust the allowance. Leave the worker unmonitored by external keepalives. Extra upload forwarding can slow a network-bound batch. Remove IMPORT_WORKER_URL from the main app and redeploy to stop forwarding. Suspend the worker separately when idle if needed.


## Optional Gemini writing on both servers

Deploy matching code on both servers before enabling the worker key. The linked Blueprint references the existing Gemini key, model list and application logging switch. For manual setup, give the worker the same GEMINI_API_KEY and GEMINI_MODEL as the main server. Grant find/insert/update on limits for coordination and insert/update on activity for optional logs. An unset worker Gemini key keeps AI on the main server alone.

GEMINI_WORKERS controls local concurrency (main defaults to 6, worker to 3). Set the same GEMINI_GAP_MS on both services when overriding the default 250 ms. The database spaces bulk request starts across the two servers, including model retries. A final HTTP 429 pauses new jobs on both. Quota is shared. Keep an eye on API usage. In-flight work can still finish during cooldown.

Each job is leased to one server, renewed every 45 seconds and recoverable after 180 seconds without renewal. A process crash can require repeating a Gemini request. Stale workers cannot overwrite a newer lease. Check Application logs for each server's AI events. For rollback, remove the worker Gemini key and its Blueprint reference, leaving the main key in place.
