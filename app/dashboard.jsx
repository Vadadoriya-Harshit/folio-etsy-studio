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
  Link2,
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

export function connectionGuide(data, account, checking, issue, connect) {
  const hasDefaults = !!(data.shop?.shipping && data.shop?.processing);
  const currencyMatch = !account || account.currency === data.shop?.currency;
  if (data.preview)
    return {
      tone: "soft",
      badge: "Demo preview",
      cardStatus: "Browser preview",
      next: "Photos and listings stay in this browser tab. Configure MONGODB_URI and APP_KEY on the server to enable seller accounts and Etsy connections.",
      cta: "Check setup",
      action: "settings",
    };
  if (checking)
    return {
      tone: "soft",
      badge: "Verifying…",
      cardStatus: "Checking shop",
      next: "Verifying your Etsy shop ownership, currency, and listing profiles…",
    };
  if (issue)
    return {
      tone: "bad",
      badge: "Action needed",
      cardStatus: "Verification failed",
      next: issue,
      cta: "Review in settings",
      action: "settings",
    };
  if (!data.configured)
    return {
      tone: "soft",
      badge: "API keys missing",
      cardStatus: "Not configured",
      next: "Open shop setup to register your callback and connect your Etsy app.",
      cta: "Set up Etsy",
      action: "settings",
    };
  if (!data.callback?.startsWith("https://"))
    return {
      tone: "soft",
      badge: "HTTPS required",
      cardStatus: "Needs HTTPS",
      next: "Set APP_ORIGIN to an https:// URL so Etsy OAuth callbacks can succeed.",
      cta: "Check callback URL",
      action: "settings",
    };
  if (!data.connected)
    return {
      tone: "soft",
      badge: "Not connected",
      cardStatus: "Ready to connect",
      next: "Connect your Etsy shop to sync 90-day analytics and save shipping & processing defaults.",
      cta: connect ? "Connect Etsy now" : "Open setup",
      action: connect ? "connect" : "settings",
    };
  if (!account)
    return {
      tone: "soft",
      badge: "Unverified",
      cardStatus: "Verify ownership",
      next: "Confirm shop ownership before editing shop defaults or publishing.",
      cta: "Verify shop",
      action: "settings",
    };
  if (!account.active)
    return {
      tone: "bad",
      badge: "Shop paused",
      cardStatus: "Paused / closed",
      next: "This shop is on vacation or closed on Etsy. Reopen it in Etsy Shop Manager before publishing.",
      cta: "Check account",
      action: "settings",
    };
  if (!currencyMatch)
    return {
      tone: "bad",
      badge: "Currency mismatch",
      cardStatus: "Refresh defaults",
      next: "Refresh shop defaults in Etsy account settings to use " + account.currency + ".",
      cta: "Update defaults",
      action: "settings",
    };
  if (!hasDefaults)
    return {
      tone: "soft",
      badge: "Defaults needed",
      cardStatus: "Connected · Incomplete",
      next: "Select a default shipping profile and processing time to finish Etsy shop setup.",
      cta: "Choose defaults",
      action: "settings",
    };
  if (!data.live)
    return {
      tone: "good",
      badge: "Shop ready · Demo",
      cardStatus: "Connected & verified",
      next: "Etsy shop verified! Listings stay in safe demo mode until ETSY_LIVE=true is set on the server.",
    };
  return {
    tone: "good",
    badge: "Live ready",
    cardStatus: "Connected & live",
    next: "Everything is verified. Approved non-demo listings can publish directly to " + account.name + ".",
  };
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
  const guide = connectionGuide(data, account, checking, issue, connect);
  const hasDefaults = !!(data.shop?.shipping && data.shop?.processing);

  return (
    <>
      <div className="tw:grid tw:grid-cols-1 tw:gap-4.5 tw:lg:grid-cols-[1.6fr_1fr]">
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
            <span>{account ? "Verified Etsy shop" : "Etsy destination"}</span>
            <span className={"cardBadge " + guide.tone}>{guide.cardStatus}</span>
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
              : issue
                ? issue
                : data.connected
                  ? "Confirm shop ownership before publishing."
                  : data.shop.id
                    ? "Configured shop #" + data.shop.id + " · Awaiting sign-in"
                    : "Connect your shop to unlock analytics, defaults, and publishing."}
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
          <div className="tw:flex tw:flex-wrap tw:gap-2.5">
            <button onClick={connect || (() => onOpen("settings"))}>
              {account
                ? "Manage account"
                : connect
                  ? "Connect Etsy"
                  : "Shop setup"}
              <ArrowUpRight />
            </button>
            {account && !hasDefaults && (
              <button
                className="ghostLight"
                onClick={() => onOpen("settings")}
              >
                Select defaults
              </button>
            )}
          </div>
        </div>

        <div className="health">
          <div className="row">
            <b>Etsy & studio readiness</b>
            <span className={guide.tone}>{guide.badge}</span>
          </div>
          <button
            type="button"
            className="line lineBtn"
            onClick={() => onOpen("settings")}
          >
            <ShieldCheck />
            <span>Studio workspace</span>
            <strong className="stateGood">
              {data.preview ? "Demo preview" : data.seller?.email || "Signed in"}
            </strong>
          </button>
          <button
            type="button"
            className="line lineBtn"
            onClick={() => (connect ? connect() : onOpen("settings"))}
          >
            <Link2 />
            <span>Etsy connection</span>
            <strong
              className={
                account
                  ? "stateGood"
                  : issue
                    ? "stateBad"
                    : "stateSoft"
              }
            >
              {checking
                ? "Checking…"
                : account
                  ? "Connected · #" + account.id
                  : issue
                    ? "Failed"
                    : data.connected
                      ? "Unverified"
                      : connect
                        ? "Ready to connect"
                        : !data.configured
                          ? "API keys missing"
                          : !data.callback?.startsWith("https://")
                            ? "Needs HTTPS"
                            : "Not connected"}
            </strong>
          </button>
          <button
            type="button"
            className="line lineBtn"
            onClick={() => onOpen("settings")}
          >
            <Send />
            <span>Shipping & processing</span>
            <strong className={hasDefaults ? "stateGood" : "stateSoft"}>
              {hasDefaults
                ? "Configured"
                : account
                  ? "Select profiles"
                  : "After connecting"}
            </strong>
          </button>
          <button
            type="button"
            className="line lineBtn"
            onClick={() => onOpen("settings")}
          >
            <Sparkles />
            <span>Mode & Gemini AI</span>
            <strong>
              {(data.live ? "Live" : "Safe demo") +
                " · AI " +
                (data.ai ? "On" : "Off")}
            </strong>
          </button>
          <div className={"nextStep " + guide.tone}>
            <p>{guide.next}</p>
            {guide.cta && (
              <button
                type="button"
                onClick={() =>
                  guide.action === "connect" && connect
                    ? connect()
                    : onOpen("settings")
                }
              >
                {guide.cta}
                <ChevronRight />
              </button>
            )}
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
        connect={connect}
      />

      <div className="tw:mt-4.5 tw:grid tw:grid-cols-2 tw:gap-3.5 tw:lg:grid-cols-4">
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
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2 tw:border-b tw:border-(--line) tw:py-2.5 tw:text-[13px] tw:text-(--muted) tw:[&_span]:flex tw:[&_span]:items-center tw:[&_span]:gap-1.5 tw:[&_svg]:w-4 tw:[&_svg]:text-(--green)">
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
