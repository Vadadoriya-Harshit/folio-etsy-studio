"use client";
import { useEffect, useMemo, useState } from "react";
import { Copy, MessageCircle, Search, Share2, Download, X } from "lucide-react";
import { downloadCsv, day, toTs } from "./csv";
import Production from "./production";
import { filterOrders, buildReport, orderBlock, countryOf, stateOf, waLink } from "../lib/order-share.js";

const iso = (d) => d.toISOString().slice(0, 10);
const ago = (n) => iso(new Date(Date.now() - n * 86400000));

export default function Orders({ api, visible }) {
  const [from, setFrom] = useState(ago(30)),
    [to, setTo] = useState(iso(new Date())),
    [data, setData] = useState(null),
    [status, tell] = useState(""),
    [busy, wait] = useState(false),
    [form, setForm] = useState({}),
    [f, setF] = useState({ status: "open", q: "", country: "", shipDays: 0, sort: "new" }),
    [pick, setPick] = useState([]),
    [opt, setOpt] = useState({ address: false, buyer: true, total: true, note: true }),
    [shipped, setShipped] = useState([]),
    [tab, setTab] = useState("orders");
  const put = (p) => setF((x) => ({ ...x, ...p }));
  async function run(fn) {
    wait(true);
    tell("");
    try {
      await fn();
    } catch (e) {
      tell(e.message);
    }
    wait(false);
  }
  const load = (a = from, b = to) =>
    run(async () => {
      const v = await api("orders", { op: "history", from: toTs(a), to: toTs(b, true) });
      setData(v);
      setPick([]);
      setShipped([]);
    });
  useEffect(() => {
    if (visible && !data && !busy) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const preset = (n) => {
    const a = ago(n), b = iso(new Date());
    setFrom(a);
    setTo(b);
    load(a, b);
  };
  // an order marked shipped here moves to "shipped" at once, without another Etsy read
  const all = useMemo(() => (data?.orders || []).map((o) => (shipped.includes(o.id) ? { ...o, shipped: true } : o)), [data, shipped]);
  const countries = useMemo(() => [...new Set(all.map(countryOf).filter(Boolean))].sort(), [all]);
  const rows = useMemo(() => filterOrders(all, f), [all, f]);
  const chosen = pick.length ? rows.filter((o) => pick.includes(o.id)) : rows;
  const parts = useMemo(() => buildReport(chosen, opt, 1200), [chosen, opt]);
  const full = parts.join("\n\n");
  const number = data?.whatsapp || "";
  const counts = useMemo(() => {
    const c = { all: all.length, open: 0, shipped: 0, canceled: 0 };
    for (const o of all) c[stateOf(o)]++;
    return c;
  }, [all]);
  const ship = (o) => {
    const x = { carrier: "usps", tracking: "", ...form[o.id] };
    if (!window.confirm(`Mark order #${o.id} shipped with ${x.carrier} ${x.tracking}? Etsy will notify the buyer.`)) return;
    run(async () => {
      await api("orders", { op: "ship", id: o.id, ...x, confirm: true });
      setShipped((l) => [...l, o.id]);
      tell("Order #" + o.id + " marked shipped");
    });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(full);
      tell("Copied " + chosen.length + " orders");
    } catch {
      tell("Copy blocked by the browser. Select the text in the preview and copy it.");
    }
  };
  const share = () => navigator.share?.({ text: full }).catch(() => {});
  const csv = () => {
    const out = [["Order", "Date", "Status", "Buyer", "Address", "Total", "Item", "SKU", "Options", "Qty", "Ship by"]];
    for (const o of chosen)
      for (const t of o.items) out.push([o.id, day(o.created), stateOf(o), o.buyer, o.address, o.total, t.title, t.sku, t.options, t.quantity, t.shipBy]);
    downloadCsv("orders.csv", out);
  };
  return (
    <section className="orders ordersPro">
      <div className="ochips tw:flex! tw:gap-1.5!" role="tablist" aria-label="Orders view">
        {[["orders", "Orders"], ["production", "Production board"]].map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>
      <div className="obar tw:flex! tw:flex-wrap! tw:items-center! tw:gap-2!">
        <div className="ochips tw:flex! tw:flex-wrap! tw:gap-1.5!" role="group" aria-label="Range">
          {[[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "1 year"]].map(([n, t]) => (
            <button key={n} onClick={() => preset(n)} disabled={busy}>{t}</button>
          ))}
        </div>
        <label className="odate">From <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="odate">to <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <button onClick={() => load()} disabled={busy}>{busy ? "Loading…" : "Show"}</button>
        <small role="status">{status}</small>
      </div>
      {tab === "production" ? <Production api={api} orders={all} number={number} /> : <>
      <div className="obar tw:flex! tw:flex-wrap! tw:items-center! tw:gap-2!">
        <div className="ochips tw:flex! tw:flex-wrap! tw:gap-1.5!" role="group" aria-label="Status">
          {[["open", "To ship"], ["shipped", "Shipped"], ["canceled", "Canceled"], ["all", "All"]].map(([k, t]) => (
            <button key={k} aria-pressed={f.status === k} onClick={() => put({ status: k })}>{t} · {counts[k]}</button>
          ))}
        </div>
        <label className="tw:flex tw:flex-[1_1_320px] tw:items-center tw:gap-1.5 tw:rounded-xl tw:border tw:border-(--line) tw:px-2.5 tw:[&_input]:m-0! tw:[&_input]:min-w-0 tw:[&_input]:flex-1 tw:[&_input]:border-0! tw:[&_input]:bg-transparent! tw:[&_input]:py-2.5! tw:[&_input]:shadow-none! tw:[&_input]:outline-0">
          <Search size={15} />
          <input
            placeholder="Search order, buyer, item, SKU, city, country, note…  or sku:R12 country:canada"
            value={f.q}
            onChange={(e) => put({ q: e.target.value })}
          />
        </label>
        <select aria-label="Country" value={f.country} onChange={(e) => put({ country: e.target.value })}>
          <option value="">All countries</option>
          {countries.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Ship by" value={f.shipDays} onChange={(e) => put({ shipDays: Number(e.target.value) })}>
          <option value={0}>Any ship date</option>
          <option value={2}>Ship within 2 days</option>
          <option value={5}>Ship within 5 days</option>
          <option value={10}>Ship within 10 days</option>
        </select>
        <select aria-label="Sort" value={f.sort} onChange={(e) => put({ sort: e.target.value })}>
          <option value="new">Newest first</option>
          <option value="old">Oldest first</option>
          <option value="ship">Ship date, soonest</option>
          <option value="total">Highest total</option>
        </select>
        {(f.q || f.country || f.shipDays || f.sort !== "new" || f.status !== "open") && (
          <button type="button" onClick={() => setF({ status: "open", q: "", country: "", shipDays: 0, sort: "new" })}>
            <X size={14} /> Clear filters
          </button>
        )}
      </div>

      <div className="tw:flex tw:flex-col tw:gap-2.5 tw:rounded-2xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-3.5">
        <div className="tw:[&_h3]:m-0 tw:[&_h3]:flex tw:[&_h3]:items-center tw:[&_h3]:gap-1.5 tw:[&_p]:mt-1 tw:[&_p]:text-[13px] tw:[&_p]:text-(--muted)">
          <h3><MessageCircle size={17} /> Share on WhatsApp</h3>
          <p>
            {pick.length ? pick.length + " selected" : "All " + rows.length + " shown"} · {chosen.length} orders · {parts.length} message{parts.length === 1 ? "" : "s"}
            {number ? " · to +" + number : " · you choose the chat (add WHATSAPP_TO to open your own number)"}
          </p>
        </div>
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2.5">
          {[["buyer", "Buyer"], ["address", "Address"], ["total", "Total"], ["note", "Buyer note"]].map(([k, t]) => (
            <label key={k}><input type="checkbox" checked={!!opt[k]} onChange={(e) => setOpt({ ...opt, [k]: e.target.checked })} /> {t}</label>
          ))}
        </div>
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2.5 tw:[&_a]:inline-flex tw:[&_a]:items-center tw:[&_a]:gap-1.5 tw:[&_a]:rounded-xl tw:[&_a]:px-3 tw:[&_a]:py-2 tw:[&_a]:no-underline tw:[&_button]:inline-flex tw:[&_button]:items-center tw:[&_button]:gap-1.5">
          {parts.map((p, i) => (
            <a key={i} className="primary" href={waLink(number, p)} target="_blank" rel="noreferrer">
              <MessageCircle size={15} /> {parts.length > 1 ? `Send part ${i + 1} of ${parts.length}` : "Send on WhatsApp"}
            </a>
          ))}
          <button onClick={copy} disabled={!chosen.length}><Copy size={15} /> Copy all</button>
          {typeof navigator !== "undefined" && navigator.share && <button onClick={share} disabled={!chosen.length}><Share2 size={15} /> Share…</button>}
          <button onClick={csv} disabled={!chosen.length}><Download size={15} /> CSV</button>
        </div>
        <p className="insNote">Buyer name and address are Etsy member data. Add the address only for the person who ships the order, and do not post it in groups.</p>
        <textarea className="tw:w-full tw:resize-y tw:rounded-xl! tw:border tw:border-(--line) tw:bg-transparent! tw:p-2.5 tw:font-mono tw:text-[13px]/[1.45] tw:text-inherit" readOnly rows={6} aria-label="Message preview" value={full} />
      </div>

      <div className="olist tw:grid! tw:content-start! tw:gap-3!">
        <label className="tw:py-1 tw:font-semibold">
          <input
            type="checkbox"
            checked={rows.length > 0 && pick.length === rows.length}
            onChange={(e) => setPick(e.target.checked ? rows.map((o) => o.id) : [])}
          />{" "}
          Select all {rows.length} shown
        </label>
        {rows.map((o) => {
          const st = stateOf(o);
          return (
            <article key={o.id} className={pick.includes(o.id) ? "on" : ""}>
              <label className="tw:flex tw:cursor-pointer tw:flex-wrap tw:items-center tw:gap-2">
                <input type="checkbox" checked={pick.includes(o.id)} onChange={(e) => setPick(e.target.checked ? [...pick, o.id] : pick.filter((x) => x !== o.id))} />
                <b>#{o.id}</b> · {o.buyer} · {o.total}
                <span className={"insState " + (st === "canceled" ? "expired" : st === "shipped" ? "active" : "draft")}>{st === "open" ? "to ship" : st}</span>
                <small>{day(o.created)} {countryOf(o) && "· " + countryOf(o)}</small>
              </label>
              {o.items.map((t, i) => (
                <p key={i}>{t.quantity} × {t.title}{t.options && " · " + t.options}{t.sku && " · " + t.sku}{t.shipBy && " · ship by " + t.shipBy}</p>
              ))}
              {o.note && <p className="tw:italic">Note: {o.note}</p>}
              <div className="actions">
                <a href={waLink(number, orderBlock(o, { ...opt }))} target="_blank" rel="noreferrer">Share this order</a>
                {st === "open" && (
                  <>
                    <select aria-label="Carrier" value={form[o.id]?.carrier || "usps"} onChange={(e) => setForm({ ...form, [o.id]: { ...form[o.id], carrier: e.target.value } })}>
                      {["usps", "ups", "fedex", "dhl", "other"].map((c) => <option key={c}>{c}</option>)}
                    </select>
                    <input aria-label="Tracking number" placeholder="Tracking number" value={form[o.id]?.tracking || ""} onChange={(e) => setForm({ ...form, [o.id]: { ...form[o.id], tracking: e.target.value } })} />
                    <button className="primary" disabled={busy || !form[o.id]?.tracking} onClick={() => ship(o)}>Mark shipped</button>
                  </>
                )}
              </div>
            </article>
          );
        })}
        {data && !rows.length && <p className="insNote">No orders match these filters.</p>}
        {data?.more && <p className="insNote">Showing the latest 500 orders. Narrow the dates to see older ones.</p>}
      </div>
      </>}
    </section>
  );
}
