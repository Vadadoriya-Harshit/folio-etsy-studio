import { useEffect, useState } from "react";
import { RefreshCw, ChartNoAxesCombined } from "lucide-react";
function example() {
  const names = [
    "Celeste · Oval ring",
    "Pearl drop earrings",
    "Solstice gold chain",
    "Dewdrop pendant",
    "Iris cuff",
  ];
  const days = Array.from({ length: 90 }, (_, i) => {
    let products = {},
      gross = 0,
      units = 0;
    const orders = 1 + (((i * 17) % 11) % 5) + Math.floor(i / 22);
    for (let j = 0; j < orders; j++) {
      let k = ((j * 3 + i) % 7) % 5,
        n = (j + i) % 4 ? 1 : 2,
        v = n * [35, 42, 89, 45, 65][k];
      const p = (products[k] ??= { title: names[k], units: 0, gross: 0 });
      p.units += n;
      p.gross += v;
      gross += v;
      units += n;
    }
    return {
      date: (Math.floor(Date.now() / 86400000) - 89 + i) * 86400,
      orders,
      units,
      gross,
      products,
    };
  });
  return { days, currency: "USD" };
}
const date = (d) =>
  new Date(d.date * 1000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export default function Sales({ account, connected, api, open, live }) {
  const demo = !connected && !live;
  const [range, setRange] = useState(30),
    [metric, setMetric] = useState("gross"),
    [sample] = useState(() => (demo ? example() : null)),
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
  const report = demo ? sample : account ? data : null;
  if (!report)
    return (
      <div className="insight row" role="status">
        <b>
          {err ||
            (account
              ? "Reading Etsy orders…"
              : "Verify your Etsy shop to see sales.")}
        </b>
        {err && <button onClick={() => retry(tick + 1)}>Retry</button>}
        <button onClick={() => open("settings")}>Shop settings</button>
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
        <span className={demo ? "soft" : "good"}>
          {demo ? "Sample sales · Demo" : account.name + " · Etsy"}
        </span>
        <div className="ranges">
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
        {!demo && (
          <button aria-label="Refresh sales" onClick={() => retry(tick + 1)}>
            <RefreshCw />
          </button>
        )}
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
        {demo ? "Sample figures disappear when Etsy connects." : ""}
      </small>
    </section>
  );
}
