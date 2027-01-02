"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, RefreshCw, Terminal } from "lucide-react";
import styles from "./application-logs.module.css";

export default function ServerConsole({ api, onDisabled }) {
  const [source, select] = useState("main");
  const [type, change] = useState("app");
  return <div className={styles.panel}>
    <div className={styles.bar}>
      <select aria-label="Server" value={source} onChange={e => select(e.target.value)}>
        <option value="main">Main Server</option>
        <option value="worker">Import Worker</option>
      </select>
      <select aria-label="Stream" value={type} onChange={e => change(e.target.value)}>
        <option value="app">Runtime</option>
        <option value="build">Build</option>
      </select>
      <small>Admin only · All shops · Read-only</small>
    </div>
    <Stream key={source + type} {...{source, type, api, onDisabled}} />
  </div>;
}

function Stream({ source, type, api, onDisabled }) {
  const [rows, setRows] = useState(null);
  const [error, fail] = useState("");
  const [query, search] = useState("");
  const [auto, toggle] = useState(true);
  const [tick, refresh] = useState(0);
  const [loading, load] = useState(true);
  const [follow, setFollow] = useState(true);
  const disabled = useRef(onDisabled);
  disabled.current = onDisabled;
  const viewport = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    async function update() {
      let delay = 10000;
      if (!document.hidden) {
        load(true);
        try {
          const result = await api("server-console", { source, type }, null, signal);
          if (signal.aborted) return;
          setRows(result.rows);
          fail("");
        } catch (err) {
          if (signal.aborted) return;
          setRows(null);
          if ([401, 403, 404].includes(err.status)) return disabled.current();
          fail(err.status ? err.message : "Unable to reach the studio.");
          delay = 60000;
        } finally {
          if (!signal.aborted) load(false);
        }
      }
      if (auto && !signal.aborted) timer = setTimeout(update, delay);
    }
    if (auto || tick) update();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, source, type, auto, tick]);

  useEffect(() => {
    if (follow) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [rows, query, follow]);

  const needle = query.trim().toLowerCase();
  const lines = (rows || []).filter(r => [r.message, r.instance, r.level, r.at].some(x => x.toLowerCase().includes(needle)));
  return <>
    <div className={styles.console}>
      <div className={styles.caption}>
        <Terminal size={17} /> veyra/{source}/{type} · UTC
        <span>{error ? "Unavailable" : loading ? "Fetching…" : auto ? "Auto · 10s" : "Paused"}</span>
      </div>
      <div className={styles.output} ref={viewport} role="region" aria-label="Render log output" tabIndex={0}
        onScroll={({currentTarget: el}) => setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24)}>
        {error ? <div role="alert">{error}</div> : lines.length ? lines.map((r,i) =>
          <div key={r.at + i} className={styles.entry}>
            <time dateTime={r.at}>{r.at.slice(0,-1).replace("T"," ")}</time>{" "}
            <b>{r.instance || source}</b>{" "}
            <strong data-level={r.level}>[{r.level.toUpperCase()}]</strong>{" "}{r.message}
          </div>) : !rows ? "Fetching Render logs…" : rows.length ? "No matching lines." : "No entries in the last hour."}
      </div>
    </div>
    <div className={styles.bar}>
      <input type="search" aria-label="Search server logs" placeholder="Filter lines…" value={query} onChange={e => search(e.target.value)} />
      <button onClick={() => { refresh(0); toggle(!auto); load(false); }}>
        {auto ? <Pause size={15}/> : <Play size={15}/>}{auto ? "Pause" : "Resume"}
      </button>
      <button disabled={loading} onClick={() => refresh(n => n + 1)}><RefreshCw size={15}/>Refresh</button>
      {!follow && <button onClick={() => setFollow(true)}>Jump to latest ↓</button>}
      <small>{lines.length} shown · Latest 100 in the last hour</small>
    </div>
  </>;
}
