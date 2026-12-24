"use client";
import { useState } from "react";
import { Eye, Images, Sparkles, X } from "lucide-react";
import { split, renderDescription } from "../lib/batch.js";
import { seo, fillTags, suggestTags } from "../lib/seo.js";
import { scan } from "../lib/safety.js";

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

export default function Cards({ rows, selected, select, inline, editable, busy, show, working, summary }) {
  if (!rows.length) return null;
  return (
    <div className="cards">
      {rows.map((r) => {
        const text = renderDescription(r.d);
        const s = seo({ ...r.d, description: text }, r.keys.length);
        const can = editable(r) && !busy && !!r.keys.length;
        const title = r.d.title || "";
        const on = selected.includes(r._id);
        return (
          <article key={r._id} className="card" data-on={on}>
            <div className="cphoto">
              <label className="ccheck">
                <input
                  type="checkbox"
                  aria-label={"Select " + r.d.name}
                  checked={on}
                  onChange={(e) => select(e.target.checked ? [...selected, r._id] : selected.filter((id) => id !== r._id))}
                />
              </label>
              <button aria-label={"Preview " + r.d.name} onClick={() => show(r._id)}>
                {r.keys.length ? <img loading="lazy" src={photo(r.keys[0])} alt="" /> : <Images />}
                <Eye />
              </button>
              <small>{r.keys.length} {r.keys.length === 1 ? "photo" : "photos"}</small>
            </div>
            <div className="cbody">
              <header>
                <span className={"cstate " + (r.result.group === "Ready" || r.state !== "draft" ? "ok" : "warn")}>{summary(r)}</span>
                <h4>{r.d.name}</h4>
                <span className="cprice">{r.d.price ? "$" + r.d.price : ""}</span>
              </header>
              <label className="cfield">
                <span>
                  Title <small className={title.length >= 70 && title.length <= 140 ? "good" : ""}>{title.length} / 140</small>
                </span>
                <textarea rows={2} maxLength={140} disabled={!can} value={title} onChange={(e) => inline(r, "title", e.target.value)} />
              </label>
              <div className="cfield">
                <span>Tags</span>
                <Tags r={r} can={can} inline={inline} />
              </div>
              <details className="cdesc">
                <summary>Description · {text.length} characters</summary>
                <p>{text || "Not written yet. Choose Write text."}</p>
              </details>
              {(working(r) || r.message) && <small className="cnote">{working(r) ? r.message : r.result.reasons[0] || r.message}</small>}
            </div>
            <aside className="cseo">
              <Score n={s.score} level={s.level} />
              <p>Search score</p>
              {s.tips.length ? (
                <ul>
                  {s.tips.slice(0, 4).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              ) : (
                <p className="good">Nothing to fix</p>
              )}
            </aside>
          </article>
        );
      })}
    </div>
  );
}
export { suggestTags };
