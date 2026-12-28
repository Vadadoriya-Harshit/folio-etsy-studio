import { useEffect, useState } from "react";
import { RefreshCw, ChartNoAxesCombined, ArrowUpRight } from "lucide-react";
const date = (d) =>
  new Date(d.date * 1000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export default function Sales({ account, connected, api, open, connect }) {
  const [range, setRange] = useState(30),
    [metric, setMetric] = useState("gross"),
    [data, set] = useState(null),
    [err, fail] = useState(""),
    [tick, retry] = useState(0),
    [selected, select] = useState(null);
  useEffect(() => {
    if (!account) return;
    let active = true;
    set(null);
    fail("");
    api("sales", {})
      .then((x) => {
        if (active) set(x);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [account, api, tick]);
  const report = account ? data : null;
  if (!report)
    return (
      <div className="insight emptyInsight" role="status">
        <div className="emptyInsightCopy">
          <div className="row salesTitle">
            <b>
              <ChartNoAxesCombined /> Shop performance
            </b>
            <span className={err ? "bad" : "soft"}>
              {err
                ? "Sync failed"
                : account
                  ? "Loading orders"
                  : connected
                    ? "Verification needed"
                    : "Etsy not connected"}
            </span>
          </div>
          <p>
            {err ||
              (account
                ? "Reading your recent paid Etsy orders…"
                : connected
                  ? "Verify your Etsy shop ownership to sync 90-day revenue, orders, and top products."
                  : "Connect your Etsy shop to see 90-day item sales, average order value, and best-selling pieces.")}
          </p>
        </div>
        <div className="actions">
          {err && <button onClick={() => retry(tick + 1)}>Retry</button>}
          {connect && !account && (
            <button className="primary" onClick={connect}>
              Connect Etsy
              <ArrowUpRight />
            </button>
          )}
          <button onClick={() => open("settings")}>Shop settings</button>
        </div>
      </div>
    );
  const days = report.days.slice(-range),
    totals = { gross: 0, orders: 0, units: 0 },
    map = {};
  for (const d of days) {
    for (let k in totals) totals[k] += d[k];
    for (const [key, p] of Object.entries(d.products)) {
      const item = (map[key] ??= { title: p.title, units: 0, gross: 0 });
      item.units += p.units;
      item.gross += p.gross;
    }
  }
  const top = Object.values(map)
    .sort((a, b) => b.units - a.units || b.gross - a.gross)
    .slice(0, 5);
  const money = (v) =>
    v.toLocaleString("en-US", { style: "currency", currency: report.currency });
  const fmt = (k, n) => (k === "gross" ? money(n) : n.toLocaleString());
  const peak = Math.max(1, ...days.map((d) => d[metric]));
  const focus = days[selected] || days.at(-1);
  return (
    <section className="insight">
      <div className="row salesTitle">
        <b>
          <ChartNoAxesCombined /> Shop performance
        </b>
        <span className="good">{account.name + " · Etsy"}</span>
        <div className="ranges tw:flex! tw:flex-wrap! tw:gap-1.5!">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              aria-pressed={range === n}
              onClick={() => {
                setRange(n);
                select(null);
              }}
            >
              {n} days
            </button>
          ))}
        </div>

        <button aria-label="Refresh sales" onClick={() => retry(tick + 1)}>
          <RefreshCw />
        </button>
      </div>
      {(report.partial || report.skipped > 0) && (
        <p role="alert">
          Incomplete totals.{" "}
          {report.partial ? "Showing up to 1,000 recent receipts. " : ""}
          {report.skipped > 0 &&
            report.skipped +
              " orders excluded for missing details or a different currency."}
        </p>
      )}
      <div className="salesGrid">
        <div>
          <div className="totals">
            {Object.entries({
              gross: "Item sales",
              orders: "Orders",
              units: "Pieces sold",
            }).map(([k, label]) => (
              <button
                key={k}
                aria-pressed={metric === k}
                onClick={() => setMetric(k)}
              >
                {label}
                <strong>{fmt(k, totals[k])}</strong>
              </button>
            ))}
          </div>
          <div className="row legend">
            <b>
              {date(focus)} · {fmt(metric, focus[metric])}
            </b>
            <span>
              Avg. order{" "}
              {totals.orders ? money(totals.gross / totals.orders) : "—"}
            </span>
          </div>
          <div className="bars">
            {days.map((d, i) => (
              <button
                key={i}
                aria-label={date(d) + " " + fmt(metric, d[metric])}
                onFocus={() => select(i)}
                onPointerEnter={() => select(i)}
                onClick={() => select(i)}
                aria-pressed={d === focus}
              >
                <span style={{ height: (d[metric] / peak) * 100 + "%" }} />
              </button>
            ))}
          </div>
          <div className="row legend">
            <span>{date(days[0])}</span>
            <span>{date(days.at(-1))}</span>
          </div>
        </div>
        <div className="leaders">
          <div className="row">
            <b>Best sellers</b>
            <small>By pieces sold</small>
          </div>
          {!top.length && <p>No qualifying sales in this period.</p>}
          {top.map((p, i) => (
            <div key={i} className="leader">
              <span>0{i + 1}</span>
              <div>
                <b title={p.title}>{p.title}</b>
                <div style={{ width: (100 * p.units) / top[0].units + "%" }} />
              </div>
              <div>
                {p.units} sold<small>{money(p.gross)}</small>
              </div>
            </div>
          ))}
        </div>
      </div>
      <small>
        {report.currency} · UTC · Paid orders excluding cancellations. Item
        prices × units before refunds and fees, excluding shipping.{" "}
      </small>
    </section>
  );
}
