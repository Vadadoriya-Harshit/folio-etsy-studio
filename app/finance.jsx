"use client";
import { DashSkeleton } from "./skeleton";
import { useFull } from "./full";
import { useEffect, useState } from "react";
import { RefreshCw, Download, Printer, Wallet, Receipt, PiggyBank, Landmark } from "lucide-react";
import { downloadCsv, day } from "./csv";

const money = (v, c) => {
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency: c || "USD", maximumFractionDigits: 2 }).format(v); } catch { return v.toFixed(2) + " " + (c || ""); }
};
const FEE = [["listing", "Listing fees", "#8f6fe0"], ["transaction", "Transaction fees", "#d5a64b"], ["processing", "Payment processing", "#3fb58a"], ["ads", "Etsy Ads", "#e0709a"], ["labels", "Shipping labels", "#5b8fd9"]];

function Bars({ days, currency }) {
  const [hover, setHover] = useState(null);
  const weeks = [];
  for (let i = 0; i < days.length; i++) {
    const w = Math.floor(i / 7);
    (weeks[w] ??= { date: days[i].date, sales: 0, fees: 0 });
    weeks[w].sales += days[i].sales;
    weeks[w].fees += days[i].fees;
  }
  const list = days.length > 45 ? weeks : days;
  const max = Math.max(1, ...list.map((d) => Math.max(d.sales, d.fees)));
  const W = 640, H = 200, bw = Math.max(2, (W / Math.max(1, list.length)) * 0.34), step = W / Math.max(1, list.length);
  const h = hover != null ? list[hover] : null;
  return (
    <div className="insChart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H + 6}`} role="img" aria-label="Sales and fees over time" onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(list.length - 1, Math.floor(((e.clientX - r.left) / r.width) * list.length)))); }}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H - f * (H - 10)} y2={H - f * (H - 10)} className="insGrid" />)}
        {list.map((d, i) => (
          <g key={d.date}>
            <rect x={i * step + step * 0.12} y={H - (d.sales / max) * (H - 10)} width={bw} height={(d.sales / max) * (H - 10)} rx="2" fill="var(--green)" />
            <rect x={i * step + step * 0.12 + bw + 1} y={H - (d.fees / max) * (H - 10)} width={bw} height={(d.fees / max) * (H - 10)} rx="2" fill="var(--gold)" />
          </g>
        ))}
      </svg>
      {h && <div className="insTip" style={{ left: `${((hover + 0.5) / list.length) * 100}%` }}><b>{day(h.date)}</b>Sales {money(h.sales, currency)} · Fees {money(h.fees, currency)}</div>}
      <div className="insAxis"><span>{day(list[0].date)}</span><span><i className="dotKey" style={{ background: "var(--green)" }} /> Sales <i className="dotKey" style={{ background: "var(--gold)" }} /> Fees</span><span>{day(list[list.length - 1].date)}</span></div>
    </div>
  );
}

