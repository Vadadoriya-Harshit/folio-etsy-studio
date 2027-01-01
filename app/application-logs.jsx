"use client";
import { useEffect, useRef, useState } from "react";
import { Server, Cpu, RefreshCw, ScrollText } from "lucide-react";
import SystemHealth from "./system-health";
import AIStatus from "./ai-status";
import ServerConsole from "./server-console";
import styles from "./application-logs.module.css";

const sources = [["main", "Main Server", Server], ["worker", "Import Worker", Cpu]];
const levels = { all: "All events", info: "Info", warning: "Warning", error: "Error" };
function duration(ms) {
  if (ms == null) return "—";
  return ms < 1000 ? ms + " ms" : (ms / 1000).toFixed(2) + " s";
}
export default function ApplicationLogs({ api, onDisabled, serverConsole }) {
  const [view, selectView] = useState("Events");
  return (
    <section className={styles.logs} aria-label="Application logs">
      <div className={styles.tabs} role="group" aria-label="Log view">
        {["Events", "AI Status", ...(serverConsole ? ["Server Console", "System Health"] : [])].map(tab =>
          <button key={tab} aria-pressed={view === tab} onClick={() => selectView(tab)}>{tab}</button>)}
      </div>
      {view === "AI Status" ? <AIStatus api={api} onDisabled={onDisabled} /> :
       serverConsole && view === "System Health" ? <SystemHealth api={api} onDisabled={onDisabled} /> :
       serverConsole && view === "Server Console" ? <ServerConsole api={api} onDisabled={onDisabled} /> :
        <ShopEvents api={api} onDisabled={onDisabled} />}
    </section>
  );
}

function ShopEvents({ api, onDisabled }) {
  const [source, select] = useState("main");
  const [data, setData] = useState(null);
  const [level, filter] = useState("all");
  const [query, search] = useState("");
  const [error, fail] = useState("");
  const [loading, load] = useState(true);
  const [tick, refresh] = useState(0);
  const [auto, toggle] = useState(true);
  const disabled = useRef(onDisabled);
  disabled.current = onDisabled;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    async function update() {
      if (!document.hidden) {
        load(true);
        try {
          const result = await api("application-logs", {}, null, signal);
          if (signal.aborted) return;
          setData({ ...result, updated: new Date().toLocaleTimeString() });
          fail("");
        } catch (e) {
          if (signal.aborted) return;
          if (e.status === 404 || e.status === 401 || e.status === 403) return disabled.current();
          setData(null);
          fail("Could not load events. Try refreshing in a moment.");
        } finally {
          if (!signal.aborted) load(false);
        }
      }
      if (auto && !signal.aborted) timer = setTimeout(update, 10000);
    }
    update();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, auto, tick]);
  const rows = data?.[source] || [];
  const visible = rows.filter((row) => (level === "all" || row.level === level) &&
    (row.message + " " + (row.detail || "")).toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <div className={styles.head}>
        <div><h2>Application logs</h2><p>Latest 100 events per server for this shop · Last 7 days · Local time</p></div>
        <div className={styles.actions}>
          <label><input type="checkbox" checked={auto} onChange={(e) => toggle(e.target.checked)} /> Auto-refresh · 10s</label>
          <button disabled={loading} onClick={() => refresh((n) => n + 1)}><RefreshCw size={15}/> Refresh</button>
        </div>
      </div>
      <div className={styles.servers}>
        {sources.map(([id, title, Icon]) => (
          <button key={id} aria-pressed={source === id} onClick={() => { select(id); filter("all"); search(""); }}>
            <Icon size={22} />
            <span><strong>{title}</strong><small>{id === "main" ? "Studio, AI & Etsy" :
              data && !data.configured ? "Not configured" : "Product imports & AI"}</small></span>
            <b>{data?.[id].length ?? "—"}</b>
          </button>
        ))}
      </div>
      <div className={styles.panel}>
        <div className={styles.bar}>
          <input type="search" aria-label="Search events" placeholder="Search events" value={query} onChange={(e) => search(e.target.value)} />
          <select aria-label="Filter severity" value={level} onChange={(e) => filter(e.target.value)}>
            {Object.entries(levels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
          <small role="status">{loading ? "Refreshing…" : data ? visible.length + " shown · Updated " + data.updated : ""}</small>
        </div>
        {error ? <p className={styles.empty} role="alert">{error}</p> : visible.length ? (
          <div className={styles.scroll}>
            <table>
              <thead><tr><th>Time</th><th>Level</th><th>Event</th><th>Duration</th></tr></thead>
              <tbody>{visible.map((row, i) => (
                <tr key={row.at + "-" + i}>
                  <td>{new Date(row.at).toLocaleString()}</td>
                  <td><span className={styles[row.level]}>{levels[row.level]}</span></td>
                  <td>{row.message}{row.detail && <small data-notranslate> · {row.detail}</small>}</td><td>{duration(row.ms)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <div className={styles.empty}><ScrollText size={28} />
          {loading ? "Loading events…" : rows.length ? "No events match these filters." :
            source === "worker" && !data?.configured ? "Import Worker is not configured. Imports run on the main server." :
            source === "worker" ? "No worker events recorded yet." : "No activity recorded yet. Import or edit a listing to see events here."}
        </div>}
      </div>
    </>
  );
}
