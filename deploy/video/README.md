# Optional video worker

A second service that only handles folders containing a video clip, so they do not wait behind photo imports. It is the same program as the import worker. Nothing changes in the browser.

1. Deploy the main service from `studio-update` first.
2. In Render create a Blueprint from `deploy/video/render.yaml` (or a manual Web Service: Node 24, build `npm ci --omit=dev`, start `node --max-old-space-size=256 scripts/import-worker.mjs`, health check `/health`, same region as the main app).
3. Give it the same `MONGODB_URI`, the same three Cloudinary variables as the main app (if the main app uses Cloudinary) and an `IMPORT_WORKER_KEY` (a 256-bit key; it may be the same value as the import worker's key, or a different one). Add Gemini variables only if you want AI writing on this service too, as described in `deploy/import/README.md`.
4. On the **main** service set `IMPORT_VIDEO_WORKER_URL` to the video worker's HTTPS address (no path). If you used a different key, also set `IMPORT_VIDEO_WORKER_KEY`. Redeploy the main service.
5. `IMPORT_VIDEO_WORKER_SLOTS` (main) and `IMPORT_WORKER_SLOTS` (worker) set how many video folders go at once. 1 is right for a free instance. Raise both to 2 only on an instance with at least 1 GB of memory.

If the video worker sleeps, fails or is busy, the main service handles the folder itself and waits 30 seconds before trying the worker again. To switch it off, remove `IMPORT_VIDEO_WORKER_URL` and redeploy the main service.
