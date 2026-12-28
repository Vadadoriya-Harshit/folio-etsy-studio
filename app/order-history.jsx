"use client";
import { useFull } from "./full";
import { useEffect, useMemo, useState } from "react";
import { Download, Printer, Search, X } from "lucide-react";
import { downloadCsv, day, toTs } from "./csv";

const iso = (d) => d.toISOString().slice(0, 10);
const ago = (n) => iso(new Date(Date.now() - n * 86400000));

export default function OrderHistory({ api, visible }) {
  const fo = useFull();
  const [from, setFrom] = useState(ago(30)),
    [to, setTo] = useState(iso(new Date())),
    [data, set] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false),
    [status, setStatus] = useState("all"),
    [q, setQ] = useState(""),
    [address, setAddress] = useState(false);
  const load = (f = from, t = to) => {
    wait(true);
    fail("");
    api("orders", { op: "history", from: toTs(f), to: toTs(t, true) }).then(set).catch((e) => fail(e.message)).finally(() => wait(false));
  };
  useEffect(() => {
    if (visible && !data && !busy && !err) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const preset = (n) => { const f = ago(n), t = iso(new Date()); setFrom(f); setTo(t); load(f, t); };
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.orders || []).filter((o) => (status === "all" || (status === "canceled" ? o.canceled : status === "shipped" ? o.shipped && !o.canceled : !o.shipped && !o.canceled)) && (!s || o.id.includes(s) || o.buyer.toLowerCase().includes(s) || o.items.some((t) => (t.title + t.sku).toLowerCase().includes(s))));
  }, [data, status, q]);
  const csv = () => downloadCsv("order-history.csv", [["Order", "Date", "Status", "Buyer", ...(address ? ["Address"] : []), "Total", "Item", "SKU", "Options", "Qty"], ...rows.flatMap((o) => o.items.map((t) => [o.id, day(o.created), o.canceled ? "canceled" : o.shipped ? "shipped" : "to ship", o.buyer, ...(address ? [o.address] : []), o.total, t.title, t.sku, t.options, t.quantity]))]);
  return (
    <div className="insPane tw:grid! tw:content-start! tw:gap-4!">
      <div className="insBar noprint tw:flex! tw:flex-wrap! tw:items-center! tw:gap-2.5!">
        <div className="insToggles tw:inline-flex! tw:flex-wrap! tw:gap-1!"><div role="group" aria-label="Quick range">
          {[[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "1 year"]].map(([n, t]) => <button key={n} onClick={() => preset(n)}>{t}</button>)}
        </div></div>
        <label className="insDate">From <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="insDate">to <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <button onClick={() => load()} disabled={busy}>{busy ? "Loading…" : "Show"}</button>
        <div className="insToggles tw:inline-flex! tw:flex-wrap! tw:gap-1!"><div role="group" aria-label="Status">
          {[["all", "All"], ["open", "To ship"], ["shipped", "Shipped"], ["canceled", "Canceled"]].map(([k, t]) => <button key={k} aria-pressed={status === k} onClick={() => setStatus(k)}>{t}</button>)}
        </div></div>
        <label className="insSearch"><Search size={15} /><input placeholder="Order, buyer, item or SKU" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        {(status !== "all" || q) && <button type="button" onClick={() => { setStatus("all"); setQ(""); }}><X size={14} /> Clear filters</button>}
        <label className="insCheck"><input type="checkbox" checked={address} onChange={(e) => setAddress(e.target.checked)} /> Include address in CSV</label>
        <button onClick={csv} disabled={!rows.length}><Download size={15} /> CSV</button>
        <button onClick={() => window.print()} disabled={!rows.length}><Printer size={15} /> PDF</button>
      </div>
      {err && <p className="insNote bad" role="alert">{err}</p>}
      {busy && !data && <p className="insNote" role="status">Reading orders from Etsy…</p>}
      {data && (
        <section className={"insCard printArea" + fo.cls}>
          <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>Order history</h3><p>{rows.length} orders · {from} to {to}{data.more ? " · latest 500 only, narrow the dates" : ""}</p></div>{fo.btn}</div>
          <div className="insTable">
            <div className="insTr insTh"><span>Order</span><span>Date</span><span>Status</span><span>Items</span><span>Total</span></div>
            {rows.map((o) => (
              <div key={o.id} className="insTr">
                <span><b>#{o.id}</b><small>{o.buyer}</small></span>
                <span>{day(o.created)}</span>
                <span className={"insState " + (o.canceled ? "expired" : o.shipped ? "active" : "draft")}>{o.canceled ? "canceled" : o.shipped ? "shipped" : "to ship"}</span>
                <span>{o.items.map((t) => t.quantity + " × " + t.title + (t.options ? " (" + t.options + ")" : "")).join("; ")}</span>
                <span>{o.total}</span>
              </div>
            ))}
            {!rows.length && <p className="insNote">No orders in this range.</p>}
          </div>
          <p className="insNote noprint">Etsy does not let apps edit a buyer's order. Use the Orders tab to add tracking and mark an order shipped.</p>
        </section>
      )}
    </div>
  );
}
