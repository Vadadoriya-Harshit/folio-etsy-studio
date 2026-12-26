"use client";
import { useEffect, useState } from "react";

const BUSY = ["waiting", "writing", "queued", "checking", "publishing"];
export const isBusy = (r) => BUSY.includes(r.state);
export const fmt = (ms) => {
  const s = Math.max(0, ms) / 1000;
  return s < 10 ? s.toFixed(1) + "s" : s < 60 ? Math.round(s) + "s" : Math.floor(s / 60) + "m " + (Math.round(s) % 60) + "s";
};
// A running second counter while a product is being worked on, and the time it took once it is done.
export default function RowTime({ r, bar = false }) {
  const busy = isBusy(r);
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
  return r.aiMs ? <span className="rowTime done" title="Time Gemini took to write this product">AI ready in <b>{fmt(r.aiMs)}</b></span> : null;
}
