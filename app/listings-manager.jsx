"use client";
import { useFull } from "./full";
import { useEffect, useMemo, useState } from "react";
import { Download, Printer, Search, X, ShieldCheck, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { downloadCsv, day, toTs } from "./csv";
import { riskFix } from "../lib/risk.js";
import { scan } from "../lib/safety.js";
import { grade } from "../lib/grade.js";

const STATUS = [["all", "All"], ["active", "Active"], ["draft", "Draft"], ["inactive", "Inactive"], ["expired", "Expired"], ["sold_out", "Sold out"]];
const tagList = (s) => [...new Set(String(s).split(",").map((t) => t.trim()).filter(Boolean))];

export function Editor({ item, api, onClose, onSaved }) {
  const [f, setF] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false),
    [note, say] = useState(""),
    [pics, setPics] = useState(null),
    [mine, setMine] = useState(false),
    [up, setUp] = useState(false),
    [picNote, picSay] = useState("");
  const photoCall = (files) => {
    const fd = new FormData();
    fd.set("id", item.id);
    if (files) {
      for (const f of files) fd.append("photo", f);
      if (mine) fd.set("mine", "yes");
    }
    return api("listingphotos", fd);
  };
  async function addPics(e) {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    setUp(true);
    picSay("");
    try {
      const r = await photoCall(files);
      setPics(r.photos || []);
      picSay(`${r.added} photo${r.added === 1 ? "" : "s"} added.` + (r.warnings.length ? " Check: " + r.warnings.join("; ") + "." : ""));
      onSaved(item.id, { photos: (r.photos || []).length });
    } catch (x) {
      picSay(x.message);
    }
    setUp(false);
  }
  useEffect(() => {
    photoCall().then((r) => setPics(r.photos || [])).catch((x) => picSay(x.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);
  useEffect(() => {
    api("manage", { op: "get", id: item.id }).then((x) => setF({ title: x.title, description: x.description, tags: x.tags.join(", "), state: x.state })).catch((e) => fail(e.message));
  }, [item.id, api]);
  const tags = f ? tagList(f.tags) : [];
  const risks = f ? scan({ title: f.title, description: f.description, tags: f.tags }) : [];
  const bad = f && (f.title.length < 5 || f.title.length > 140 || tags.length > 13 || tags.some((t) => t.length > 20) || f.description.length < 30);
  function fixRisks() {
    const r = riskFix({ title: f.title, description: f.description, tags });
    setF({ ...f, title: r.title, description: r.description, tags: r.tags.join(", ") });
    say(r.changes.length ? r.changes.join(". ") + "." : "Nothing to remove automatically.");
  }
  async function save() {
    const keep = risks.length && !window.confirm("Some wording is still risky:\n\n" + risks.join("\n") + "\n\nSave anyway?");
    if (keep) return;
    if (!window.confirm('This changes the LIVE Etsy listing "' + f.title.slice(0, 60) + '". Continue?')) return;
    wait(true);
    fail("");
    try {
      await api("manage", { op: "update", id: item.id, title: f.title, description: f.description, tags, confirm: true, override: risks.length > 0 });
      onSaved(item.id, { title: f.title, tags });
      onClose();
    } catch (e) {
      fail(e.message);
    }
    wait(false);
  }
  return (
    <div className="insDrawer" role="dialog" aria-modal="true" aria-label="Edit listing">
      <div className="insDrawerBody">
        <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!">
          <div><h3>Edit listing</h3><p>Changes go to your live Etsy listing after you confirm.</p></div>
          <button className="insIcon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {!f && !err && <p className="insNote">Loading from Etsy…</p>}
        {err && <p className="insNote bad" role="alert">{err}</p>}
        {f && (
          <>
            <label className="insField tw:grid! tw:gap-[5px]! tw:text-[13px]! tw:font-bold!">Title <small className={f.title.length > 140 ? "over" : ""}>{f.title.length}/140</small>
              <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            </label>
            <label className="insField tw:grid! tw:gap-[5px]! tw:text-[13px]! tw:font-bold!">Tags, separated by commas <small className={tags.length > 13 || tags.some((t) => t.length > 20) ? "over" : ""}>{tags.length}/13 · each up to 20 characters</small>
              <textarea rows={3} value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} />
            </label>
            <div className="ctagsRow tw:flex! tw:flex-wrap! tw:gap-1.5!">{tags.map((t) => <span key={t} className={t.length > 20 ? "over" : ""}>{t}</span>)}</div>
            <label className="insField tw:grid! tw:gap-[5px]! tw:text-[13px]! tw:font-bold!">Description <small>{f.description.length} characters</small>
              <textarea rows={10} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
            </label>
            <div className="insPhotos tw:grid! tw:grid-cols-1! tw:gap-2!">
              <div className="insPhotosHead"><b>Photos <small>{pics ? pics.length : "…"}/10</small></b></div>
              <div className="insThumbs tw:flex! tw:flex-wrap! tw:gap-1.5!">
                {(pics || []).map((p) => <img key={p.id} src={p.thumb} alt="" loading="lazy" />)}
                {pics && pics.length < 10 && (
                  <label className={"insAddPhoto" + (!mine || up ? " off" : "")} title={mine ? "Add photos" : "Tick the box below first"}>
                    {up ? "Uploading…" : "+ Add"}
                    <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={!mine || up} onChange={addPics} />
                  </label>
                )}
              </div>
              <label className="insCheck"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> These photos are mine, or I have permission to use them. They show the item I am selling.</label>
              <small className="insNote">Photos are saved without location or camera data. Use real photos of your own product, not photos taken from other shops or sites. Etsy allows 10 per listing, and a new photo is added at the end.</small>
              {picNote && <small className="insNote" role="status">{picNote}</small>}
            </div>
            {risks.length > 0 ? (
              <div className="insRisk" role="status">
                <b>Etsy risk check</b>
                <ul>{risks.slice(0, 6).map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
            ) : <p className="insOk"><ShieldCheck size={15} /> No risky wording found.</p>}
            {note && <p className="insNote">{note}</p>}
            <div className="insDrawerActions tw:flex! tw:flex-wrap! tw:gap-2!">
              <button onClick={fixRisks} disabled={busy}><ShieldCheck size={15} /> Fix risks</button>
              <button className="primary" onClick={save} disabled={busy || bad}>{busy ? "Saving…" : "Save to Etsy"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function Listings({ api, visible, currency }) {
  const fl = useFull();
  const [data, set] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false),
    [status, setStatus] = useState("all"),
    [q, setQ] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [sort, setSort] = useState("updated"),
    [open, setOpen] = useState(null);
  const load = () => {
    wait(true);
    fail("");
    api("manage", { op: "list", states: ["active", "draft", "inactive", "expired", "sold_out"] }).then(set).catch((e) => fail(e.message)).finally(() => wait(false));
  };
  useEffect(() => {
    if (visible && !data && !busy && !err) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const rows = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase(), a = toTs(from), b = toTs(to, true);
    return data.listings
      .map((l) => ({ ...l, g: grade({ title: l.title, description: "x".repeat(l.descLength), tags: l.tags, images: new Array(l.photos), views: l.views, num_favorers: l.favs, original_creation_timestamp: l.created, last_modified_timestamp: l.updated }) }))
      .filter((l) => (status === "all" || l.state === status) && (!s || l.title.toLowerCase().includes(s) || l.tags.some((t) => t.toLowerCase().includes(s))) && (!a || l.created >= a) && (!b || l.created <= b))
      .sort((x, y) => (sort === "views" ? y.views - x.views : sort === "favs" ? y.favs - x.favs : sort === "created" ? y.created - x.created : y.updated - x.updated));
  }, [data, status, q, from, to, sort]);
  const counts = useMemo(() => (data ? data.listings.reduce((a, l) => ((a[l.state] = (a[l.state] || 0) + 1), a), {}) : {}), [data]);
  const csv = () => downloadCsv("listings.csv", [["ID", "Status", "Title", "Tags", "Price", "Views", "Favourites", "Photos", "Created", "Updated", "URL"], ...rows.map((l) => [l.id, l.state, l.title, l.tags.join(", "), l.price + " " + l.currency, l.views, l.favs, l.photos, day(l.created), day(l.updated), l.url])]);
  const patch = (id, v) => set((d) => ({ ...d, listings: d.listings.map((l) => (l.id === id ? { ...l, ...v, ...(v.tags ? { tags: v.tags } : {}), updated: Math.floor(Date.now() / 1000) } : l)) }));
  return (
    <div className="insPane tw:grid! tw:content-start! tw:gap-4!">
      <div className="insBar noprint tw:flex! tw:flex-wrap! tw:items-center! tw:gap-2.5!">
        <div className="insToggles tw:inline-flex! tw:flex-wrap! tw:gap-1!"><div role="group" aria-label="Status">
          {STATUS.map(([k, t]) => <button key={k} aria-pressed={status === k} onClick={() => setStatus(k)}>{t}{k !== "all" && counts[k] ? " " + counts[k] : ""}</button>)}
        </div></div>
        <label className="insSearch"><Search size={15} /><input placeholder="Search title or tag" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label className="insDate">Created from <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="insDate">to <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {(status !== "all" || q || from || to || sort !== "updated") && (
          <button type="button" onClick={() => { setStatus("all"); setQ(""); setFrom(""); setTo(""); setSort("updated"); }}><X size={14} /> Clear filters</button>
        )}
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="updated">Recently edited</option><option value="created">Newest</option><option value="views">Most views</option><option value="favs">Most favourites</option>
        </select>
        <button onClick={csv} disabled={!rows.length}><Download size={15} /> CSV</button>
        <button onClick={() => window.print()} disabled={!rows.length}><Printer size={15} /> PDF</button>
      </div>
      {busy && !data && <p className="insNote" role="status">Reading your listings from Etsy…</p>}
      {err && <p className="insNote bad" role="alert">{err}</p>}
      {data?.partial && <p className="insNote">Some listing groups could not be read. Refresh to try again.</p>}
      {data && (
        <section className={"insCard printArea" + fl.cls}>
          <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>Listings</h3><p>{`${rows.length} of ${data.listings.length} shown`}</p></div>{fl.btn}</div>
          <div className="insRows">
            {rows.slice(0, 200).map((l) => (
              <article key={l.id} className="insRow insListRow">
                {l.thumb ? <img src={l.thumb} alt="" loading="lazy" /> : <span className="insNoImg" />}
                <div className="insRowMain"><b title={l.title}>{l.title}</b><small>{`${l.tags.length}/13 tags · ${l.photos} photos · created ${day(l.created)}`}</small>{l.g.issues[0] && <em>{l.g.issues[0].text}</em>}</div>
                <span className={"insState " + l.state}>{l.state.replace("_", " ")}</span>
                <div className="insNums"><b>{l.views}</b><small>views</small></div>
                <div className="insNums"><b>{l.favs}</b><small>favourites</small></div>
                <div className={"insScore " + (l.g.score >= 80 ? "ok" : l.g.score >= 60 ? "mid" : "low")} title="Checklist score"><b>{l.g.score}</b></div>
                <div className="insActions noprint tw:flex! tw:flex-wrap! tw:items-center! tw:gap-2!">
                  <button className="insIcon" aria-label={"Edit " + l.title} onClick={() => setOpen(l)}><Pencil size={15} /></button>
                  {l.state === "draft" && (
                    <button
                      className="insIcon"
                      aria-label={"Delete draft " + l.title}
                      title="Delete this draft from Etsy"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm("Delete this draft from Etsy?\n\n" + l.title + "\n\nThis cannot be undone. Live listings are never deleted here.")) return;
                        wait(true);
                        fail("");
                        api("manage", { op: "delete", id: l.id, confirm: true })
                          .then(() => set((d) => ({ ...d, listings: d.listings.filter((x) => x.id !== l.id) })))
                          .catch((e) => fail(e.message))
                          .finally(() => wait(false));
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                  {l.url && <a href={l.url} target="_blank" rel="noreferrer" aria-label="Open on Etsy"><ExternalLink size={15} /></a>}
                </div>
              </article>
            ))}
            {!rows.length && <p className="insNote">Nothing matches these filters.</p>}
          </div>
        </section>
      )}
      {open && <Editor item={open} api={api} onClose={() => setOpen(null)} onSaved={patch} />}
    </div>
  );
}