export default function Finance({ api, visible }) {
  const f1 = useFull(), f2 = useFull(), f3 = useFull();
  const [range, setRange] = useState(90),
    [data, set] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
  const load = (r = range) => {
    wait(true);
    fail("");
    api("finance", { range: r }).then(set).catch((e) => fail(e.message)).finally(() => wait(false));
  };
  useEffect(() => {
    if (visible && !data && !busy && !err) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const t = data?.totals, c = data?.currency;
  const feeRows = data ? FEE.map(([k, n, col]) => ({ k, n, col, v: -t[k] })).filter((x) => x.v > 0) : [];
  const feeSum = feeRows.reduce((a, x) => a + x.v, 0) || 1;
  const csv = () => downloadCsv("etsy-finance.csv", [["Group", "Amount " + c], ...Object.entries(data.labels).map(([k, n]) => [n, t[k].toFixed(2)]), ["Net after fees", t.net.toFixed(2)], [], ["Payout date", "Amount"], ...data.payouts.map((p) => [day(p.date), p.amount.toFixed(2)])]);
  return (
    <div className="insPane tw:grid! tw:content-start! tw:gap-4!">
      <div className="insBar noprint tw:flex! tw:flex-wrap! tw:items-center! tw:gap-2.5!">
        <div className="insToggles tw:inline-flex! tw:flex-wrap! tw:gap-1!"><div role="group" aria-label="Range">
          {[[30, "30 days"], [90, "90 days"], [365, "1 year"]].map(([n, tt]) => <button key={n} aria-pressed={range === n} onClick={() => { setRange(n); load(n); }}>{tt}</button>)}
        </div></div>
        <button onClick={() => load()} disabled={busy}><RefreshCw size={15} className={busy ? "spin" : ""} /> {busy ? "Loading" : "Refresh"}</button>
        <button onClick={csv} disabled={!data}><Download size={15} /> CSV</button>
        <button onClick={() => window.print()} disabled={!data}><Printer size={15} /> PDF</button>
      </div>
      {err && <p className="insNote bad" role="alert">{err}</p>}
      {busy && !data && <DashSkeleton />}
      {data && (
        <div className="printArea" style={{ display: "grid", gap: 16 }}>
          <div className="insKpis finKpis tw:grid! tw:grid-cols-2! tw:gap-3! tw:md:grid-cols-3! tw:xl:grid-cols-6!">
            <div className="insKpi"><span className="insKpiIcon"><Receipt size={18} /></span><div><small>Sales received</small><b>{money(t.sales, c)}</b><em>{data.gross != null ? "Order value " + money(data.gross, c) : data.grossNote}</em></div></div>
            <div className="insKpi warn"><span className="insKpiIcon"><Wallet size={18} /></span><div><small>Etsy fees</small><b>{money(t.fees, c)}</b><em>{t.sales ? Math.round((t.fees / t.sales) * 1000) / 10 + "% of sales" : ""}</em></div></div>
            <div className="insKpi good"><span className="insKpiIcon"><PiggyBank size={18} /></span><div><small>Net after fees</small><b>{money(t.net, c)}</b><em>Sales minus fees and refunds</em></div></div>
            <div className="insKpi"><span className="insKpiIcon"><Landmark size={18} /></span><div><small>Paid to bank</small><b>{money(t.payoutTotal, c)}</b><em>{data.payouts.length} payouts</em></div></div>
            <div className="insKpi"><span className="insKpiIcon"><Wallet size={18} /></span><div><small>Etsy balance</small><b>{data.balance != null ? money(data.balance, c) : "–"}</b><em>Latest payment account balance</em></div></div>
          </div>
          <div className="insGrid2 tw:grid! tw:gap-4! tw:lg:grid-cols-[2fr_1fr]!">
            <section className={"insCard insWide" + f1.cls}>
              <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>Sales and fees</h3><p>{data.days.length > 45 ? "Weekly" : "Daily"} totals, last {data.range} days</p></div>{f1.btn}</div>
              {data.days.length ? <Bars days={data.days} currency={c} /> : <p className="insNote">No payment activity in this range.</p>}
            </section>
            <section className={"insCard" + f2.cls}>
              <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>Where fees go</h3><p>{money(t.fees, c)} in total</p></div>{f2.btn}</div>
              <ul className="finFees">
                {feeRows.map((x) => (
                  <li key={x.k}><span><i style={{ background: x.col }} />{x.n}</span><b>{money(x.v, c)}</b><em style={{ width: (x.v / feeSum) * 100 + "%", background: x.col }} /></li>
                ))}
                {!feeRows.length && <li className="insNote">No fees in this range.</li>}
              </ul>
            </section>
          </div>
          <section className={"insCard" + f3.cls}>
            <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>Recent payouts</h3><p>Money Etsy sent to your bank</p></div>{f3.btn}</div>
            <div className="insTable">
              {data.payouts.map((p) => <div key={p.date + p.amount} className="insTr finTr"><span>{day(p.date)}</span><b>{money(p.amount, c)}</b><span>{p.note}</span></div>)}
              {!data.payouts.length && <p className="insNote">No payouts in this range.</p>}
            </div>
          </section>
          <p className="insFoot">
            Read from your Etsy payment account. Etsy describes each line in words, so the groups here are matched from that text and a line that does not fit is counted under Other ({money(t.other, c)}). Fees are in {c}. {data.partial ? "Only the latest 1,500 lines were read. Use a shorter range for exact totals. " : ""}This is a summary, not tax or accounting advice. Use Etsy's payment account page for official statements.
          </p>
        </div>
      )}
    </div>
  );
}
