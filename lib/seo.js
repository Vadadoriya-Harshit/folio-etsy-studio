// Search guide for a listing. It follows Etsy's published basics (title, 13 tags, first lines of the
// description, photos, category) and cannot promise any ranking.
import { scan } from "./safety.js";
import { materialsOf } from "./batch.js";

const types = [
  ["earrings", /ear[\s_-]?rings?|studs?\b|hoops?\b/i],
  ["necklace", /pendants?|necklaces?/i],
  ["bracelet", /bracelets?/i],
  ["ring", /\brings?\b/i],
];
const occasion = /\b(gift|anniversary|birthday|bridal|wedding|engagement|promise|christmas|valentine|mother|bride|her|him|women|men)\b/i;
const list = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);

export const mainType = (d) => {
  const text = (d.name || "") + " " + (d.title || "");
  return types.find(([, re]) => re.test(text))?.[0] || "";
};

export function suggestTags(d) {
  const type = mainType(d);
  const text = [d.name, d.materials, d.title].join(" ");
  const all = !!d.chart;
  const stones = [
    (all || /moissanite/i.test(text)) && "moissanite",
    (all || /\bcz\b|cubic zirconia/i.test(text)) && "cz",
    (all || /lab[\s-]*(grown|created)/i.test(text)) && "lab grown",
  ].filter(Boolean);
  const metals = [
    (all || /silver/i.test(text)) && "silver",
    (all || /gold|10k|14k|18k/i.test(text)) && "gold",
  ].filter(Boolean);
  const set = /ring[\s_-]*set/i.test(text);
  const pool = [];
  const per = {
    ring: ["promise ring", "stackable ring", "dainty ring", "minimalist ring", "ring for women", "wedding band"],
    earrings: ["stud earrings", "dainty earrings", "minimalist earrings", "everyday earrings", "earrings for women"],
    necklace: ["pendant necklace", "dainty necklace", "layering necklace", "minimalist necklace", "necklace for women"],
    bracelet: ["dainty bracelet", "stackable bracelet", "minimalist bracelet", "bracelet for women"],
  }[type] || ["dainty jewelry", "minimalist jewelry", "jewelry for women"];
  const noun = type || "jewelry";
  // words from this listing's own name (shape, style, stone cut) make its tags different from its neighbours'
  const own = [...new Set((String(d.name || "") + " " + String(d.title || "")).toLowerCase().match(/\b(round|oval|pear|emerald|princess|cushion|heart|marquise|halo|cluster|solitaire|eternity|floral|flower|stud|hoop|drop|huggie|tennis|infinity|vintage|twisted|pave|bezel|trilogy|three stone|leaf|butterfly|star|moon|initial|bar|chain|charm|statement|dainty)\b/g) || [])].slice(0, 4);
  if (set) pool.push("ring set", "bridal ring set", "wedding ring set");
  for (const w of own) pool.push(w + " " + noun);
  for (const w of own.slice(0, 2)) for (const s of stones.slice(0, 1)) pool.push(w + " " + s + " " + noun);
  for (const s of stones) pool.push(s + " " + noun);
  for (const m of metals) pool.push(m + " " + noun);
  if (type === "ring" && (all || /engagement|bridal/i.test(text))) pool.push("engagement ring");
  const spin = [...String(d.name || "")].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rotate = (xs) => xs.map((_, i) => xs[(i + spin) % xs.length]);
  pool.push(...rotate(per), ...rotate(["gift for her", "anniversary gift", "birthday gift", "jewelry gift", "gift for wife", "gift for girlfriend"]));
  const seen = new Set(), out = [];
  for (const t of pool) {
    const k = t.toLowerCase();
    if (t.length <= 20 && !seen.has(k) && !scan({ tags: t }).length) {
      seen.add(k);
      out.push(t);
    }
  }
  return out;
}
// keeps the seller's own tags first, then fills up to 13
export function fillTags(d) {
  const mine = list(d.tags).filter((t) => t.length <= 20);
  const seen = new Set(), out = [];
  for (const t of [...mine, ...suggestTags(d)]) {
    const k = t.toLowerCase();
    if (!seen.has(k) && out.length < 13) { seen.add(k); out.push(t); }
  }
  return out.join(", ");
}

