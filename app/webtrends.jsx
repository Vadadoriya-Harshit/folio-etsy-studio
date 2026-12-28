"use client";
import { CardsSkeleton } from "./skeleton";
import { useEffect, useState } from "react";
import { RefreshCw, ExternalLink, Globe2, Gem } from "lucide-react";

const REGIONS = [["world", "Worldwide"], ["india", "India"], ["us", "United States"], ["uk", "United Kingdom"]];
const ICON = { ring: "Ring", necklace: "Necklace", earrings: "Earrings", bracelet: "Bracelet", set: "Set", other: "Style" };

export default function WebTrends({ api, visible }) {
  const [region, setRegion] = useState("world"),
    [cache, setCache] = useState({}),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
  const data = cache[region];
  const load = (refresh) => {
    if (cache[region] && !refresh) return;
    wait(true);
    fail("");
    api("webtrends", { region, refresh: !!refresh }).then((x) => setCache((c) => ({ ...c, [region]: x }))).catch((e) => fail(e.message)).finally(() => wait(false));
  };
  useEffect(() => {
    if (visible) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, region]);
  return (
    <div className="insPane tw:grid! tw:content-start! tw:gap-4!">
      <div className="insTop">
        <div><h2>Trending on the internet</h2><p>Jewellery styles shoppers are buying and searching for right now, read from current web sources</p></div>
        <button className="insRefresh" onClick={() => load(true)} disabled={busy}><RefreshCw size={16} className={busy ? "spin" : ""} /> {busy ? "Reading the web" : "Refresh"}</button>
      </div>
      <div className="insToggles tw:inline-flex! tw:flex-wrap! tw:gap-1!"><div role="group" aria-label="Region">
        {REGIONS.map(([k, t]) => <button key={k} aria-pressed={region === k} onClick={() => setRegion(k)}>{t}</button>)}
      </div></div>
      {err && <p className="insNote bad" role="alert">{err}</p>}
      {busy && !data && <CardsSkeleton ratio="3 / 2" />}
      {data && (
        <>
          {data.summary && <section className="insCard"><p className="wtSummary"><Globe2 size={16} /> {data.summary}</p></section>}
          <div className="wtGrid">
            {data.items.map((i, n) => (
              <article key={i.name} className="insCard wtCard" style={{ animationDelay: n * 40 + "ms" }}>
                <div className="wtHead"><span className="wtIcon"><Gem size={16} /></span><span className="insState">{ICON[i.type]}</span><span className="wtNum">{n + 1}</span></div>
                <h3>{i.name}</h3>
                <p>{i.why}</p>
                {i.materials && <small><b>Materials:</b> {i.materials}</small>}
                <div className="ctagsRow tw:flex! tw:flex-wrap! tw:gap-1.5!">{i.keywords.map((k) => <span key={k}>{k}</span>)}</div>
              </article>
            ))}
          </div>
          {data.sources?.length > 0 && (
            <section className="insCard">
              <div className="insHead tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2!"><div><h3>Sources</h3><p>Web pages this summary was based on</p></div></div>
              <ul className="wtSources">{data.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer noopener">{s.title || s.url} <ExternalLink size={12} /></a></li>)}</ul>
            </section>
          )}
          <p className="insFoot">
            Written by Gemini from Google Search results on {new Date(data.at).toLocaleDateString("en-GB")}{data.cached ? " (saved for today)" : ""}. It names popular styles and why, not sales counts, because nobody publishes sales of every jewellery seller. Check a style against Etsy search and your own costs before making it.
          </p>
        </>
      )}
    </div>
  );
}
