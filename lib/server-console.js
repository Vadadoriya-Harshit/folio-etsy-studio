import { logsEnabled } from "./application-logs.js";

export function consoleAllowed(owner, env = process.env) {
  return logsEnabled() && typeof owner === "string" && !!owner &&
    owner === env.SERVER_LOGS_ADMIN_ID?.trim();
}

// Only return the message and selected metadata. Never forward provider error
// bodies, request logs or arbitrary labels to the dashboard.
export function scrubLine(message, env = process.env) {
  let line = String(message ?? "").slice(0, 16384)
    .replace(/\x1b\[[\d;?]*[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "");
  for (const [name, value] of Object.entries(env)) {
    if (/(KEY|SECRET|PASSWORD|TOKEN|MONGODB_URI|DATABASE_URL|CREDENTIAL)/i.test(name) &&
        typeof value === "string" && value.length >= 6) line = line.replaceAll(value, "[redacted]");
  }
  return line
    .replace(/(?:mongodb(?:\+srv)?|postgres(?:ql)?|redis[s]?):\/\/\S+/gi, "[database]")
    .replace(/(?:https?:\/\/|\/api\/)[^\s?]*\?\S+/gi, "[url]")
    .replace(/\b(?:authorization|cookie|password|secret|(?:access_|refresh_)?token|api[_-]?key|x-goog-api-key|otp|client_secret)["']?\s*[:=].*/gi, "[redacted]")
    .replace(/\b(?:Bearer|Basic)\s+\S+/gi, "[redacted]")
    .replace(/[\w.+-]{1,254}@[\w.-]+\.[a-z]{2,}/gi, "[email]")
    .replace(/[A-Za-z0-9_+/=-]{32,}/g, "[redacted]")
    .slice(0, 2000);
}

export async function readConsole(owner, params, env = process.env, request = fetch) {
  if (!consoleAllowed(owner, env)) return { status: 404, error: "Unknown route" };
  const { source, type } = params || {};
  if (!["main", "worker"].includes(source) || !["app", "build"].includes(type))
    return { status: 400, error: "Invalid log stream" };
  const resource = source === "main" ? env.RENDER_SERVICE_ID : env.RENDER_WORKER_SERVICE_ID;
  const ownerId = env.RENDER_WORKSPACE_ID;
  if (!env.RENDER_LOGS_API_KEY || !ownerId || !resource)
    return { status: 503, error: "Render log access is not configured for this service." };
  const query = new URLSearchParams({ ownerId, resource, type, direction: "backward", limit: "100" });
  try {
    const response = await request("https://api.render.com/v1/logs?" + query, {
      headers: { Authorization: "Bearer " + env.RENDER_LOGS_API_KEY, Accept: "application/json" },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (response.status === 429) return { status: 429, error: "Render rate limit reached. Retry in a minute." };
    if ([401, 403].includes(response.status)) return { status: 502, error: "Check the Render token's log permissions." };
    if (!response.ok) throw Error();
    const { logs } = await response.json();
    if (!Array.isArray(logs)) throw Error();
    const rows = [];
    for (const item of logs.slice(0, 100)) {
      const labels = Object.fromEntries((item.labels || []).map(({ name, value }) => [name, value]));
      if (labels.resource !== resource || labels.type !== type || !Number.isFinite(Date.parse(item.timestamp))) continue;
      const level = String(labels.level || "info").toLowerCase();
      rows.push({
        at: new Date(item.timestamp).toISOString(),
        level: /^(debug|info|notice|warn|warning|error|fatal|critical|trace)$/.test(level) ? level : "info",
        instance: /^[a-z0-9-]{1,80}$/i.test(labels.instance || "") ? labels.instance : "",
        message: scrubLine(item.message, env),
      });
    }
    return { rows: rows.reverse().sort((a, b) => a.at.localeCompare(b.at)) };
  } catch {
    return { status: 502, error: "Render logs are temporarily unavailable." };
  }
}
