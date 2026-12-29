"use client";
import { DashSkeleton } from "./skeleton";
import { useEffect, useMemo, useState } from "react";
import { useFull } from "./full";
import Listings, { Editor } from "./listings-manager";
import OrderHistory from "./order-history";
import Finance from "./finance";
import { RefreshCw, Pencil, Eye, Heart, Package, Wallet, Gauge, Layers, ExternalLink } from "lucide-react";

const nf = new Intl.NumberFormat("en-IN");
const money = (v, c) => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: c || "USD", maximumFractionDigits: v < 100 ? 2 : 0 }).format(v);
  } catch {
    return nf.format(Math.round(v)) + " " + (c || "");
  }
};
const dlabel = (t) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function useCount(n) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof n !== "number" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setV(n);
    let raf, t0;
    const step = (t) => {
      t0 = t0 ?? t;
      const k = Math.min(1, (t - t0) / 700);
      setV(n * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [n]);
  return v;
}

function Kpi({ icon: Icon, label, value, num, fmt, note, tone, onClick, hint }) {
  const c = useCount(num);
  const shown = typeof num === "number" ? (fmt ? fmt(c) : Math.round(c)) : value;
  return (
    <button type="button" className={"insKpi " + (tone || "")} onClick={onClick} title={hint} disabled={!onClick}>
      <span className="insKpiIcon"><Icon size={18} /></span>
      <div>
        <small>{label}</small>
        <b>{shown}</b>
        {note && <em>{note}</em>}
      </div>
    </button>
  );
}

function Revenue({ days, currency }) {
  const [range, setRange] = useState(30),
    [metric, setMetric] = useState("gross"),
    [hover, setHover] = useState(null);
  const list = days.slice(-range),
    max = Math.max(1, ...list.map((d) => d[metric])),
    W = 640, H = 200, P = 8;
  const x = (i) => P + (i * (W - P * 2)) / Math.max(1, list.length - 1),
    y = (v) => H - P - (v / max) * (H - P * 2 - 10);
  const line = list.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d[metric]).toFixed(1)}`).join(" ");
  const area = `${line} L${x(list.length - 1)} ${H - P} L${x(0)} ${H - P} Z`;
  const sum = list.reduce((a, d) => a + d[metric], 0);
  const h = hover != null ? list[hover] : null;
  const f = useFull();
  return (
    <section className={"insCard insWide" + f.cls}>
      <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!">
        <div>
          <h3>{metric === "gross" ? "Revenue" : "Orders"}</h3>
          <p>
            <b>{metric === "gross" ? money(sum, currency) : nf.format(sum)}</b> in the last {range} days
          </p>
        </div>
        <div className="insToggles tw:inline-flex! tw:flex-wrap! tw:gap-1!">
          <div role="group" aria-label="Metric">
            {[["gross", "Revenue"], ["orders", "Orders"]].map(([k, t]) => (
              <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>{t}</button>
            ))}
          </div>
          <div role="group" aria-label="Range">
            {[7, 30, 90].map((n) => (
              <button key={n} aria-pressed={range === n} onClick={() => setRange(n)}>{n}d</button>
            ))}
          </div>
        </div>
        {f.btn}
      </div>
      <div className="insChart" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${metric} over the last ${range} days`}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setHover(Math.max(0, Math.min(list.length - 1, Math.round(((e.clientX - r.left) / r.width) * (list.length - 1)))));
          }}>
          <defs>
            <linearGradient id="insFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--green)" stopOpacity=".28" />
              <stop offset="1" stopColor="var(--green)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H - P - f * (H - P * 2 - 10)} y2={H - P - f * (H - P * 2 - 10)} className="insGrid" />)}
          <path d={area} fill="url(#insFill)" />
          <path d={line} className="insLine" />
          {h && <><line x1={x(hover)} x2={x(hover)} y1="0" y2={H} className="insCursor" /><circle cx={x(hover)} cy={y(h[metric])} r="4.5" className="insDot" /></>}
        </svg>
        {h && (
          <div className="insTip" style={{ left: `${(x(hover) / W) * 100}%` }}>
            <b>{dlabel(h.date)}</b>
            {metric === "gross" ? money(h.gross, currency) : h.orders + " orders"}
          </div>
        )}
        <div className="insAxis"><span>{dlabel(list[0].date)}</span><span>{dlabel(list[list.length - 1].date)}</span></div>
      </div>
    </section>
  );
}

