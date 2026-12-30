"use client";
import { queueStats } from "../lib/queue-summary.js";
import css from "./queue-progress.module.css";

export default function QueueProgress({ rows, clock, upload, loading, disabled, showOriginal, keep }) {
  const q = queueStats(rows, clock?.now);
  const publishing = rows.filter(r => ["checking", "queued", "publishing"].includes(r.state)).length;
  const total = upload ? upload.total : rows.length;
  const left = q.pending + publishing;
  const done = upload ? upload.done : total - left;
  const percent = total ? Math.floor(100 * Math.min(total,done) / total) : 0;
  const original = rows.filter(r => r.state === "draft" && r.aiOutcome === "kept").length;
  const writing = q.main + q.worker;
  const delayed = q.retry + q.waiting;
  const working = loading || !!upload || left > 0;
  const title = loading ? "Loading products" : upload ? "Importing products"
    : left ? done + " of " + total + " processed" : total + " products";
  const details = upload ? upload.path || "Preparing photos" : loading ? "Opening batch"
    : [writing && writing + " writing", delayed && delayed + (clock?.daily ? " preparing for review" : clock?.until > clock?.now ? " paused" : " waiting"),
      publishing && publishing + " publishing", !left && q.generated && q.generated + " AI drafts",
      q.failed && q.failed + " failed"].filter(Boolean).join(" · ");
  return <div className={css.progress}>
    <div className={css.ring} role="progressbar" aria-label="Batch progress" aria-valuenow={total ? percent : undefined}
      style={{"--fill": percent + "%"}} data-running={working}>
      <b>{total ? percent + "%" : "…"}</b>
    </div>
    <div className={css.copy} role="status">
      <strong>{title}{!upload && !!left && <em>{left} left</em>}</strong>
      <small>{details || "Drop folders here to add products"}</small>
    </div>
    {!upload && !!original && <button className={css.tag} onClick={showOriginal}
      title="Show drafts with existing text for manual review or Rewrite">{original} original text</button>}
    {!upload && !!delayed && !clock?.daily && <button disabled={disabled} onClick={keep}
      title="Stop waiting and review the existing text">Review now</button>}
  </div>;
}
