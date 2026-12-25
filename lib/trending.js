import { apiHeader } from "./etsy-app.js";
import { rankTags } from "./market.js";

// Etsy has no "best sellers today" endpoint, and scraping Etsy is not allowed.
// This reads public active listings through the official API and ranks new ones
// by favourites and views per day. Results are kept for at most one hour.
export const TOPICS = {
  "engagement ring": "Engagement rings",
  "moissanite ring": "Moissanite rings",
  "wedding band": "Wedding bands",
  "stackable ring": "Stackable rings",
  "promise ring": "Promise rings",
  "couple rings": "Couple rings",
  "pendant necklace": "Pendants",
  "earrings": "Earrings",
  "bracelet": "Bracelets",
};
const cache = new Map();
export const momentum = (l, now = Date.now() / 1000) => {
  const age = Math.max(3, (now - (l.original_creation_timestamp || l.created_timestamp || now)) / 86400);
  return ((l.num_favorers || 0) * 3 + (l.views || 0)) / age;
};
export function shape(results, now = Date.now() / 1000) {
  const fresh = results.filter((l) => now - (l.original_creation_timestamp || l.created_timestamp || 0) < 120 * 86400);
  const top = fresh
    .map((l) => ({ l, m: momentum(l, now) }))
    .sort((a, b) => b.m - a.m)
    .slice(0, 24)
    .map(({ l, m }) => ({
      id: String(l.listing_id),
      title: l.title || "",
      url: l.url || "",
      thumb: l.images?.[0]?.url_570xN || l.images?.[0]?.url_170x135 || "",
      images: (l.images || []).slice(0, 6).map((i) => i.url_570xN || i.url_170x135).filter(Boolean),
      tags: (l.tags || []).slice(0, 13),
      about: String(l.description || "").replace(/\s+/g, " ").slice(0, 320),
      price: l.price?.divisor ? l.price.amount / l.price.divisor : 0,
      currency: l.price?.currency_code || "",
      views: l.views ?? 0,
      favs: l.num_favorers ?? 0,
      ageDays: Math.floor((now - (l.original_creation_timestamp || l.created_timestamp || now)) / 86400),
      perDay: Math.round(m * 10) / 10,
    }));
  const tags = rankTags(fresh, "").split(", ").filter(Boolean);
  return { items: top, tags, scanned: results.length };
}
export async function trending(app, topic, fetcher = fetch) {
  if (!TOPICS[topic]) throw Error("Choose a listed category.");
  const hit = cache.get(topic);
  if (hit && Date.now() - hit.at < 3600_000) return hit.value;
  const r = await fetcher(
    "https://api.etsy.com/v3/application/listings/active?limit=100&sort_on=created&sort_order=desc&includes=Images&keywords=" + encodeURIComponent(topic),
    { headers: { "x-api-key": apiHeader(app) }, signal: AbortSignal.timeout(20000), cache: "no-store", redirect: "error" },
  ).catch(() => null);
  if (!r?.ok) throw Error("Etsy search unavailable (" + (r?.status || "network") + "). Try again later.");
  const json = await r.json();
  const value = { topic, label: TOPICS[topic], at: Date.now(), ...shape(json.results || []) };
  cache.set(topic, { at: Date.now(), value });
  return value;
}
