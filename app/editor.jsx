"use client";
import { useState, useEffect } from "react";
import { Eye, Images, Sparkles, X, Check, ArrowRight } from "lucide-react";
import { split, renderDescription } from "../lib/batch.js";
import { seo, fillTags, suggestTags, autofix, batchChecks } from "../lib/seo.js";
import { scan } from "../lib/safety.js";
import CategorySelect from "./category-select";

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
      <div className="cfoot">
        <small className={tags.length === 13 ? "good" : ""}>{tags.length} of 13 tags</small>
        {can && tags.length < 13 && (
          <button className="clink" onClick={() => inline(r, "tags", fillTags(r.d))}>
            <Sparkles /> Fill all 13 tags
          </button>
        )}
      </div>
    </div>
  );
}

export default function Editor({ rows, selected, select, inline, editable, busy, show, working, summary, options, ask, ai }) {
  const [cur, setCur] = useState(null);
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
  if (!rows.length) return null;
  const checks = batchChecks(r, rows);
  const fixable = (x) => editable(x) && !!x.keys.length && Object.keys(autofix(x.d)).length > 0;
  const weak = rows.filter((x) => fixable(x) && seo({ ...x.d, description: renderDescription(x.d) }, x.keys.length).score < 80);
  const text = renderDescription(r.d);
  const s = seo({ ...r.d, description: text }, r.keys.length);
  const can = editable(r) && !busy && !!r.keys.length;
  const title = r.d.title || "";
  const field = (k, label, props = {}) => (
    <label className="efield">
      <span>{label}</span>
      <input disabled={!can} value={r.d[k] || ""} onChange={(e) => inline(r, k, e.target.value)} {...props} />
    </label>
  );
  return (
    <div className="editor">
      <div className="elist" role="group" aria-label="Products">
        <div className="efixall">
          <button disabled={busy || !weak.length} onClick={() => weak.forEach((x) => inline(x, autofix(x.d)))}>
            <Sparkles /> Fix tags and titles ({weak.length})
          </button>
        </div>
        {rows.map((x) => {
          const sc = seo({ ...x.d, description: renderDescription(x.d) }, x.keys.length);
          return (
            <div key={x._id} className="eitem" data-cur={x._id === r._id}>
              <input
                type="checkbox"
                aria-label={"Select " + x.d.name}
                checked={selected.includes(x._id)}
                onChange={(e) => select(e.target.checked ? [...selected, x._id] : selected.filter((id) => id !== x._id))}
              />
              <button onClick={() => setCur(x._id)} aria-current={x._id === r._id}>
                {x.keys.length ? <img loading="lazy" src={photo(x.keys[0])} alt="" /> : <span className="eph"><Images /></span>}
                <span className="etxt">
                  <b>{x.d.name}</b>
                  <small>
                    <i className={"dot " + (x.result.group === "Ready" || x.state !== "draft" ? "ok" : "warn")} />
                    {summary(x)}
                  </small>
                </span>
                <span className={"escore " + sc.level.toLowerCase()}>{sc.score}</span>
              </button>
            </div>
          );
        })}
      </div>
      <div className="epane" role="region" aria-label={"Edit " + r.d.name}>
        <div className="ehead">
          <div>
            <h4>{r.d.name}</h4>
            <small className={"estate " + (r.result.group === "Ready" || r.state !== "draft" ? "ok" : "warn")}>
              {summary(r)}
              {(working(r) ? r.message : r.result.reasons[0] || r.message) ? " · " + (working(r) ? r.message : r.result.reasons[0] || r.message) : ""}
            </small>
          </div>
          <div className="eacts">
            <button onClick={() => show(r._id)}><Eye /> Photos</button>
            <button disabled={!ai || !can} onClick={() => ask("rewrite", [r])}><Sparkles /> Rewrite with AI</button>
            <button disabled={!fixable(r) || busy} onClick={() => inline(r, autofix(r.d))}><Sparkles /> Auto-fix</button>
            <button className="primary" disabled={!can || r.state !== "draft" || r.result.group !== "Ready"} onClick={() => { ask("approve", [r]); if (rows[at + 1]) setCur(rows[at + 1]._id); }}>
              <Check /> Approve and next
            </button>
          </div>
        </div>
        <div className="egrid">
          <div className="emain">
            <div className="epanel">
              <label className="efield">
                <span>Title <small className={title.length >= 70 && title.length <= 140 ? "good" : ""}>{title.length} / 140</small></span>
                <textarea rows={2} maxLength={140} disabled={!can} value={title} onChange={(e) => inline(r, "title", e.target.value)} />
              </label>
              <div className="efield">
                <span>Tags</span>
                <Tags r={r} can={can} inline={inline} />
              </div>
            </div>
            <div className="epanel">
              <label className="efield">
                <span>Description <small>{text.length} characters</small></span>
                <textarea rows={6} disabled={!can} value={r.d.description || ""} placeholder="Write or use Rewrite with AI" onChange={(e) => inline(r, "description", e.target.value)} />
              </label>
              <details className="edetails">
                <summary>What buyers will see</summary>
                <p>{text}</p>
              </details>
            </div>
          </div>
          <div className="eside">
            {!!checks.length && (
              <div className="epanel echeck" role="alert">
                <b>Check before sending</b>
                <ul>{checks.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            <div className="epanel escoreBox">
              <Score n={s.score} level={s.level} />
              <b>Search score</b>
              {s.tips.length ? (
                <ul>{s.tips.slice(0, 5).map((t) => <li key={t}>{t}</li>)}</ul>
              ) : (
                <p className="good">Nothing to fix</p>
              )}
            </div>
            <div className="epanel">
              <div className="erow2">
                {field("price", "Price", { inputMode: "decimal" })}
                {field("quantity", "Stock", { inputMode: "numeric" })}
              </div>
              {field("sku", "SKU")}
              <label className="efield">
                <span>Category</span>
                {options?.category?.length ? (
                  <CategorySelect list={options.category} value={r.d.category} disabled={!can} onChange={(e) => inline(r, "category", e.target.value)} />
                ) : (
                  <input disabled={!can} value={r.d.category || ""} placeholder="Category ID" onChange={(e) => inline(r, "category", e.target.value)} />
                )}
              </label>
              {field("colors", "Colours", { placeholder: "Gold, Silver" })}
              {field("sizes", "Sizes", { placeholder: "6, 7, 8" })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
export { suggestTags, ArrowRight };
