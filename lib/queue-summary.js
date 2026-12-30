export function queueSummary(rows, now = Date.now()) {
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
    }
  }
  if (!main && !worker && !waiting && !retry) return "";
  const seconds = Math.ceil((next - now) / 1000);
  return [
    "Gemini writing " + (main + worker) + " (Main " + main + " / Worker " + worker + ")",
    "Waiting " + waiting,
    retry ? "Retry " + retry + " (next eligible in " + (seconds < 60 ? seconds + "s" : Math.ceil(seconds / 60) + "m") + ")" : "",
  ].filter(Boolean).join(" · ");
}
