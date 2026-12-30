export function queueStats(rows, now = Date.now()) {
  let kept = 0, failed = 0, generated = 0;
  let main = 0, worker = 0, waiting = 0, retry = 0, next = Infinity;
  for (const row of rows) {
    if (row.state === "writing") {
      if (row.aiServer === "worker") worker++;
      else main++;
    } else if (row.state === "waiting") {
      const due = Date.parse(row.retryAt);
      if (due > now) {
        retry++;
        next = Math.min(next, due);
      } else waiting++;
    } else if (row.state === "failed") failed++;
    else if (row.aiOutcome === "kept" || (!row.ai && row.attempt >= 5)) kept++;
    else if (row.ai) generated++;
  }
  const pending = main + worker + waiting + retry;
  return { main, worker, waiting, retry, next, kept, failed, generated, pending,
    total: rows.length, processed: rows.length - pending };
}

export function queueSummary(rows, now = Date.now()) {
  const { main, worker, waiting, retry, next } = queueStats(rows, now);
  if (!main && !worker && !waiting && !retry) return "";
  const seconds = Math.ceil((next - now) / 1000);
  return [
    "Gemini writing " + (main + worker) + " (Main " + main + " / Worker " + worker + ")",
    "Waiting " + waiting,
    retry ? "Retry " + retry + " (next eligible in " + (seconds < 60 ? seconds + "s" : Math.ceil(seconds / 60) + "m") + ")" : "",
  ].filter(Boolean).join(" · ");
}
