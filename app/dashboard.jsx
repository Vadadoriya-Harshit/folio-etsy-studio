import Sales from "./sales";
import {
  Store,
  ArrowUpRight,
  Boxes,
  ClipboardList,
  BadgeCheck,
  Globe2,
  Sparkles,
  TriangleAlert,
  Images,
  ShieldCheck,
  ChevronRight,
  Activity,
  Check,
  Clock3,
  Send,
  Layers,
  Wallet,
  FlaskConical,
} from "lucide-react";
export function identity(data, account) {
  return account
    ? account.name
    : data.connected
      ? "Shop unverified"
      : "Etsy disconnected";
}
export function destination(row, account) {
  if (row.sandbox) return "Local demo · No Etsy destination";
  const verified = row.destination || account;
  return (
    (verified?.id === row.shop.id ? verified.name : "Unverified shop") +
    " · #" +
    (row.shop.id || "missing")
  );
}
export function Dashboard({
  data,
  account,
  checking,
  issue,
  onOpen,
  connect,
  filter,
  choose,
  api,
}) {
  const all = data.items;
  const count = (status) => all.filter((x) => x.status === status).length;
  const stats = [
    ["All", "Products", all.length, Boxes, "blue"],
    ["Needs review", "Needs review", count("review"), ClipboardList, "amber"],
    ["Approved", "Approved", count("approved"), BadgeCheck, "green"],
    ["Published", "Published", count("published"), Globe2, "violet"],
  ];
  const ready = all.filter(
    (x) => !x.sandbox && x.status === "approved" && x.shop.id === data.shop.id,
  ).length;
  const alerts = all.filter(
    (x) => x.warning || x.status === "check" || x.status === "publishing",
  );
  const setup = !!(
    account?.active &&
    data.live &&
    account.currency === data.shop.currency &&
    data.shop.shipping &&
    data.shop.processing
  );
  return (
    <>
      <div className="overview">
        <div className="shopCard">
          <svg viewBox="0 0 420 210" className="landscape" aria-hidden="true">
            <circle cx="295" cy="97" r="66" fill="#f2c486" />
            <path d="M0 190 Q90 22 215 116 T450 35 V220H0" fill="#428475" />
            <path d="M0 205 Q180 97 238 143 T445 54 V230H0" fill="#205b52" />
            {Array.from({ length: 15 }, (_, i) => (
              <path
                key={i}
                d={
                  "M20 " +
                  (173 + 4 * i) +
                  " Q150 " +
                  (60 + 9 * i) +
                  " 270 " +
                  (126 + 5 * i) +
                  " T445 " +
                  (51 + 9 * i)
                }
                stroke="#a6d7b6"
                opacity=".42"
                fill="none"
              />
            ))}
          </svg>
          <div className="eyebrow">
            {account?.icon ? (
              <img className="shopIcon" alt="" src={account.icon} />
            ) : (
              <Store />
            )}{" "}
            {account ? "Verified Etsy shop" : "Etsy destination"}
          </div>
          <h2>{checking ? "Verifying shop…" : identity(data, account)}</h2>
          <p>
            {account
              ? "Shop #" +
                account.id +
                "  ·  Seller #" +
                account.member +
                "  ·  " +
                account.currency
              : data.connected
                ? "Confirm shop ownership before publishing."
                : data.shop.id
                  ? "Configured shop #" + data.shop.id + " · Awaiting sign-in"
                  : "Connect your shop to publish listings."}
          </p>
          {account && (
            <p>
              {[
                account.rating > 0
                  ? "★ " +
                    account.rating.toFixed(1) +
                    " (" +
                    (account.reviews || 0) +
                    ")"
                  : null,
                account.listings != null
                  ? account.listings + " active listings"
                  : null,
                account.sold != null ? account.sold + " lifetime sales" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          <button onClick={connect || (() => onOpen("settings"))}>
            {account
              ? "Manage account"
              : connect
                ? "Connect Etsy"
                : "Shop setup"}
            <ArrowUpRight />
          </button>
        </div>
        <div className="health">
          <div className="row">
            <b>Publishing status</b>
            <span className={setup ? "good" : "soft"}>
              {!data.live
                ? "Publishing off"
                : setup
                  ? "Shop ready"
                  : "Setup required"}
            </span>
          </div>
          <div className="line">
            <ShieldCheck />
            Seller verification
            <strong>
              {checking
                ? "Checking…"
                : account
                  ? "Verified"
                  : issue
                    ? "Failed"
                    : "Pending"}
            </strong>
          </div>
          <div className="line">
            <Sparkles />
            Gemini copywriting<strong>{data.ai ? "Configured" : "Off"}</strong>
          </div>
          <div className="line">
            <Send />
            Shipping & processing
            <strong>
              {data.shop.shipping && data.shop.processing
                ? "Configured"
                : "Incomplete"}
            </strong>
          </div>
        </div>
      </div>
      <Sales
        key={account?.checked || String(data.connected)}
        api={api}
        connected={data.connected}
        account={account}
        live={data.live}
        open={onOpen}
      />{" "}
      <div className="stats">
        {stats.map(([key, name, n, Icon, c]) => (
          <button
            key={key}
            className={filter === key ? "metric picked" : "metric"}
            onClick={() => choose(key)}
          >
            <span className={"tile " + c}>
              <Icon />
            </span>
            <div>
              <small>{name}</small>
              <strong>{n}</strong>
            </div>
            <ChevronRight />
          </button>
        ))}
      </div>
      <div className="ribbon">
        <span>
          <Images />
          {all.reduce((n, x) => n + x.keys.length, 0)} photos
        </span>
        <span>
          <Sparkles />
          {all.filter((x) => x.ai).length} AI-assisted
        </span>
        <span>
          <FlaskConical />
          {count("simulated")} simulated
        </span>
        <span title="Standard listing fee estimate for approved non-demo products in this shop. Taxes excluded.">
          <Wallet />
          Est. fees · US$ {(ready * 0.2).toFixed(2)}
        </span>
        <button onClick={() => onOpen("activity")}>
          <Activity />
          Activity <ChevronRight />
        </button>
      </div>
      {alerts.length > 0 && (
        <button className="attention" onClick={() => onOpen("activity")}>
          <TriangleAlert />
          {alerts.length}{" "}
          {alerts.length === 1 ? "listing needs" : "listings need"} attention{" "}
          <ChevronRight />
        </button>
      )}
    </>
  );
}
export function Steps({ row }) {
  const last = row.status === "published" || row.status === "simulated";
  const approved = row.status !== "review";
  return (
    <div className="steps">
      {[
        "Imported",
        "Review",
        "Approval",
        row.sandbox ? "Simulation" : "Publish",
      ].map((txt, i) => {
        const done = i === 0 || (i < 3 && approved) || last;
        return (
          <span
            key={txt}
            className={
              done
                ? "done"
                : (i === 1 && !approved) || (i === 3 && approved)
                  ? "now"
                  : ""
            }
          >
            <b>{done ? <Check /> : i + 1}</b>
            {txt}
          </span>
        );
      })}
    </div>
  );
}
export function ActivityLog({ data, events, choose, labels }) {
  const attention = data.items.filter(
    (x) => x.warning || ["check", "publishing"].includes(x.status),
  );
  return (
    <div className="log">
      {attention.length > 0 && <h3>Needs attention</h3>}
      {attention.map((x) => (
        <button key={x.id} onClick={() => choose("All", x.id)}>
          <TriangleAlert />
          <div>
            {x.name}
            <p>
              {x.warning || "Publishing started. Check Etsy before retrying."}
            </p>
          </div>
          <ChevronRight />
        </button>
      ))}
      <h3>This session</h3>
      {!events.length && <p>No actions yet.</p>}
      {events.map((e, i) => (
        <div key={i} className="event">
          {e.bad ? <TriangleAlert /> : <Clock3 />}
          <div>
            {e.text}
            <small>{e.time}</small>
          </div>
        </div>
      ))}
      <h3>Current listings</h3>
      {data.items.map((x) => (
        <button key={x.id} onClick={() => choose("All", x.id)}>
          <Layers />
          {x.name}
          <small>{labels[x.status]}</small>
        </button>
      ))}
      {!data.items.length && <p>Import a folder to begin.</p>}
    </div>
  );
}