function Donut({ bands, total, band, onPick }) {
  const parts = [["strong", "Strong 80+", "var(--ok)"], ["fair", "Fair 60 to 79", "var(--gold)"], ["weak", "Needs work", "var(--bad)"]];
  const R = 52, C = 2 * Math.PI * R;
  let off = 0;
  const f = useFull();
  return (
    <section className={"insCard" + f.cls}>
      <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>Listing quality</h3><p>Checklist score per listing</p></div>{f.btn}</div>
      <div className="insDonut">
        <svg viewBox="0 0 140 140" role="img" aria-label="Listing quality split">
          <circle cx="70" cy="70" r={R} className="insRing" />
          {parts.map(([k, , c]) => {
            const len = total ? (bands[k] / total) * C : 0, el = (
              <circle key={k} cx="70" cy="70" r={R} fill="none" stroke={c} strokeWidth={band === k ? 18 : 14} opacity={band && band !== k ? 0.3 : 1} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 70 70)" className="insSeg" onClick={() => onPick(band === k ? null : k)} />
            );
            off += len;
            return el;
          })}
          <text x="70" y="68" textAnchor="middle" className="insBig">{total}</text>
          <text x="70" y="86" textAnchor="middle" className="insSmall">listings</text>
        </svg>
        <ul>
          {parts.map(([k, t, c]) => <li key={k}><button type="button" aria-pressed={band === k} onClick={() => onPick(band === k ? null : k)}><i style={{ background: c }} />{t}<b>{bands[k]}</b></button></li>)}
        </ul>
      </div>
    </section>
  );
}

const PRI = { high: "Do first", medium: "Next", low: "Later" };
const FILTERS = [["all", "All"], ["weak", "Needs work"], ["nofav", "Views, no favourites"], ["unseen", "Not found"]];

