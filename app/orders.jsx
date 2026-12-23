"use client";
import { useEffect, useState } from "react";

const text = (o, withAddress) =>
  [
    "New Etsy order #" + o.id,
    ...o.items.map((t) => `${t.quantity} × ${t.title}\nSKU: ${t.sku}\n${t.options}\nShip by: ${t.shipBy}`),
    o.note && "Buyer note: " + o.note,
    withAddress && "Ship to:\n" + (o.address || o.buyer),
  ].filter(Boolean).join("\n\n");
// quote cells and stop spreadsheet formulas
const cell = (v) => '"' + String(v).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""') + '"';

export default function Orders({ api, visible }) {
  const [list, setList] = useState(null),
    [status, tell] = useState(""),
    [busy, wait] = useState(false),
    [address, setAddress] = useState(false),
    [form, setForm] = useState({});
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
  const load = () =>
    run(async () => {
      const v = await api("orders", { op: "list" });
      setList(v.orders);
      tell(v.orders.length === 1 ? "1 order to ship" : v.orders.length + " orders to ship" + (v.more ? " (latest 100)" : ""));
    });
  const ship = (o) => {
    const f = { carrier: "usps", tracking: "", ...form[o.id] };
    if (!window.confirm(`Mark order #${o.id} shipped with ${f.carrier} ${f.tracking}? Etsy will notify the buyer.`)) return;
    run(async () => {
      await api("orders", { op: "ship", id: o.id, ...f, confirm: true });
      setList((l) => l.filter((x) => x.id !== o.id));
      tell("Order #" + o.id + " marked shipped");
    });
  };
  const download = () => {
    const rows = [["Order", "Buyer", "Address", "Total", "Item", "SKU", "Options", "Qty", "Ship by"]];
    for (const o of list)
      for (const t of o.items)
        rows.push([o.id, o.buyer, o.address, o.total, t.title, t.sku, t.options, t.quantity, t.shipBy]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    a.download = "orders.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  useEffect(() => {
    if (visible && !list && !busy) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  return (
    <section className="orders">
      <h1>Orders to ship</h1>
      <div className="actions">
        <button onClick={load} disabled={busy}>Refresh</button>
        <button onClick={download} disabled={!list?.length}>Download CSV</button>
        <label>
          <input type="checkbox" checked={address} onChange={(e) => setAddress(e.target.checked)} /> Include address in WhatsApp
        </label>
        <small role="status">{busy ? "Working…" : status}</small>
      </div>
      {list?.map((o) => (
        <article key={o.id}>
          <b>#{o.id} · {o.buyer} · {o.total}</b>
          {o.items.map((t, i) => (
            <p key={i}>{t.quantity} × {t.title} · {t.options} · {t.sku} · ship by {t.shipBy}</p>
          ))}
          <div className="actions">
            <a href={"https://wa.me/?text=" + encodeURIComponent(text(o, address))} target="_blank" rel="noreferrer">
              Share on WhatsApp
            </a>
            <select aria-label="Carrier" value={form[o.id]?.carrier || "usps"} onChange={(e) => setForm({ ...form, [o.id]: { ...form[o.id], carrier: e.target.value } })}>
              {["usps", "ups", "fedex", "dhl", "other"].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input aria-label="Tracking number" placeholder="Tracking number" value={form[o.id]?.tracking || ""} onChange={(e) => setForm({ ...form, [o.id]: { ...form[o.id], tracking: e.target.value } })} />
            <button className="primary" disabled={busy || !form[o.id]?.tracking} onClick={() => ship(o)}>Mark shipped</button>
          </div>
        </article>
      ))}
    </section>
  );
}
