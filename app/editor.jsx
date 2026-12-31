"use client";
import { useState, useEffect, useRef } from "react";
import { Eye, Images, Sparkles, X, Check, ArrowRight } from "lucide-react";
import "./studio.css";
import Rail from "./rail";
import { nextStep } from "../lib/stages.js";
import { split, renderDescription } from "../lib/batch.js";
import { LangPanel } from "./lang";
import { seo, fillTags, suggestTags, autofix, batchChecks } from "../lib/seo.js";
import Menu from "./menu";
import { scan } from "../lib/safety.js";
import { fees } from "../lib/fees.js";
import CategorySelect from "./category-select";
import PhotoActions from "./photo-actions";
import css from "./photo-actions.module.css";
import RiskAlert from "./risk-alert";
import RowTime, { useTimers, rowTone, isBusy } from "./rowtime";
import { optionSummary } from "../lib/option-summary.js";

const photo = (k) => "/api/photo?key=" + k + "&thumb=1";

function Score({ n, level }) {
  return (
    <div className={"cscore " + level.toLowerCase()} role="img" aria-label={"Search score " + n + " out of 100, " + level}>
      <b>{n}</b>
      <small>{level}</small>
    </div>
  );
}

function Tags({ r, can, inline }) {
  const [draft, setDraft] = useState("");
  const tags = split(r.d.tags);
  const bad = new Set(scan({ tags: tags.join(",") }).flatMap((x) => tags.filter((t) => x.toLowerCase().includes(t.toLowerCase()))));
  const put = (list) => inline(r, "tags", list.join(", "));
  const [sets, setSets] = useState([]);
  useEffect(() => {
    try { setSets(JSON.parse(localStorage.getItem("folio.tagsets") || "[]")); } catch {}
  }, []);
  const save = () => {
    const name = window.prompt("Name for this tag set", tags[0] || "My tags");
    if (!name) return;
    const next = [...sets.filter((x) => x.name !== name.trim()), { name: name.trim().slice(0, 30), tags }].slice(-12);
    setSets(next);
    try { localStorage.setItem("folio.tagsets", JSON.stringify(next)); } catch {}
  };
  const add = () => {
    const t = draft.trim().replace(/,/g, " ");
    if (!t || tags.some((x) => x.toLowerCase() === t.toLowerCase()) || tags.length >= 13) return;
    put([...tags, t]);
    setDraft("");
  };
  return (
    <div className="ctags">
      <ul aria-label="Tags">
        {tags.map((t, i) => (
          <li key={t + i} className={t.length > 20 || bad.has(t) ? "bad" : ""} title={t.length > 20 ? "Longer than 20 characters" : bad.has(t) ? "Risky word, remove it" : ""}>
            {t}
            {can && (
              <button aria-label={"Remove tag " + t} onClick={() => put(tags.filter((_, j) => j !== i))}>
                <X />
              </button>
            )}
          </li>
        ))}
        {can && tags.length < 13 && (
          <li className="tagadd">
            <input
              aria-label="Add a tag"
              placeholder="Add tag"
              value={draft}
              maxLength={20}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  add();
                }
              }}
              onBlur={add}
            />
          </li>
        )}
      </ul>
      <div className="cfoot tw:mt-2! tw:flex! tw:items-center! tw:justify-between!">
        <small className={tags.length === 13 ? "good" : ""}>{tags.length} of 13 tags</small>
        <span className="csets tw:flex! tw:flex-wrap! tw:gap-2!">
          {can && !!sets.length && (
            <select
              aria-label="Add a saved tag set"
              value=""
              onChange={(e) => {
                const set = sets[Number(e.target.value)];
                if (set) put([...new Set([...tags, ...set.tags])].slice(0, 13));
              }}
            >
              <option value="">Saved sets</option>
              {sets.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}
            </select>
          )}
          {!!tags.length && (
            <button className="clink" onClick={save}>Save as set</button>
          )}
          {can && tags.length < 13 && (
            <button className="clink" onClick={() => inline(r, "tags", fillTags(r.d))}>
              <Sparkles /> Fill all 13 tags
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

const why = (r, working) => (working(r) || (r.state === "failed" && r.message) ? r.message : r.result.reasons[0] || r.message);
export default function Editor({ rows, selected, select, inline, editable, busy, show, working, summary, options, ask, ai, Fields, changePhoto, confirmPhotos }) {
  const [cur, setCur] = useState(null);
  const timers = useTimers();
  const stack = useRef([]);
  const [cost, setCost] = useState({});
  const [tab, setTab] = useState("listing");
  const top = useRef(null);
  const [, bump] = useState(0);
  // every edit remembers the old values so Undo can put them back
  const put = (row, k, v) => {
    const patch = typeof k === "object" ? k : { [k]: v };
    const prev = {};
    for (const key of Object.keys(patch)) prev[key] = row.d[key];
    const top = stack.current.at(-1), now = Date.now();
    const same = top && top.id === row._id && Object.keys(prev).join() === Object.keys(top.prev).join() && now - top.at < 1500;
    if (same) top.at = now;
    else stack.current.push({ id: row._id, prev, at: now });
    if (stack.current.length > 60) stack.current.shift();
    bump((n) => n + 1);
    inline(row, patch);
  };
  const undo = () => {
    const last = stack.current.pop();
    bump((n) => n + 1);
    const row = last && rows.find((x) => x._id === last.id);
    if (row) {
      setCur(row._id);
      inline(row, last.prev);
    }
  };
  const at = Math.max(0, rows.findIndex((x) => x._id === cur));
  const r = rows[at];
  // J and K move between products without the mouse
  useEffect(() => {
    const go = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
      const n = e.key === "j" ? at + 1 : e.key === "k" ? at - 1 : null;
      if (n !== null && rows[n]) setCur(rows[n]._id);
    };
    window.addEventListener("keydown", go);
    return () => window.removeEventListener("keydown", go);
  }, [at, rows]);
  // a product that is opened gets a safe tidy once: over-long title cut at a word, risky or too long tags
  // removed, tags filled up to 13. Undo in More puts the old text back.
  const tidied = useRef(new Set());
  const [tidyNote, setTidyNote] = useState("");
  const opened = rows[at];
  useEffect(() => {
    if (!opened || busy || tidied.current.has(opened._id) || opened.state !== "draft" || !opened.keys.length) return;
    tidied.current.add(opened._id);
    const patch = autofix(opened.d);
    if (Object.keys(patch).length) { put(opened, patch); setTidyNote(opened._id); }
    else setTidyNote("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened?._id, busy]);
  if (!rows.length) return null;
  const wantCat = r.suggestions?.category && !r.d.category
    ? options?.category?.find((x) => x.label.toLowerCase().includes(r.suggestions.category.toLowerCase().split("/").pop().trim()))
    : null;
  const need = r.state === "draft" ? r.result.reasons : [];
  const checks = batchChecks(r, rows);
  const text = renderDescription(r.d);
  const s = seo({ ...r.d, description: text }, r.keys.length);
  const can = editable(r) && !busy && !!r.keys.length;
  const title = r.d.title || "";
  const step = nextStep(r);
  // the rail and the "next step" line take you to the part that needs work
  const jump = (id) => {
    const open = () => top.current?.querySelector('[data-k="' + id + '"]')?.scrollIntoView({ block: "start", behavior: "smooth" });
    if (id === "setup") { setTab("setup"); return; }
    if (tab !== "listing") { setTab("listing"); setTimeout(open, 60); } else open();
  };
  const field = (k, label, props = {}) => (
    <label className="efield tw:grid! tw:min-w-0! tw:gap-1.5!">
      <span>{label}</span>
      <input disabled={!can} value={r.d[k] || ""} onChange={(e) => put(r, k, e.target.value)} {...props} />
    </label>
  );
  return (
    <div className="editor" ref={top}>
      <div className="elist" role="group" aria-label="Products">
        {rows.map((x) => {
          const sc = seo({ ...x.d, description: renderDescription(x.d) }, x.keys.length);
          return (
            <div key={x._id} className="eitem" data-cur={x._id === r._id} data-tone={rowTone(x)}>
              <input
                type="checkbox"
                aria-label={"Select " + x.d.name}
                checked={selected.includes(x._id)}
                onChange={(e) => select(e.target.checked ? [...selected, x._id] : selected.filter((id) => id !== x._id))}
              />
              <button onClick={() => { setCur(x._id); top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }} aria-current={x._id === r._id}>
                {x.keys.length ? <img loading="lazy" src={photo(x.keys[0])} alt="" /> : <span className="eph"><Images /></span>}
                <span className="etxt">
                  <b>{x.d.name}{x.videoName && <span title={"Video attached: " + x.videoName} aria-label="Video attached"> 🎬</span>}</b>
                  <Rail row={x} mini />
                  <small>
                    {timers && isBusy(x) ? null : <span className="esum">{summary(x)}</span>}<RowTime r={x} />
                  </small>
                </span>
                <span className={"escore " + sc.level.toLowerCase()} title={"Search score " + sc.score + " out of 100"}>{sc.score}</span>
              </button>
            </div>
          );
        })}
        <p className="ehint">Press J or K to move between products</p>
      </div>
      <div className="epane" role="region" aria-label={"Edit " + r.d.name}>
        <div className="ehead">
          <div className="eid">
            <h4>{r.d.name}</h4>
            <small className={"estate " + (r.result.group === "Ready" || r.state !== "draft" ? "ok" : "warn")}>
              {timers && isBusy(r) ? null : summary(r)}<RowTime r={r} bar />
            </small>
          </div>
          <div className="eacts tw:flex! tw:flex-wrap! tw:gap-2!">
            {r.etsyId && (
              <a className="elink" href={"https://www.etsy.com/listing/" + r.etsyId} target="_blank" rel="noopener noreferrer">
                Open on Etsy (ID {r.etsyId})
              </a>
            )}
            <button onClick={() => show(r._id)}><Eye /> Manage photos</button>
            <Menu label="More" align="right">
              <button disabled={!ai || !can} onClick={() => ask("rewrite", [r])}><Sparkles /> Rewrite with AI</button>
              <button disabled={!stack.current.length || busy} onClick={undo}>Undo last change</button>
            </Menu>
            <button className="primary" disabled={!can || r.state !== "draft" || r.result.group !== "Ready"} onClick={() => { ask("approve", [r]); if (rows[at + 1]) setCur(rows[at + 1]._id); }}>
              <Check /> Approve and next
            </button>
          </div>
          <Rail row={r} pick={jump} />
        </div>
        <div className="enext" data-tone={step.tone} role="status">
          <span className="enextText">{step.text}</span>
          {["photos", "text", "setup"].includes(step.go) && (
            <button className="enextGo" onClick={() => jump(step.go)}>
              {step.go === "photos" ? "Go to photos" : step.go === "text" ? "Go to text" : "Go to price and setup"} <ArrowRight />
            </button>
          )}
          {tidyNote === r._id && <small className="etidy">Title and tags were tidied automatically. You can undo this in More.</small>}
          {!!need.length && r.state === "draft" && (
            <details className="enextAll">
              <summary>{"All checks (" + need.length + ")"}</summary>
              <LangPanel><ul>{need.map((c) => <li key={c}>{c}</li>)}</ul></LangPanel>
            </details>
          )}
        </div>
        <div className="etabs" role="tablist">
          {[["listing", "Listing"], ["details", "Details"], ["setup", "Price and setup"]].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}{id === "listing" && need.length ? <i className="etabdot" /> : null}</button>
          ))}
        </div>
        <RiskAlert row={r} />
        {tab === "listing" && (
          <div className="egrid">
            <div className="emain tw:grid! tw:gap-4!">
            <div data-k="photos" className="epanel tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!">
              <div className="bline">
                <h5>Photos</h5>
                <PhotoActions row={r} addOnly change={changePhoto} disabled={busy}/>
                {!!r.photoFlags?.length && !r.photoOk && can && !r.etsyId &&
                  <button onClick={() => confirmPhotos(r)}>Confirm photo rights</button>}
              </div>
              {!!r.photoFlags?.some(f => !Object.values(r.flagsByKey || {}).flat().includes(f)) && !r.photoOk &&
                <small>Some checks apply to the set. Review all originals before confirming.</small>}
              <div className={css.gallery}>
                {r.keys.map((k, i) => {
                  const flags = r.flagsByKey?.[k] || [];
                  return <div className={css.tile} key={k}>
                    <button className={css.thumb} data-flag={!!flags.length && !r.photoOk}
                      aria-label={"Open photo " + (i + 1)} onClick={() => show(r._id, i)}>
                      <img loading="lazy" src={photo(k)} alt="" />
                      <small>{i ? "Photo " + (i+1) : "Cover"}</small>
                    </button>
                    <PhotoActions row={r} index={i} change={changePhoto} disabled={busy}/>
                    {!!flags.length && !r.photoOk && <small className={css.flag}>{flags.join(" · ")}</small>}
                  </div>;
                })}
              </div>
            </div>
            {!r.videoName && r.warnings?.filter(w => /video|\.(mp4|mov|m4v)\b/i.test(w)).map(w =>
              <p key={w} role="alert">Video not attached · {w}</p>)}
            {r.videoName && (
              <div className="epanel tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!">
                <h5>Video</h5>
                <video className="evideo" controls preload="none" src={"/api/video?id=" + encodeURIComponent(r._id)} />
                <p className="evnote">
                  <b>Attached</b> · {r.videoName}
                  {" · goes to Etsy after the photos"}
                </p>
              </div>
            )}
            <div data-k="text" className="epanel tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!">
              <h5>Title and tags</h5>
              <label className="efield tw:grid! tw:min-w-0! tw:gap-1.5!">
                <span>Title <small className={title.length >= 70 && title.length <= 140 ? "good" : ""}>{title.length} / 140</small></span>
                <textarea rows={2} maxLength={140} disabled={!can} value={title} onChange={(e) => put(r, "title", e.target.value)} />
              </label>
              <div className="efield tw:grid! tw:min-w-0! tw:gap-1.5!">
                <span>Tags</span>
                <Tags r={r} can={can} inline={put} />
              </div>
            </div>
            <div className="epanel tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!">
              <h5>Description</h5>
              <label className="efield tw:grid! tw:min-w-0! tw:gap-1.5!">
                <span>Your text <small>{text.length} characters in total</small></span>
                <textarea rows={6} disabled={!can} value={r.d.description || ""} placeholder="Write or use Rewrite with AI" onChange={(e) => put(r, "description", e.target.value)} />
              </label>
              <details className="edetails">
                <summary>What buyers will see</summary>
                <p>{text}</p>
              </details>
            </div>
            </div>
            <div className="eside eticky tw:grid! tw:gap-4!">
            {!!checks.length && (
              <div className="epanel echeck riskPulse tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!" role="alert">
                <b>Check before sending</b>
                <ul>{checks.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            <div className="epanel eopts">
              <h5>What is turned on</h5>
              <ul>{optionSummary(r.d, options?.category || []).map((o, i) => <li key={i} className={o.ok ? "ok" : "warn"}>{o.text}</li>)}</ul>
            </div>
            <div className="epanel escoreBox">
              <Score n={s.score} level={s.level} />
              <b>Listing checklist score</b>
              {s.tips.length ? (
                <ul>{s.tips.slice(0, 5).map((t) => <li key={t}>{t}</li>)}</ul>
              ) : (
                <p className="good">Nothing to fix</p>
              )}
              <small>Our own checklist. It does not predict Etsy ranking.</small>
            </div>
            </div>
          </div>
        )}
        {tab === "details" && (
          <div className="egrid one">
            <div className="emain tw:grid! tw:gap-4!">
            <div className="epanel tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!">
              <h5>Product details</h5>
              <Fields d={r.d} patch={(p) => put(r, p)} options={options} disabled={!can} keys={["facts", "materials", "personalization"]} />
              <details className="edetails">
                <summary>Advanced</summary>
                <Fields d={r.d} patch={(p) => put(r, p)} options={options} disabled={!can} keys={["attributes", "alt", "template"]} />
              </details>
            </div>
            </div>
          </div>
        )}
        {tab === "setup" && (
          <div className="egrid three">
            <div className="epanel tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!">
              <h5>Price and stock</h5>
              <Fields d={r.d} patch={(p) => put(r, p)} options={options} disabled={!can} keys={["chart"]} />
              <div className="erow2 tw:grid! tw:grid-cols-2! tw:gap-2.5!">
                {field("price", "Price", { inputMode: "decimal" })}
                {field("quantity", "Stock", { inputMode: "numeric" })}
              </div>
              {field("sku", "SKU")}
              {(() => {
                const f = fees(r.d.price), c = Number(cost[r._id]) || 0;
                return f && (
                  <div className="efees tw:grid! tw:gap-1.5! tw:border-t! tw:border-(--line)! tw:pt-2.5!">
                    <label className="efield tw:grid! tw:min-w-0! tw:gap-1.5!">
                      <span>My cost (optional)</span>
                      <input inputMode="decimal" value={cost[r._id] || ""} onChange={(e) => setCost({ ...cost, [r._id]: e.target.value })} />
                    </label>
                    <p>
                      Etsy fees about <b>${f.fees.toFixed(2)}</b>, you keep about <b>${(f.keep - c).toFixed(2)}</b>
                      {c ? " after your cost" : ""}.
                    </p>
                    <small>Estimate with US rates (6.5% + 3% + $0.25 + $0.20 listing). Shipping, ads, tax and other countries change it.</small>
                  </div>
                );
              })()}
            </div>
            <div className="epanel tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!">
              <h5>Listing setup</h5>
              {wantCat && can && (
                <button className="clink" onClick={() => put(r, "category", wantCat.id)}>
                  <Sparkles /> Use suggested: {wantCat.label}
                </button>
              )}
              <label className="efield tw:grid! tw:min-w-0! tw:gap-1.5!">
                <span>Category</span>
                {options?.category?.length ? (
                  <CategorySelect list={options.category} value={r.d.category} disabled={!can} onChange={(e) => put(r, "category", e.target.value)} />
                ) : (
                  <input disabled={!can} value={r.d.category || ""} placeholder="Category ID" onChange={(e) => put(r, "category", e.target.value)} />
                )}
              </label>
              <Fields d={r.d} patch={(p) => put(r, p)} options={options} disabled={!can} keys={["maker", "made", "shipping", "processing"]} />
              <details className="edetails">
                <summary>Advanced</summary>
                {field("name", "Product name (only for you)")}
                <Fields d={r.d} patch={(p) => put(r, p)} options={options} disabled={!can} keys={["type", "sizeLabel"]} />
              </details>
            </div>
            <div className="epanel tw:grid! tw:gap-3.5! tw:rounded-xl! tw:border! tw:border-(--line)! tw:bg-(--paper)! tw:p-4!">
              <h5>Options buyers choose</h5>
              <Fields d={r.d} patch={(p) => put(r, p)} options={options} disabled={!can} keys={["sizes", "colors"]} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
export { suggestTags, ArrowRight };
