"use client";
import { useState } from "react";
import Trending from "./trending";
import WebTrends from "./webtrends";

export default function Trends({ api, visible }) {
  const [tab, setTab] = useState("etsy");
  return (
    <div className="insights">
      <div className="insTabs noprint" role="tablist">
        {[["etsy", "Trending on Etsy"], ["web", "Trending on the internet"]].map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      <div hidden={tab !== "etsy"}><Trending api={api} visible={visible && tab === "etsy"} /></div>
      <div hidden={tab !== "web"}><WebTrends api={api} visible={visible && tab === "web"} /></div>
    </div>
  );
}