export function seo(d, photos = 0) {
  const tips = [];
  let score = 0, max = 0;
  const type = mainType(d);
  const title = String(d.title || "");
  const words = title.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const tags = list(d.tags);
  const text = String(d.description || "") + " " + String(d.facts || "");
  const add = (pts, ok, partial, tip) => { max += pts; if (ok) score += pts; else if (partial) { score += partial; tips.push(tip); } else tips.push(tip); };

  add(15, title.length >= 70 && title.length <= 140, title.length >= 40 ? 8 : 0,
    "Title: use 70 to 140 characters (now " + title.length + ")");
  add(10, !type || title.toLowerCase().slice(0, 55).includes(type === "earrings" ? "earring" : type), 0,
    "Title: start with what it is, like " + type);
  add(5, !words.some((w) => w.length > 2 && words.filter((x) => x === w).length > 2), 0, "Title: a word repeats too often");

  add(15, tags.length === 13, tags.length >= 10 ? 9 : tags.length >= 5 ? 4 : 0, "Tags: use all 13 (now " + tags.length + ")");
  add(8, tags.filter((t) => /\s/.test(t)).length >= 8, tags.filter((t) => /\s/.test(t)).length >= 4 ? 4 : 0, "Tags: use phrases of two or three words");
  add(4, tags.every((t) => t.length <= 20) && new Set(tags.map((t) => t.toLowerCase())).size === tags.length, 0, "Tags: each must be different and up to 20 characters");
  add(5, tags.some((t) => occasion.test(t)), 0, "Tags: add a gift or occasion tag, like gift for her");
  add(3, !type || tags.some((t) => t.toLowerCase().includes(type === "earrings" ? "earring" : type)), 0, "Tags: add one with the word " + type);

  const stop = new Set(["for", "her", "him", "the", "and", "with", "gift"]);
  const inTitle = tags.filter((t) => t.toLowerCase().split(" ").some((w) => w.length > 2 && !stop.has(w) && words.includes(w))).length;
  add(6, tags.length < 5 || inTitle >= Math.ceil(tags.length / 2), 0, "Title: use words from your tags so searches match it");

  add(8, text.length >= 200, text.length >= 100 ? 4 : 0, "Description: add more detail (200 characters or more)");
  const lead = String(d.description || "").slice(0, 160).toLowerCase();
  add(6, !type || lead.includes(type === "earrings" ? "earring" : type), 0, "Description: say what it is in the first line");
  add(6, /(silver|gold|moissanite|cz|zirconia|lab)/i.test(text), 0, "Description: mention the metal or stone");

  add(10, photos >= 5, photos >= 3 ? 6 : photos >= 1 ? 3 : 0, "Photos: use 5 or more (now " + photos + ")");
  add(5, !!d.category && materialsOf(d).length > 0, 0, "Choose the category and materials");

  // the checks add up to more than 100 points, so scale them: one missing photo must not still show 100
  score = Math.max(0, Math.min(100, Math.round((score / (max || 1)) * 100)));
  return { score, level: score >= 80 ? "Strong" : score >= 60 ? "Good" : "Weak", tips };
}

// One-click repair: cuts an over-long title at a word, removes risky or too long tags, fills up to 13.
export function autofix(d) {
  const patch = {};
  const title = String(d.title || "");
  if (title.length > 140) patch.title = title.slice(0, 140).replace(/\s+\S*$/, "").replace(/[,\s-]+$/, "");
  const kept = list(d.tags).filter((t) => t.length <= 20 && !scan({ tags: t }).length);
  const tags = fillTags({ ...d, tags: kept.join(", ") });
  if (tags !== String(d.tags || "")) patch.tags = tags;
  return patch;
}

// Checks across the whole batch: Etsy dislikes near-identical listings.
export function batchChecks(r, rows) {
  const out = [];
  const norm = (t) => String(t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const mine = new Set(list(r.d.tags).map(norm));
  for (const x of rows) {
    if (x._id === r._id) continue;
    if (norm(x.d.title) && norm(x.d.title) === norm(r.d.title)) out.push("Same title as " + x.d.name + ". Etsy may treat it as duplicate content");
    const shared = list(x.d.tags).map(norm).filter((t) => mine.has(t)).length;
    if (mine.size >= 10 && shared >= 12) out.push("Tags almost the same as " + x.d.name + ". Change a few so the listings do not compete");
  }
  if (!(Number(r.d.price) > 0)) out.push("Price is missing");
  return [...new Set(out)].slice(0, 3);
}
