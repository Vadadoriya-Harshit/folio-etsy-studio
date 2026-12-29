"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Printer } from "lucide-react";
import { STAGES, jobText, jobHtml, dueOf, daysLeft, tone, chips } from "../lib/production.js";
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
          {open.length} {open.length === 1 ? "open order" : "open orders"}
          {late ? <b className="prodLate"> · {late} late</b> : null}
        </p>
        <button onClick={() => print(open)}><Printer size={15} /> Print all job cards</button>
        <small role="status">{msg}</small>
      </div>
      <p className="insNote">Job cards show the product, size, metal and due date. They never include the buyer's name or address.</p>
      <div className="prodBoard">
        {STAGES.map(([k, label], at) => {
          const list = open.filter((o) => stageOf(o) === k).sort((x, y) => (dueOf(x) || "9").localeCompare(dueOf(y) || "9"));
          const next = STAGES[at + 1], back = STAGES[at - 1];
          return (
            <div key={k} className="prodCol" aria-label={label} data-stage={k}>
              <h4><i className="prodDot" /> {label} <span>{list.length}</span></h4>
              {!list.length && <p className="prodEmpty">Nothing here</p>}
              {list.map((o) => {
                const due = dueOf(o), left = daysLeft(due);
                const pill = !due ? "No date" : left < 0 ? "Late " + -left + (left === -1 ? " day" : " days") : left === 0 ? "Due today" : left === 1 ? "Due tomorrow" : "Due in " + left + " days";
                return (
                  <article key={o.id} className={"prodCard " + tone(o)}>
                    <header>
                      <b>#{o.id}</b>
                      <span className={"prodPill " + tone(o)} title={due}>{pill}</span>
                    </header>
                    {o.items.map((t, i) => (
                      <div key={i} className="prodItem">
                        <strong>{t.quantity > 1 ? t.quantity + " × " : ""}{t.title}</strong>
                        {!!chips(t.options).length && (
                          <div className="prodChips">{chips(t.options).map(([n, v]) => <span key={n}><small>{n}</small>{v}</span>)}</div>
                        )}
                      </div>
                    ))}
                    {o.note && <p className="prodNote"><small>Buyer note</small>{o.note}</p>}
                    <input
                      aria-label={"Workshop note for order " + o.id}
                      placeholder="Add workshop note"
                      maxLength={300}
                      value={draft[o.id] ?? stages[o.id]?.note ?? ""}
                      onChange={(e) => setDraft({ ...draft, [o.id]: e.target.value })}
                      onBlur={() => saveNote(o)}
                    />
                    {next ? (
                      <button className="primary prodNext" onClick={() => move(o, next[0])}>Move to {next[1]} <ArrowRight size={15} /></button>
                    ) : (
                      <p className="prodReady">Ready to ship. Add tracking in the Orders tab.</p>
                    )}
                    <footer>
                      {back && <button onClick={() => move(o, back[0])}>← Back</button>}
                      <button onClick={() => print([o])}>Print</button>
                      <a href={waLink(number, text(o))} target="_blank" rel="noreferrer" title="Sends product, size and due date only. No buyer name or address.">WhatsApp</a>
                    </footer>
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
