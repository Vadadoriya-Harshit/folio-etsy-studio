"use client";
import { CardsSkeleton } from "./skeleton";
import { useEffect, useState } from "react";
import { RefreshCw, Eye, Heart, Flame, X } from "lucide-react";

const TOPICS = [["engagement ring", "Engagement rings"], ["moissanite ring", "Moissanite rings"], ["wedding band", "Wedding bands"], ["stackable ring", "Stackable rings"], ["promise ring", "Promise rings"], ["couple rings", "Couple rings"], ["pendant necklace", "Pendants"], ["earrings", "Earrings"], ["bracelet", "Bracelets"]];
const money = (v, c) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency: c || "USD" }).format(v); } catch { return v + " " + c; } };

function Detail({ item, rank, onClose }) {
  const [pic, setPic] = useState(0);
  useEffect(() => {
    const key = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const imgs = item.images?.length ? item.images : item.thumb ? [item.thumb] : [];
  return (
    <div className="insDrawer trModal" role="dialog" aria-modal="true" aria-label={item.title} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="trDetail">
        <button className="insIcon trClose" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <div className="trGallery">
          {imgs[pic] ? <img className="trBig" src={imgs[pic]} alt="" /> : <span className="insNoImg trBig" />}
          {imgs.length > 1 && <div className="trThumbs tw:flex! tw:flex-wrap! tw:gap-2!">{imgs.map((u, i) => <button key={u} aria-label={"Photo " + (i + 1)} aria-pressed={i === pic} onClick={() => setPic(i)}><img src={u} alt="" /></button>)}</div>}
        </div>
        <div className="trInfo">
          <span className="trRankPill"><Flame size={13} /> #{rank} trending now</span>
          <h3>{item.title}</h3>
          <p className="trPriceBig">{money(item.price, item.currency)}</p>
          <div className="trStats tw:grid! tw:grid-cols-4! tw:gap-2!">
            <div><b>{item.views}</b><small>views</small></div>
            <div><b>{item.favs}</b><small>favourites</small></div>
            <div><b>{item.ageDays}d</b><small>listed</small></div>
            <div><b>{item.perDay}</b><small>points / day</small></div>
          </div>
          {item.tags?.length > 0 && <><b className="trLabel">Tags</b><div className="ctagsRow tw:flex! tw:flex-wrap! tw:gap-1.5!">{item.tags.map((t) => <span key={t}>{t}</span>)}</div></>}
          {item.about && <><b className="trLabel">About</b><p className="trAbout">{item.about}{item.about.length >= 320 ? "…" : ""}</p></>}
          <p className="insNote">For learning only. Photos, titles and designs belong to their sellers, so do not copy them.</p>
        </div>
      </div>
    </div>
  );
}

export default function Trending({ api, visible }) {
  const [topic, setTopic] = useState("engagement ring"),
    [cache, setCache] = useState({}),
    [err, fail] = useState(""),
    [busy, wait] = useState(false),
    [open, setOpen] = useState(null);
  const data = cache[topic];
  const load = (t = topic, force) => {
    if (cache[t] && !force) return;
    wait(true);
    fail("");
    api("trending", { topic: t }).then((x) => setCache((c) => ({ ...c, [t]: x }))).catch((e) => fail(e.message)).finally(() => wait(false));
  };
  useEffect(() => {
    if (visible) load(topic);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, topic]);
  return (
    <div className="insPane tw:grid! tw:content-start! tw:gap-4!">
      <div className="insTop">
        <div><h2>Trending jewellery</h2><p>New Etsy listings that are gaining favourites and views the fastest</p></div>
        <button className="insRefresh" onClick={() => load(topic, true)} disabled={busy}><RefreshCw size={16} className={busy ? "spin" : ""} /> {busy ? "Loading" : "Refresh"}</button>
      </div>
      <div className="insToggles tw:inline-flex! tw:flex-wrap! tw:gap-1!"><div role="group" aria-label="Category">
        {TOPICS.map(([k, t]) => <button key={k} aria-pressed={topic === k} onClick={() => setTopic(k)}>{t}</button>)}
      </div></div>
      {err && <p className="insNote bad" role="alert">{err}</p>}
      {busy && !data && <CardsSkeleton />}
      {data && (
        <>
          {data.tags.length > 0 && (
            <section className="insCard">
              <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>Tags used by rising listings</h3><p>Ideas for your own tags. Use only the ones that truly describe your product.</p></div></div>
              <div className="ctagsRow tw:flex! tw:flex-wrap! tw:gap-1.5!">{data.tags.slice(0, 20).map((t) => <span key={t}>{t}</span>)}</div>
            </section>
          )}
          <div className="trGrid tw:grid! tw:grid-cols-[repeat(auto-fill,minmax(190px,1fr))]! tw:gap-3.5!">
            {data.items.map((i, n) => (
              <button key={i.id} className="trCard" onClick={() => setOpen({ item: i, rank: n + 1 })} style={{ animationDelay: Math.min(n, 12) * 35 + "ms" }}>
                <span className="trRank">{n < 3 ? <Flame size={13} /> : null}{n + 1}</span>
                {i.thumb ? <img src={i.thumb} alt="" loading="lazy" /> : <span className="insNoImg trNoImg" />}
                <b title={i.title}>{i.title}</b>
                <div className="trMeta tw:flex! tw:flex-wrap! tw:gap-x-2.5! tw:gap-y-1!"><span><Eye size={13} />{i.views}</span><span><Heart size={13} />{i.favs}</span><span>{i.ageDays}d old</span><span className="trPrice">{money(i.price, i.currency)}</span></div>
              </button>
            ))}
          </div>
          {!data.items.length && <p className="insNote">No recent listings found for this category.</p>}
          <p className="insFoot">
            Read from Etsy's public listing data, newest listings ranked by (favourites × 3 + views) per day, kept for at most one hour. Etsy does not share other shops' sales, so this shows interest, not sales. Do not copy another seller's photos, titles or designs.
          </p>
        </>
      )}
      {open && <Detail item={open.item} rank={open.rank} onClose={() => setOpen(null)} />}
    </div>
  );
}
