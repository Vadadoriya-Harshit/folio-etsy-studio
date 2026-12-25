import { apiHeader } from "./etsy-app.js";
import { sales } from "./sales.js";
import { orders } from "./orders.js";

const DAY = 86400;
const money = (p) => (p && p.divisor ? p.amount / p.divisor : 0);

// One listing: score out of 100 from the checklist, plus plain-language issues.
// This is a checklist of common Etsy seller advice, not Etsy's ranking.
export function grade(l, now = Date.now() / 1000) {
  const issues = [];
  const add = (key, lost, text) => issues.push({ key, lost, text });
  const photos = l.images?.length ?? 0,
    tags = l.tags?.length ?? 0,
    title = (l.title || "").length,
    desc = (l.description || "").length;
  if (photos < 3) add("photos", 25, `Only ${photos} photo${photos === 1 ? "" : "s"}. Add at least 5, ideally 8 or more`);
  else if (photos < 8) add("photos", 10, `${photos} photos. Add more angles, size and wearing shots (8+ is strong)`);
  if (tags < 13) add("tags", Math.round(((13 - tags) * 20) / 13), `${tags} of 13 tags used. Fill every tag with a phrase buyers type`);
  if (title < 70) add("title", 12, `Title is ${title} characters. Use 70 to 140 with real search words`);
  if (desc < 300) add("description", 12, `Description is ${desc} characters. Add materials, size, care and shipping details`);
  const age = (now - (l.original_creation_timestamp || l.created_timestamp || now)) / DAY;
  const stale = (now - (l.last_modified_timestamp || l.created_timestamp || now)) / DAY;
  if (stale > 180) add("stale", 5, `Not edited for ${Math.floor(stale / 30)} months. Refresh the photos or tags`);
  const views = l.views ?? 0,
    favs = l.num_favorers ?? 0;
  const signals = [];
  if (age >= 21 && views < 20) signals.push({ key: "unseen", text: `Only ${views} views in ${Math.floor(age)} days. Buyers are not finding it: improve title and tags` });
  if (views >= 40 && favs === 0) signals.push({ key: "nofav", text: `${views} views but no favourites. Check the first photo and the price` });
  const score = Math.max(0, 100 - issues.reduce((a, i) => a + i.lost, 0));
  return { score, issues, signals, age: Math.floor(age) };
}

const LABEL = {
  photos: "Add more photos",
  tags: "Fill all 13 tags",
  title: "Lengthen short titles",
  description: "Write fuller descriptions",
  stale: "Refresh old listings",
  unseen: "Get found: listings with very few views",
  nofav: "Convert viewers: views but no favourites",
};
const HOW = {
  photos: "Etsy shows up to 10 photos. Use a clean first photo, then angles, a hand or model shot, size scale and packaging.",
  tags: "Each tag can be up to 20 characters. Use long phrases such as 'moissanite engagement ring', not single words.",
  title: "Start with what the item is, then material, stone, style and occasion. Avoid repeating the same word.",
  description: "Lead with the product, then materials, size options, care, production time and shipping.",
  stale: "A new first photo or one improved tag is enough. Edit a few each week.",
  unseen: "Compare the title and tags with what shoppers search. Try different words, not the same ones again.",
  nofav: "Shoppers look but do not save it. Test a brighter first photo, a clearer price, or more reviews and trust details.",
};

export function analyse(listings, now = Date.now() / 1000) {
  const rows = listings.map((l) => {
    const g = grade(l, now);
    const views = l.views ?? 0,
      favs = l.num_favorers ?? 0;
    const img = l.images?.[0];
    return {
      id: String(l.listing_id),
      title: l.title || "",
      url: l.url || "",
      thumb: img?.url_75x75 || img?.url_170x135 || "",
      price: money(l.price),
      currency: l.price?.currency_code || "",
      views,
      favs,
      favRate: views ? Math.round((favs / views) * 1000) / 10 : 0,
      photos: l.images?.length ?? 0,
      tags: l.tags?.length ?? 0,
      score: g.score,
      issues: g.issues,
      signals: g.signals,
      age: g.age,
    };
  });
  const counts = {};
  for (const r of rows) {
    for (const i of r.issues) (counts[i.key] ??= { key: i.key, lost: i.lost, ids: [] }).ids.push(r.id);
    for (const s of r.signals) (counts[s.key] ??= { key: s.key, lost: 15, ids: [] }).ids.push(r.id);
  }
  const total = rows.length || 1;
  const suggestions = Object.values(counts)
    .map((c) => ({
      key: c.key,
      title: LABEL[c.key],
      how: HOW[c.key],
      count: c.ids.length,
      ids: c.ids,
      priority: (c.ids.length / total >= 0.4 && c.lost >= 10) || c.lost >= 20 ? "high" : c.ids.length / total >= 0.15 ? "medium" : "low",
      weight: c.ids.length * c.lost,
    }))
    .sort((a, b) => b.weight - a.weight);
  const band = (min, max) => rows.filter((r) => r.score >= min && r.score <= max).length;
  return {
    totals: {
      listings: rows.length,
      views: rows.reduce((a, r) => a + r.views, 0),
      favs: rows.reduce((a, r) => a + r.favs, 0),
      score: rows.length ? Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length) : 0,
      complete: rows.filter((r) => !r.issues.length).length,
      needWork: rows.filter((r) => r.issues.length).length,
    },
    bands: { strong: band(80, 100), fair: band(60, 79), weak: band(0, 59) },
    suggestions,
    rows,
  };
}

async function listings(access, account, app) {
  const out = [];
  const signal = AbortSignal.timeout(24000);
  for (let offset = 0; offset < 500; offset += 100) {
    const r = await fetch(
      `https://api.etsy.com/v3/application/shops/${account.id}/listings?state=active&limit=100&offset=${offset}&includes=Images`,
      { headers: { "x-api-key": apiHeader(app), authorization: "Bearer " + access }, signal, cache: "no-store", redirect: "error" },
    ).catch(() => null);
    if ([401, 403].includes(r?.status)) throw Error("Reconnect Etsy and allow access to listings.");
    if (!r?.ok) throw Error("Etsy listings unavailable. Try again.");
    const page = await r.json();
    if (!Array.isArray(page.results)) throw Error("Etsy listing data unavailable.");
    out.push(...page.results);
    if (page.results.length < 100 || out.length >= page.count) break;
  }
  return out;
}

// Each part fails on its own, so one missing permission does not blank the dashboard.
export async function insights(access, account, app) {
  const [l, s, o] = await Promise.allSettled([
    listings(access, account, app),
    sales(access, account, app),
    orders(access, account, app, { op: "list" }),
  ]);
  if (l.status === "rejected" && s.status === "rejected") throw l.reason;
  const pending = o.status === "fulfilled" ? o.value.orders : null;
  return {
    at: Date.now(),
    currency: account.currency,
    listings: l.status === "fulfilled" ? analyse(l.value) : { error: l.reason.message },
    sales: s.status === "fulfilled" ? s.value : { error: s.reason.message },
    pending: pending && {
      count: pending.length,
      more: !!o.value.more,
      nextShipBy: pending.flatMap((x) => x.items.map((t) => t.shipBy)).filter(Boolean).sort()[0] || "",
    },
    pendingError: o.status === "rejected" ? o.reason.message : "",
  };
}
