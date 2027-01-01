"use client";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import css from "./application-logs.module.css";

const filters = ["All","AI draft","Writing","Waiting","Retry","Original text","AI failed","Other failure","No AI record","Check tags"];
const matches = (r, key) => key === "All" || (key === "Check tags" ? !r.tagsOK : r.status === key);
const time = ms => new Date(ms).toLocaleTimeString();

export default function AIStatus({api, onDisabled}) {
  const [batch, select] = useState("");
  const [data, set] = useState(null);
  const [filter, choose] = useState("All");
  const [search, query] = useState("");
  const [server, source] = useState("");
  const [auto, toggle] = useState(true);
  const [tick, refresh] = useState(0);
  const [loading, load] = useState(true);
  const [error, fail] = useState("");
  const disabled = useRef(onDisabled);
  disabled.current = onDisabled;
  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    let timer;
    async function update() {
      if (!document.hidden) {
        load(true);
        try {
          const result = await api("ai-status", {batch}, null, signal);
          if (signal.aborted) return;
          set(result);
          fail("");
        } catch(e) {
          if (signal.aborted) return;
          set(null);
          if ([401,403,404].includes(e.status)) return disabled.current();
          fail(e.status === 429 ? "Please wait a minute before refreshing." : "Could not read AI status. Refresh to retry.");
        } finally {
          if (!signal.aborted) load(false);
        }
      }
      if (auto && !signal.aborted) timer = setTimeout(update, 10000);
    }
    update();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, batch, auto, tick]);
  const rows = data?.batch && (!batch || batch === data.batch) ? data.rows : [];
  const count = key => rows.filter(r => matches(r,key)).length;
  const visible = rows.filter(r => matches(r,filter) && (!server || r.server === server)
    && (r.name+" "+r.sku).toLowerCase().includes(search.trim().toLowerCase()));
  const generated = count("AI draft");
  return <>
    <div className={css.head}>
      <div><h2>AI writing status</h2><p>Saved products in this shop · Read only · Local time</p></div>
      <div className={css.actions}>
        <label><input type="checkbox" checked={auto} onChange={e=>toggle(e.target.checked)}/> Auto-refresh · 10s</label>
        <button disabled={loading} onClick={()=>refresh(n=>n+1)}><RefreshCw size={15}/>{loading ? "Checking…" : "Run query"}</button>
      </div>
    </div>
    {error && <div role="alert">{error}</div>}
    <div className={css.panel}>
      <div className={css.bar}>
        <select aria-label="Product batch" value={batch} onChange={e=>{select(e.target.value); choose("All"); source(""); query("");}}>
          <option value="">Latest batch{data?.batches[0] ? " · "+data.batches[0] : ""}</option>
          {data?.batches.map(b=><option key={b} value={b}>{b}</option>)}
        </select>
        <select aria-label="Last AI server" value={server} onChange={e=>source(e.target.value)}>
          <option value="">All servers</option><option>Main</option><option>Worker</option>
        </select>
        <input type="search" placeholder="Product name or SKU" aria-label="Search products" value={search} onChange={e=>query(e.target.value)}/>
        <small role="status">{data && visible.length+" shown · "+time(data.now)}</small>
      </div>
      {data && <div className={css.aiSummary}>
        <strong>{generated} of {rows.length} saved products have AI drafts</strong>
        <progress aria-label="AI drafts" value={generated} max={rows.length || 1}/>
        {data.pause && <p role="status">Gemini {data.pause.daily ? "daily quota" : "rate limit"} · Queue paused until {time(data.pause.until)}. Quota availability may change.</p>}
        <div className={css.tabs} role="group" aria-label="Filter results">
          {filters.map(k=><button key={k} aria-pressed={filter===k} onClick={()=>choose(k)}>
            {k === "AI draft" ? "AI drafts" : k}<b>{count(k)}</b></button>)}
        </div>
        <p>Counts cover the whole batch. Check tags includes any product with missing, duplicate, too many or overlong tags.</p>
      </div>}
      {visible.length ? <div className={css.scroll}><table>
        <thead><tr>{["Product","AI status","Details","Last AI server","AI time","Tags","Listing state"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{visible.map(r=><tr key={r.id}>
          <td><b>{r.name}</b><br/><small>{r.sku}</small></td>
          <td><span className={r.status==="AI draft"?css.info:r.status==="AI failed"||r.status==="Other failure"?css.error:css.warning}>{r.status}</span></td>
          <td>{r.note || "—"}</td><td>{r.server || "—"}</td>
          <td>{r.seconds==null?"—":r.seconds.toFixed(1)+"s"}</td>
          <td>{r.tagsOK?r.tags:<span className={css.warning}>{r.tags} · Check</span>}</td><td>{r.state}</td>
        </tr>)}</tbody>
      </table></div> : <div className={css.empty}>{loading ? "Reading status…" : error ? "Status unavailable" : !rows.length ? "No saved products in this batch" : "No matching products"}</div>}
    </div>
  </>;
}
