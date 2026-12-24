// Risk protector: wording that can get listings removed or a shop suspended.
const brands = /\b(tiffany|cartier|pandora|swarovski|bulgari|bvlgari|van cleef|chanel|gucci|louis vuitton|dior|hermes|rolex|disney|marvel|harry potter|lord of the rings|taylor swift|kardashian|meghan markle|kate middleton|princess diana)\b/i;
const claims = /\b(hand[\s-]?made|natural|genuine|certified|gia|igi|guaranteed?|100%|cheapest|best seller|bestselling)\b/i;
const aiTells = /\b(elevate|unleash|delve|tapestry|testament to|look no further|timeless elegance|stunning|in today's)\b/i;
// "lab grown diamond" and "diamond alternative" are honest terms
const honest = /\b(lab[\s-]*(grown|created|made)?[\s-]*diamonds?|diamond[\s-]*(alternative|simulant|look|like))\b/gi;
export const RULES =
  "Rule book (follow strictly): Write like a plain-spoken jeweller talking to one customer, with varied sentence length and no marketing filler. " +
  "Use only facts present in the seller data or visible in the photos; never invent weight, purity, stone quality, certificates or delivery times. " +
  "Never use the words handmade, natural, genuine, certified, guaranteed, best, 100%, or any brand, celebrity, film or trademarked name. " +
  "Say diamond only as lab grown diamond when the seller data says so; call moissanite and CZ by their own names. " +
  "Avoid clichés such as elevate, stunning, timeless elegance, look no further, unleash. " +
  "Title: main product keyword first, no repeated words, no ALL CAPS, no symbols. Tags: plain buyer phrases, no brands. " +
  "If a fact is unknown, leave it out rather than guess. " +
  "Description: two short paragraphs, 60 to 120 words in total. First: one or two plain sentences that start with the product itself in words a buyer would search (type, supplied material or stone, who or what occasion it suits), using the main keyword naturally twice in total and no adjectives-only openings. Second: visible design details such as shape, setting and finish. " +
  "Do not write weight, metal, stone or size lines, because the app adds a Product details list after your text. Never repeat the title word for word. " +
  "Title: under 140 characters, product type and strongest attribute first, readable, three to five keywords, no stuffing. " +
  "Tags: all 13, each two to three words and up to 20 characters, all different, mixing product type, style, material or stone, occasion and recipient such as gift for her; no single generic words, no brands, no unsupported material claims. ";
export function scan(d) {
  const text = { title: d.title, description: d.description, tags: d.tags };
  const out = [];
  for (const [field, value] of Object.entries(text)) {
    const v = String(value || "").replace(honest, " ");
    for (const [re, why] of [
      [brands, "brand or trademark name"],
      [claims, "claim Etsy or buyers may challenge"],
      [aiTells, "sounds like generic AI copy"],
      [/\bdiamonds?\b/i, "say 'lab grown diamond' or the real stone name"],
      [/\{[^}]*\}/, "unfilled placeholder"],
    ]) {
      const m = re.exec(v);
      if (m) out.push(`${field}: "${m[0]}" is risky (${why})`);
    }
  }
  return out;
}

// Details a buyer expects. When absent the product waits in review with a clear message.
export function missing(d) {
  if (d.type === "Digital") return [];
  const text = [d.description, d.facts, d.materials, d.colors].join("\n");
  const out = [];
  // with a price preset the weight band is already chosen and the facts say it varies by option
  if (!d.chart && !/\d+(\.\d+)?\s*(–|-|to)?\s*(\d+(\.\d+)?)?\s*(g|gm|gms|gram|grams)\b/i.test(text))
    out.push("Details missing: add the approx. weight in grams to Confirmed product facts");
  if (!d.chart && !d.materials && !/\b(silver|gold|platinum|brass|steel)\b/i.test(text))
    out.push("Details missing: add the metal to Materials or Confirmed product facts");
  return out;
}
