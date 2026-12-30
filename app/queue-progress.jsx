"use client";
import { useEffect, useState } from "react";
import { queueStats } from "../lib/queue-summary.js";
import css from "./queue-progress.module.css";

function duration(ms) {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return seconds < 60 ? seconds + "s" : Math.floor(seconds / 60) + "m " + seconds % 60 + "s";
}

export default function QueueProgress({ rows, clock, keep }) {
  const [tick, setTick] = useState(Date.now);
  const elapsed = Math.max(0, tick - (clock?.received ?? tick));
  const now = clock ? clock.now + elapsed : tick;
  const q = queueStats(rows, now);
  const active = q.main + q.worker;
  const paused = q.pending && clock?.until > now;
  const due = Math.max(q.waiting ? 0 : q.next, clock?.until || 0);
  const percent = Math.floor(100 * q.processed / Math.max(1, q.total));
  const [changed, setChanged] = useState(Date.now);
  useEffect(() => { setChanged(Date.now()); }, [q.processed, active, q.total]);
  useEffect(() => {
    if (!q.pending) return;
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [!!q.pending]);

  const delayed = q.pending > 0 && tick - changed > 45000;
  const status = !q.pending ? "Processing finished"
    : elapsed > 20000 ? "Waiting for a fresh status update"
    : paused ? (clock.daily ? "Daily quota reached" : "Gemini rate limit") + " · next check in " + duration(clock.until - now)
    : active ? "Gemini is writing" + (delayed ? " · no count change for " + duration(tick - changed) : "")
    : q.waiting ? (delayed ? "No job claimed for " + duration(tick - changed) : "Waiting for a server")
    : "Waiting for retry";
  const metrics = [["Main", q.main], ["Worker", q.worker], ["Waiting", q.waiting], ["Retry", q.retry]];
  return <section className={css.panel} aria-label="Gemini batch progress">
    <div role="progressbar" className={css.ring} aria-label="Products processed" aria-valuenow={q.processed}
      aria-valuemin={0} aria-valuemax={q.total} style={{"--fill": percent + "%"}}><b>{percent}%</b></div>
    <div className={css.summary}>
      <strong aria-live="polite">{q.processed} / {q.total} processed · {q.pending} left</strong>
      <span data-alert={!!paused || !!delayed || elapsed > 20000}>{status}</span>
      <small>{q.generated} AI drafts · {q.kept} kept existing text · {q.failed} failed</small>
    </div>
    <div className={css.metrics}>
      {metrics.map(([name, value], i) => <div key={name} data-active={i < 2 && value > 0}>
        <b>{value}</b><span>{name}</span>
      </div>)}
    </div>
    {(q.waiting + q.retry > 0) && <div className={css.actions}>
      {!paused && q.retry > 0 && <small>Retry eligible in {duration(q.next - now)}</small>}
      {paused && q.retry > 0 && due > clock.until && <small>Retry eligible in {duration(due - now)}</small>}
      <button type="button" onClick={keep}>Keep current text</button>
    </div>}
  </section>;
}
