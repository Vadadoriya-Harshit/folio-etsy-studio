"use client";
import { useEffect, useState } from "react";
import { RefreshCw, ExternalLink, Eye, Heart, Flame } from "lucide-react";

const TOPICS = [["engagement ring", "Engagement rings"], ["moissanite ring", "Moissanite rings"], ["wedding band", "Wedding bands"], ["stackable ring", "Stackable rings"], ["promise ring", "Promise rings"], ["couple rings", "Couple rings"], ["pendant necklace", "Pendants"], ["earrings", "Earrings"], ["bracelet", "Bracelets"]];
const money = (v, c) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency: c || "USD" }).format(v); } catch { return v + " " + c; } };

export default function Trending({ api, visible }) {
  const [topic, setTopic] = useState("engagement ring"),
    [cache, setCache] = useState({}),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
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
    <div className="insights">
      <div className="insTop">
        <div><h2>Trending jewellery</h2><p>New Etsy listings that are gaining favourites and views the fastest</p></div>
        <button className="insRefresh" onClick={() => load(topic, true)} disabled={busy}><RefreshCw size={16} className={busy ? "spin" : ""} /> {busy ? "Loading" : "Refresh"}</button>
      </div>
      <div className="insToggles"><div role="group" aria-label="Category">
        {TOPICS.map(([k, t]) => <button key={k} aria-pressed={topic === k} onClick={() => setTopic(k)}>{t}</button>)}
      </div></div>
      {err && <p className="insNote bad" role="alert">{err}</p>}
      {busy && !data && <div className="insSkel" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} style={{ height: 200 }} />)}</div>}
      {data && (
        <>
          {data.tags.length > 0 && (
            <section className="insCard">
              <div className="insHead"><div><h3>Tags used by rising listings</h3><p>Ideas for your own tags. Use only the ones that truly describe your product.</p></div></div>
              <div className="ctagsRow">{data.tags.slice(0, 20).map((t) => <span key={t}>{t}</span>)}</div>
            </section>
          )}
          <div className="trGrid">
            {data.items.map((i, n) => (
              <a key={i.id} className="trCard" href={i.url} target="_blank" rel="noreferrer">
                <span className="trRank">{n < 3 ? <Flame size={13} /> : null}{n + 1}</span>
                {i.thumb ? <img src={i.thumb} alt="" loading="lazy" /> : <span className="insNoImg trNoImg" />}
                <b title={i.title}>{i.title}</b>
                <div className="trMeta"><span><Eye size={13} />{i.views}</span><span><Heart size={13} />{i.favs}</span><span>{i.ageDays}d old</span><span className="trPrice">{money(i.price, i.currency)}</span></div>
                <small><ExternalLink size={12} /> View on Etsy · {i.perDay} points per day</small>
              </a>
            ))}
          </div>
          {!data.items.length && <p className="insNote">No recent listings found for this category.</p>}
          <p className="insFoot">
            Read from Etsy's public listing data, newest listings ranked by (favourites × 3 + views) per day, kept for at most one hour. Etsy does not share other shops' sales, so this shows interest, not sales. Use it to learn styles and words. Do not copy another seller's photos, titles or designs.
          </p>
        </>
      )}
    </div>
  );
}
