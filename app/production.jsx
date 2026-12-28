"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, MessageCircle, Printer } from "lucide-react";
import { STAGES, stageLabel, nextStage, jobText, jobHtml, dueOf, daysLeft, tone } from "../lib/production.js";
import { waLink } from "../lib/order-share.js";

// Workshop board: one column per stage. Only the order number, stage and a workshop note are saved.
export default function Production({ api, orders, number }) {
  const [stages, setStages] = useState({}),
    [msg, tell] = useState(""),
    [draft, setDraft] = useState({});
  const open = useMemo(() => orders.filter((o) => !o.shipped && !o.canceled), [orders]);
  const key = open.map((o) => o.id).join(",");
  useEffect(() => {
    if (!open.length) return;
    api("production", { op: "get", ids: open.map((o) => o.id).slice(0, 500) })
      .then((v) => setStages(v.stages || {}))
      .catch((e) => tell(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const stageOf = (o) => stages[o.id]?.stage || "new";
  async function move(o, stage) {
    const before = stages;
    setStages({ ...stages, [o.id]: { ...stages[o.id], stage } });
    try {
      await api("production", { op: "set", id: o.id, stage });
      tell("");
    } catch (e) {
      setStages(before);
      tell("Not saved: " + e.message);
    }
  }
  async function saveNote(o) {
    const note = draft[o.id];
    if (note === undefined || note === (stages[o.id]?.note || "")) return;
    try {
      await api("production", { op: "set", id: o.id, note });
      setStages((s) => ({ ...s, [o.id]: { ...s[o.id], stage: s[o.id]?.stage || "new", note } }));
    } catch (e) {
      tell("Note not saved: " + e.message);
    }
  }
  function print(list) {
    const w = window.open("", "_blank");
    if (!w) return tell("The browser blocked the print window. Allow pop-ups for this site and try again.");
    w.document.write(jobHtml(list, stages));
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }
  const text = (o) => jobText(o, { stage: stageOf(o), note: stages[o.id]?.note });
  if (!open.length) return <p className="insNote">No open orders in this date range. Pick a longer range above, or all orders are shipped.</p>;
  const late = open.filter((o) => tone(o) === "late").length;
  return (
    <section className="prod tw:px-1!">
      <div className="prodBar">
        <p>
          {open.length} open order{open.length === 1 ? "" : "s"}
          {late ? <b className="prodLate"> · {late} late</b> : null}
        </p>
        <button onClick={() => print(open)}><Printer size={15} /> Print all job cards</button>
        <small role="status">{msg}</small>
      </div>
      <p className="insNote">Job cards show the product, size, metal and due date. They never include the buyer's name or address.</p>
      <div className="prodBoard">
        {STAGES.map(([k, label]) => {
          const list = open.filter((o) => stageOf(o) === k).sort((a, b) => (dueOf(a) || "9").localeCompare(dueOf(b) || "9"));
          return (
            <div key={k} className="prodCol" aria-label={label}>
              <h4>{label} <span>{list.length}</span></h4>
              {list.map((o) => {
                const due = dueOf(o), left = daysLeft(due);
                return (
                  <article key={o.id} className={"prodCard " + tone(o)}>
                    <b>#{o.id}</b>
                    {due && <small className="prodDue">{left < 0 ? "Late · " : left === 0 ? "Due today · " : ""}{due}</small>}
                    {o.items.map((t, i) => (
                      <p key={i}>{t.quantity} × {t.title}{t.options && <><br /><span className="prodOpt">{t.options}</span></>}</p>
                    ))}
                    {o.note && <p className="prodNote">Buyer note: {o.note}</p>}
                    <input
                      aria-label={"Workshop note for order " + o.id}
                      placeholder="Workshop note"
                      maxLength={300}
                      value={draft[o.id] ?? stages[o.id]?.note ?? ""}
                      onChange={(e) => setDraft({ ...draft, [o.id]: e.target.value })}
                      onBlur={() => saveNote(o)}
                    />
                    <div className="prodAct">
                      <button aria-label={"Move order " + o.id + " back to " + stageLabel(nextStage(k, -1))} disabled={k === STAGES[0][0]} onClick={() => move(o, nextStage(k, -1))}><ArrowLeft size={14} /></button>
                      <button aria-label={"Move order " + o.id + " on to " + stageLabel(nextStage(k, 1))} disabled={k === STAGES.at(-1)[0]} onClick={() => move(o, nextStage(k, 1))}><ArrowRight size={14} /></button>
                      <button aria-label={"Print job card " + o.id} onClick={() => print([o])}><Printer size={14} /></button>
                      <a aria-label={"Send job card " + o.id + " on WhatsApp"} href={waLink(number, text(o))} target="_blank" rel="noreferrer"><MessageCircle size={14} /></a>
                    </div>
                  </article>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
