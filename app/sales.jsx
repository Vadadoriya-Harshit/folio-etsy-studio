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
      <div className="tw:mt-4 tw:flex! tw:flex-wrap tw:items-center tw:justify-between tw:gap-4 tw:rounded-3xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-6" role="status">
        <div className="tw:min-w-0 tw:flex-1">
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2.5">
            <b className="tw:flex tw:items-center tw:gap-2.5 tw:text-[20px] tw:font-medium tw:[&_svg]:text-(--green)">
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
          <p className="tw:mt-1.5 tw:text-sm">
            {err ||
              (account
                ? "Reading your recent paid Etsy orders…"
                : connected
                  ? "Verify your Etsy shop ownership to sync 90-day revenue, orders, and top products."
                  : "Connect your Etsy shop to see 90-day item sales, average order value, and best-selling pieces.")}
          </p>
        </div>
        <div className="tw:flex tw:flex-wrap tw:gap-2">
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
    <section className="tw:mt-4 tw:flex tw:flex-col tw:rounded-3xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-4 tw:sm:p-6">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2.5">
        <b className="tw:flex tw:items-center tw:gap-2.5 tw:text-xl tw:font-medium tw:sm:text-[23px] tw:[&_svg]:text-(--green)">
          <ChartNoAxesCombined /> Shop performance
        </b>
        <span className="good">{account.name + " · Etsy"}</span>
        <div className="tw:ml-auto tw:flex tw:flex-wrap tw:gap-1.5 tw:rounded-xl tw:bg-(--soft) tw:p-1">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              className="tw:cursor-pointer tw:rounded-lg! tw:border-0! tw:bg-transparent! tw:px-3 tw:py-2 tw:text-xs tw:aria-pressed:bg-(--green)! tw:aria-pressed:text-white! tw:sm:text-[13px]"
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
      <div className="tw:mb-3 tw:mt-5 tw:grid tw:grid-cols-1 tw:gap-4 tw:lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] tw:lg:gap-8">
        <div>
          <div className="tw:grid tw:grid-cols-[1.25fr_1fr_1fr] tw:gap-1 tw:sm:gap-2">
            {Object.entries({
              gross: "Item sales",
              orders: "Orders",
              units: "Pieces sold",
            }).map(([k, label]) => (
              <button
                key={k}
                className="tw:block tw:min-w-0 tw:cursor-pointer tw:rounded-xl! tw:px-1.5 tw:py-2 tw:text-left tw:text-xs tw:font-medium tw:text-(--muted) tw:aria-pressed:border-(--green)! tw:aria-pressed:bg-(--soft)! tw:aria-pressed:text-(--green) tw:sm:px-3 tw:sm:text-[13px]"
                aria-pressed={metric === k}
                onClick={() => setMetric(k)}
              >
                {label}
                <strong className="tw:mt-1 tw:block tw:wrap-anywhere tw:text-[clamp(18px,2vw,27px)] tw:tracking-tight tw:text-(--ink)">{fmt(k, totals[k])}</strong>
              </button>
            ))}
          </div>
          <div className="tw:mb-1 tw:mt-4 tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2 tw:text-xs tw:text-(--muted) tw:sm:text-[13px]">
            <b className="tw:text-(--green)">
              {date(focus)} · {fmt(metric, focus[metric])}
            </b>
            <span>
              Avg. order{" "}
              {totals.orders ? money(totals.gross / totals.orders) : "—"}
            </span>
          </div>
          <div className="tw:flex tw:h-35 tw:border-b tw:border-(--line) tw:bg-[repeating-linear-gradient(to_bottom,var(--line)_0_1px,transparent_1px_25%)]">
            {days.map((d, i) => (
              <button
                key={i}
                className="tw:group tw:flex tw:h-full tw:min-w-0 tw:flex-1 tw:cursor-pointer tw:items-end tw:border-0! tw:bg-transparent! tw:px-[0.28%] tw:py-0"
                aria-label={date(d) + " " + fmt(metric, d[metric])}
                onFocus={() => select(i)}
                onPointerEnter={() => select(i)}
                onClick={() => select(i)}
                aria-pressed={d === focus}
              >
                <span className="tw:block tw:w-full tw:max-w-14 tw:rounded-t-md tw:bg-linear-to-b tw:from-teal-500 tw:to-teal-800 tw:group-aria-pressed:from-amber-500 tw:group-aria-pressed:to-amber-600" style={{ height: (d[metric] / peak) * 100 + "%" }} />
              </button>
            ))}
          </div>
          <div className="tw:flex tw:items-center tw:justify-between tw:text-xs tw:text-(--muted) tw:sm:text-[13px]">
            <span>{date(days[0])}</span>
            <span>{date(days.at(-1))}</span>
          </div>
        </div>
        <div className="tw:border-t tw:border-(--line) tw:py-3 tw:lg:border-l tw:lg:border-t-0 tw:lg:py-0 tw:lg:pl-6">
          <div className="tw:flex tw:items-baseline tw:justify-between tw:gap-2">
            <b>Best sellers</b>
            <small>By pieces sold</small>
          </div>
          {!top.length && <p>No qualifying sales in this period.</p>}
          {top.map((p, i) => (
            <div key={i} className="tw:mt-4 tw:grid tw:grid-cols-[24px_minmax(0,1fr)_auto] tw:items-center tw:gap-2.5 tw:text-[13px]">
              <span className="tw:text-base tw:font-medium tw:text-[#92612d]">0{i + 1}</span>
              <div>
                <b className="tw:block tw:truncate" title={p.title}>{p.title}</b>
                <div className="tw:mt-1.5 tw:h-1.25 tw:rounded-full tw:bg-[#dcad67]" style={{ width: (100 * p.units) / top[0].units + "%" }} />
              </div>
              <div className="tw:text-right tw:font-semibold">
                {p.units} sold<small className="tw:block tw:font-normal">{money(p.gross)}</small>
              </div>
            </div>
          ))}
        </div>
      </div>
      <small className="tw:mt-1 tw:text-xs">
        {report.currency} · UTC · Paid orders excluding cancellations. Item
        prices × units before refunds and fees, excluding shipping.{" "}
      </small>
    </section>
  );
}
