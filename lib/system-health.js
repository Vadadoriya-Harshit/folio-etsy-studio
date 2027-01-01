import { readFile } from "node:fs/promises";
import { timingSafeEqual } from "node:crypto";
import { ticketAuth, validKey } from "./import-dispatch.js";

const mib = bytes => Math.round(bytes / 1048576);
const positive = n => Number.isFinite(n) && n > 0;
async function counter(file) {
  try { return (await readFile("/sys/fs/cgroup/" + file, "utf8")).trim(); }
  catch { return ""; }
}
async function sample() {
  const stat = await counter("cpu.stat");
  const { user, system } = process.cpuUsage();
  return { time: performance.now(), used: Number(stat.match(/^usage_usec (\d+)/m)?.[1]), process: user + system };
}

export function cpuReading(a, b, quota) {
  const [limit, period] = quota.split(" ").map(Number);
  const allocated = positive(limit) && positive(period) && Number.isFinite(b.used - a.used);
  const cores = allocated ? limit / period : 1;
  const elapsed = (b.time - a.time) * 1000;
  const delta = allocated ? b.used - a.used : b.process - a.process;
  return { cpu: elapsed > 0 && delta >= 0 ? Math.round(100 * delta / elapsed / cores) : null,
    cores: allocated ? cores : null, seconds: Math.round(elapsed / 100000) / 10 };
}

let previous, pending;
async function measure() {
  const a = previous && performance.now() - previous.time < 25000 ? previous : await sample();
  if (performance.now() - a.time < 500) await new Promise(resolve => setTimeout(resolve, 550));
  const [b, quota, current, max] = await Promise.all([
    sample(), counter("cpu.max"), counter("memory.current"), counter("memory.max"),
  ]);
  previous = b;
  const container = positive(Number(max)) && positive(Number(current));
  return {
    ...cpuReading(a, b, quota),
    memory: mib(container ? Number(current) : process.memoryUsage().rss),
    capacity: container ? mib(Number(max)) : null,
    uptime: Math.floor(process.uptime()),
  };
}
export function measureServer() {
  return pending ||= measure().finally(() => { pending = null; });
}

export function healthAuthorized(headers, key, now = Date.now()) {
  const stamp = headers["x-health-time"];
  if (!validKey(key) || !/^\d{13}$/.test(stamp) || Math.abs(now - Number(stamp)) > 30000) return false;
  const expected = Buffer.from(ticketAuth(key, "health:" + stamp));
  const token = Buffer.from(headers.authorization || "");
  return token.length === expected.length && timingSafeEqual(token, expected);
}

async function worker(url, key, request) {
  if (!url) return null;
  try {
    const target = new URL(url);
    if (target.protocol !== "https:" || target.username || target.password || target.pathname !== "/" ||
        target.search || target.hash || !validKey(key)) throw Error();
    const stamp = String(Date.now());
    const res = await request(target.origin + "/metrics", {
      headers: { "x-health-time": stamp, authorization: ticketAuth(key, "health:" + stamp) },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (!Number.isFinite(data.memory) || !Number.isFinite(data.uptime)) throw Error();
    return Object.fromEntries(["cpu","cores","seconds","memory","capacity","uptime"]
      .map(k => [k, Number.isFinite(data[k]) && data[k] >= 0 ? data[k] : null]));
  } catch { return { unavailable: true }; }
}

export async function databaseHealth(db) {
  const start = performance.now();
  try {
    const result = await db.command({ ping: 1 }, { timeoutMS: 2500 });
    if (result.ok !== 1) throw Error();
  } catch { return { unavailable: true }; }
  const ping = Math.round(performance.now() - start);
  try {
    const stats = await db.command({ dbStats: 1, scale: 1 }, { timeoutMS: 2500 });
    const bytes = stats.storageSize + stats.indexSize;
    if (Number.isFinite(bytes)) return { ping, storage: mib(bytes) };
  } catch { /* Atlas roles may only permit ping. */ }
  return { ping };
}

export async function systemHealth(db, env = process.env, request = fetch) {
  const [main, imports, video, database] = await Promise.all([
    measureServer(), worker(env.IMPORT_WORKER_URL, env.IMPORT_WORKER_KEY, request),
    worker(env.IMPORT_VIDEO_WORKER_URL, env.IMPORT_VIDEO_WORKER_KEY || env.IMPORT_WORKER_KEY, request),
    databaseHealth(db),
  ]);
  return { main, imports, video, database };
}
