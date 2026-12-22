// Tag ideas from public active Etsy listings. Etsy does not expose other shops' sales,
// so listings are weighted by favourites.
const risky = /diamond|natural|genuine|certified|solid gold|tiffany|cartier|pandora|swarovski|bulgari|disney|van cleef/i;
export const keywords = (name) =>
  name.replace(/\d+[\s_-]*\d*[\s_-]*g(m|rams?)?\b/gi, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function rankTags(listings, own = "") {
  const score = new Map();
  for (const l of listings)
    for (const raw of l.tags || []) {
      const t = raw.trim().toLowerCase();
      if (t.length <= 20 && !risky.test(t))
        score.set(t, (score.get(t) || 0) + 1 + Math.log1p(l.num_favorers || 0));
    }
  const top = [...score].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  const mine = own.split(",").map((t) => t.trim()).filter(Boolean);
  // keep up to 6 of the seller's tags, fill the rest from the market
  const all = [...mine.slice(0, 6), ...top, ...mine.slice(6)];
  const seen = new Set();
  return all
    .filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
    .slice(0, 13)
    .join(", ");
}
