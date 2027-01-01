"use client";
import { useEffect, useRef, useState } from "react";
import { Server, Cpu, Film, Database, RefreshCw } from "lucide-react";
import s from "./application-logs.module.css";

function Gauge({ value, label, text, detail, tone }) {
  const [fill, setFill] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFill(Math.max(0, Math.min(100, value ?? 0))));
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <div className={s.metric}>
    <div className={s.ring} data-tone={tone}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="43" stroke="var(--line)" />
        {value != null && <circle cx="50" cy="50" r="43" pathLength="100" stroke="currentColor"
          strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100-fill} />}
      </svg>
      <b>{text}</b>
    </div>
    <div><strong>{label}</strong><small>{detail}</small></div>
  </div>;
}
const tone = n => n == null ? "unknown" : n >= 90 ? "high" : n >= 75 ? "watch" : "ok";
const percent = n => n == null ? "—" : Math.round(n) + "%";
function Service({ name, icon: Icon, data }) {
  if (!data) return null;
  const { cpu, cores, memory, capacity, uptime, seconds } = data;
  const ram = capacity ? memory * 100 / capacity : null;
  const level = data.unavailable ? "unknown" : tone(Math.max(cpu ?? 0, ram ?? 0));
  return <section className={s.card}>
    <div className={s.heading}><Icon size={18}/>{name}
      <span data-tone={level}>{{unknown:"Unavailable",high:"High load",watch:"Elevated",ok:"Online"}[level]}</span>
    </div>
    {data.unavailable ? <p role="status">No reading received. The worker may be waking up.</p> : <>
      <div className={s.pair}>
        <Gauge value={cpu} label="CPU" text={percent(cpu)} tone={tone(cpu)}
          detail={cores ? cores + " vCPU limit" : "Process · 1 core basis"} />
        <Gauge value={ram} label="Memory" text={ram == null ? memory + " MiB" : percent(ram)} tone={tone(ram)}
          detail={capacity ? memory + " / " + capacity + " MiB" : "Process RSS"} />
      </div>
      <div className={s.foot}>Up {Math.floor(uptime/3600)}h {Math.floor(uptime/60)%60}m
        <span>CPU sample · {seconds}s</span></div>
    </>}
  </section>;
}
export default function SystemHealth({ api, onDisabled }) {
  const [data, set] = useState(null);
  const [auto, toggle] = useState(true);
  const [tick, refresh] = useState(0);
  const [loading, load] = useState(true);
  const [error, fail] = useState(false);
  const disabled = useRef(onDisabled);
  disabled.current = onDisabled;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer, active = false;
    async function update() {
      if (document.hidden || active || signal.aborted) return;
      clearTimeout(timer);
      active = true;
      load(true);
      try {
        const result = await api("system-health", {}, null, signal);
        if (signal.aborted) return;
        set({ ...result, updated: new Date().toLocaleTimeString() });
        fail(false);
      } catch (e) {
        if (signal.aborted) return;
        if ([401,403,404].includes(e.status)) return disabled.current();
        fail(true);
        set(null);
      } finally {
        active = false;
        if (!signal.aborted) load(false);
      }
      if (auto && !signal.aborted) timer = setTimeout(update, 10000);
    }
    update();
    if (auto) document.addEventListener("visibilitychange", update);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener("visibilitychange", update); };
  }, [api, auto, tick]);
  const db = data?.database;
  return <>
    <div className={s.head}>
      <div><h2>System health</h2><p role="status">{loading ? "Checking services…" : data ? "Updated " + data.updated + " · Local time" : "Readings unavailable"}</p></div>
      <div className={s.actions}>
        <label><input type="checkbox" checked={auto} onChange={e => toggle(e.target.checked)} /> Auto-refresh · 10s</label>
        <button disabled={loading} onClick={() => refresh(n => n + 1)}><RefreshCw size={15}/> Refresh</button>
      </div>
    </div>
    {error && <p role="alert">Could not reach the health service. Try refreshing in a moment.</p>}
    {data && <>
      <div className={s.health}>
        <Service name="Main Server" icon={Server} data={data.main}/>
        <Service name="Import Worker" icon={Cpu} data={data.imports}/>
        <Service name="Video Worker" icon={Film} data={data.video}/>
      </div>
      <section className={s.card}>
        <div className={s.heading}><Database size={18}/>MongoDB
          <span data-tone={db.unavailable ? "high" : db.ping >= 500 ? "watch" : "ok"}>
            {db.unavailable ? "Ping failed" : db.ping >= 500 ? "Slow response" : "Connected"}
          </span>
        </div>
        {!db.unavailable && <div className={s.database}>
          <Gauge value={db.ping/5} text={db.ping + " ms"} label="Response time" detail="Ring fills at 500 ms" tone={db.ping >= 500 ? "watch" : "ok"}/>
          <div><strong>{db.storage == null ? "Unavailable" : db.storage.toLocaleString() + " MiB"}</strong><small>Database storage including indexes</small></div>
        </div>}
      </section>
      <p>CPU and memory turn amber at 75% and red at 90%. If server limits are unavailable, readings show the app process only.</p>
    </>}
  </>;
}