function Overview({ api, visible, go, setTab }) {
  const [data, set] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false),
    [filter, setFilter] = useState("all"),
    [sort, setSort] = useState("views"),
    [ids, setIds] = useState(null),
    [band, setBand] = useState(null),
    [editRow, setEditRow] = useState(null);
  const load = () => {
    wait(true);
    fail("");
    api("insights", {})
      .then(set)
      .catch((e) => fail(e.message))
      .finally(() => wait(false));
  };
  useEffect(() => {
    if (visible && !data && !busy && !err) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const L = data?.listings?.rows ? data.listings : null;
  const rows = useMemo(() => {
    if (!L) return [];
    let r = L.rows;
    if (band) r = r.filter((x) => (band === "strong" ? x.score >= 80 : band === "fair" ? x.score >= 60 && x.score < 80 : x.score < 60));
    if (ids) r = r.filter((x) => ids.includes(x.id));
    else if (filter === "weak") r = r.filter((x) => x.score < 80);
    else if (filter === "nofav") r = r.filter((x) => x.signals.some((s) => s.key === "nofav"));
    else if (filter === "unseen") r = r.filter((x) => x.signals.some((s) => s.key === "unseen"));
    return [...r].sort((a, b) => (sort === "score" ? a.score - b.score : sort === "favs" ? b.favs - a.favs : b.views - a.views));
  }, [L, filter, sort, ids, band]);
  const todoF = useFull(), tableF = useFull();
  const maxViews = Math.max(1, ...(L ? L.rows.map((x) => x.views) : [1]));
  const S = data?.sales?.days ? data.sales : null;
  const last30 = S ? S.days.slice(-30) : [];
  return (
    <div className="insOverview" aria-busy={busy}>
      <div className="insTop">
        <div>
          <h2>Shop dashboard</h2>
          <p>{data ? "Updated " + new Date(data.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "Reading your Etsy shop"}</p>
        </div>
        <button className="insRefresh" onClick={load} disabled={busy}>
          <RefreshCw size={16} className={busy ? "spin" : ""} /> {busy ? "Refreshing" : "Refresh"}
        </button>
      </div>
      {!data && !err && <DashSkeleton />}
      {err && <div className="insNote bad" role="alert">{err}</div>}
      {data && (
        <>
          <div className="insKpis">
            <Kpi icon={Package} label="Orders to ship" num={data.pending ? data.pending.count : undefined} value="–" note={data.pending?.nextShipBy ? "Ship by " + data.pending.nextShipBy : data.pending ? "All caught up" : ""} onClick={() => go?.("orders")} hint="Open Orders" />
            <Kpi icon={Wallet} label="Revenue, 30 days" num={S ? last30.reduce((a, d) => a + d.gross, 0) : undefined} fmt={(v) => money(v, data.currency)} value="–" note={S ? last30.reduce((a, d) => a + d.orders, 0) + " orders" : data.sales?.error} onClick={() => setTab?.("finance")} hint="Open Etsy finance" />
            <Kpi icon={Layers} label="Active listings" num={L ? L.totals.listings : undefined} value="–" note={L ? L.totals.complete + " fully filled in" : ""} onClick={() => { setIds(null); setBand(null); setFilter("all"); }} hint="Show all products" />
            <Kpi icon={Eye} label="Listing views" num={L ? L.totals.views : undefined} fmt={(v) => nf.format(Math.round(v))} value="–" note="Sort products by views" onClick={() => setSort("views")} />
            <Kpi icon={Heart} label="Favourites" num={L ? L.totals.favs : undefined} fmt={(v) => nf.format(Math.round(v))} value="–" note={L && L.totals.views ? (Math.round((L.totals.favs / L.totals.views) * 1000) / 10) + "% of views" : ""} onClick={() => setSort("favs")} />
            <Kpi icon={Gauge} label="Avg listing score" num={L ? L.totals.score : undefined} value="–" note={L ? L.totals.needWork + " need work" : ""} tone={L && L.totals.score < 70 ? "warn" : "good"} onClick={() => { setSort("score"); setFilter("weak"); setIds(null); }} hint="Show listings that need work" />
          </div>
          <div className="insGrid2 tw:grid! tw:gap-4! tw:lg:grid-cols-[2fr_1fr]!">
            {S ? <Revenue days={S.days} currency={data.currency} /> : <section className="insCard insWide"><h3>Revenue</h3><p className="insNote">{data.sales?.error || "No sales data"}</p></section>}
            {L ? <Donut bands={L.bands} total={L.totals.listings} band={band} onPick={(b) => { setBand(b); setIds(null); }} /> : <section className="insCard"><h3>Listing quality</h3><p className="insNote">{data.listings?.error}</p></section>}
          </div>
          <div className="insBottom">
          {L && L.suggestions.length > 0 && (
            <section className={"insCard insTodoCard" + todoF.cls}>
              <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>What to fix first</h3><p>Ordered by how many listings it helps. Tap one to see those products.</p></div>{todoF.btn}</div>
              <ol className="insTodo">
                {L.suggestions.map((s) => (
                  <li key={s.key} className={s.priority}>
                    <button aria-pressed={ids === s.ids} onClick={() => { setBand(null); setIds(ids === s.ids ? null : s.ids); setFilter("all"); }}>
                      <span className="insPri">{PRI[s.priority]}</span>
                      <span className="insTodoText"><b>{s.title}</b><small>{s.how}</small></span>
                      <span className="insCount">{s.count}<small>listing{s.count === 1 ? "" : "s"}</small></span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {L && (
            <section className={"insCard insTableCard" + tableF.cls} id="insTable">
              <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!">
                <div><h3>Your products</h3><p>{rows.length} shown{ids ? " for the fix you picked" : band ? " in this score band" : ""}</p></div>
                <div className="insToggles tw:inline-flex! tw:flex-wrap! tw:gap-1!">
                  <div role="group" aria-label="Filter">
                    {FILTERS.map(([k, t]) => <button key={k} aria-pressed={!ids && filter === k} onClick={() => { setIds(null); setFilter(k); }}>{t}</button>)}
                    {(ids || band) && <button aria-pressed onClick={() => { setIds(null); setBand(null); }}>Clear ×</button>}
                  </div>
                  <div role="group" aria-label="Sort">
                    {[["views", "Views"], ["favs", "Favourites"], ["score", "Lowest score"]].map(([k, t]) => <button key={k} aria-pressed={sort === k} onClick={() => setSort(k)}>{t}</button>)}
                  </div>
                </div>
                {tableF.btn}
              </div>
              <div className="insRows">
                {rows.slice(0, 60).map((r) => (
                  <article key={r.id} className="insRow" onClick={() => setEditRow(r)}>
                    {r.thumb ? <img src={r.thumb} alt="" loading="lazy" /> : <span className="insNoImg" />}
                    <div className="insRowMain">
                      <b title={r.title}>{r.title}</b>
                      <small>
                        {`${r.photos} photos · ${r.tags}/13 tags · ${r.age} days old`}
                      </small>
                      {(r.issues[0] || r.signals[0]) && <em>{(r.signals[0] || r.issues[0]).text}</em>}
                    </div>
                    <div className="insNums"><b>{nf.format(r.views)}</b><small>views</small><i className="insBar" style={{ width: Math.max(4, (r.views / maxViews) * 100) + "%" }} /></div>
                    <div className="insNums"><b>{nf.format(r.favs)}</b><small>{r.favRate}% fav</small></div>
                    <div className={"insScore " + (r.score >= 80 ? "ok" : r.score >= 60 ? "mid" : "low")}><b>{r.score}</b></div>
                    <span className="insActions">
                      <button className="insIcon" aria-label={"Edit " + r.title} onClick={(e) => { e.stopPropagation(); setEditRow(r); }}><Pencil size={15} /></button>
                      {r.url && <a href={r.url} onClick={(e) => e.stopPropagation()} target="_blank" rel="noreferrer" aria-label={"Open " + r.title + " on Etsy"}><ExternalLink size={15} /></a>}
                    </span>
                  </article>
                ))}
                {!rows.length && <p className="insNote">Nothing matches this filter.</p>}
              </div>
            </section>
          )}
          </div>
          {editRow && <Editor item={editRow} api={api} onClose={() => setEditRow(null)} onSaved={() => load()} />}
          <p className="insFoot">
            Etsy's API shares views and favourites for each listing, not shop visits or conversion rate. Open Etsy Shop Manager, Stats for those. The score is a checklist of common seller advice and does not predict Etsy search ranking.
          </p>
        </>
      )}
    </div>
  );
}

const TABS = [["overview", "Overview"], ["listings", "Listings"], ["history", "Order history"], ["finance", "Etsy finance"]];
export default function Insights({ api, visible, go }) {
  const [tab, setTab] = useState("overview");
  return (
    <div className="insights">
      <div className="insTabs noprint" role="tablist">
        {TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      <div hidden={tab !== "overview"}><Overview api={api} visible={visible && tab === "overview"} go={go} setTab={setTab} /></div>
      <div hidden={tab !== "listings"}><Listings api={api} visible={visible && tab === "listings"} /></div>
      <div hidden={tab !== "history"}><OrderHistory api={api} visible={visible && tab === "history"} /></div>
      <div hidden={tab !== "finance"}><Finance api={api} visible={visible && tab === "finance"} /></div>
    </div>
  );
}
