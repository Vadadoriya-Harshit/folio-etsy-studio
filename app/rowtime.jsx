"use client";
import { useEffect, useState } from "react";

const BUSY = ["waiting", "writing", "queued", "checking", "publishing"];
// Timers are shown only when NEXT_PUBLIC_SHOW_TIMERS=true was set when the app was built (default: hidden).
export const SHOW_TIMERS = process.env.NEXT_PUBLIC_SHOW_TIMERS === "true";
export const isBusy = (r) => BUSY.includes(r.state);
export const fmt = (ms) => {
  const s = Math.max(0, ms) / 1000;
  return s < 10 ? s.toFixed(1) + "s" : s < 60 ? Math.round(s) + "s" : Math.floor(s / 60) + "m " + (Math.round(s) % 60) + "s";
};
// A running second counter while a product is being worked on, and the time it took once it is done.
export default function RowTime({ r, bar = false }) {
  const busy = isBusy(r) && SHOW_TIMERS;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [busy]);
  if (busy) {
    const since = r.state === "writing" && r.aiStart ? r.aiStart : new Date(r.created).getTime() || now;
    const label = { waiting: "Waiting", writing: "Writing", queued: "Queued", checking: "Checking", publishing: "Publishing" }[r.state];
    return (
      <span className={"rowTime busy" + (bar ? " wide" : "")} role="status" aria-live="off">
        <i className="rowDot" aria-hidden />
        {label} <b>{fmt(now - since)}</b>
        {bar && <em className="rowBar" aria-hidden />}
      </span>
    );
  }
  if (!SHOW_TIMERS || !r.aiMs) return null;
  const parts = [r.importMs && "photos " + fmt(r.importMs), r.waitMs > 3000 && "queue " + fmt(r.waitMs)].filter(Boolean).join(" · ");
  return (
    <span className="rowTime done" title="photos = reading and saving the photos on the server, queue = waiting for a free AI worker, AI = Gemini writing time">
      AI ready in <b>{fmt(r.aiMs)}</b>
      {parts && <small> · {parts}</small>}
    </span>
  );
}

// Seconds since an upload started, ticking every 100 ms.
export function RowClock({ t0 }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="rowTime busy" role="status" aria-live="off">
      <i className="rowDot" aria-hidden /> Working <b>{fmt(now - t0)}</b>
    </span>
  );
}
