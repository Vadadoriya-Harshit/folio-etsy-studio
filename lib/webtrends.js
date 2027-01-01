import { observeGemini } from "./gemini-meter.js";
import { shown } from "./errors.js";
const e = process.env;
export const REGIONS = { world: "Worldwide", india: "India", us: "United States", uk: "United Kingdom" };
const strip = (t) => String(t).replace(/^\s*```(?:json)?|```\s*$/g, "").trim();
// Asks Gemini to read current web sources (Google Search grounding) and name the jewellery styles people are buying now.
// It gives styles and reasons with sources, not sales counts: nobody publishes those.
export async function webTrends(region, fetcher = fetch, today = new Date()) {
  if (!REGIONS[region]) throw shown("Choose a listed region.");
  if (!e.GEMINI_API_KEY) throw shown("Add GEMINI_API_KEY to use web trends.");
  const prompt =
    `Today is ${today.toISOString().slice(0, 10)}. Using current web sources, list the 8 jewellery styles that shoppers are most actively buying and searching for right now in ${REGIONS[region]}. ` +
    "Cover rings, necklaces, earrings and bracelets. Use only what the sources say: do not invent sales numbers, prices or percentages. " +
    'Return ONLY a JSON object: {"items":[{"name":string,"type":"ring"|"necklace"|"earrings"|"bracelet"|"set"|"other","why":string (one sentence from the sources),"materials":string,"keywords":[up to 3 search phrases buyers use]}],"summary":string (two sentences)}.';
  const models = String(e.GEMINI_MODEL || "gemini-3.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
  let r;
  for (const model of models) {
    const started=Date.now();
    r = await fetcher("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": e.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
      signal: AbortSignal.timeout(60000),
    }).catch(() => null);
    observeGemini(model,r,started);
    if (r && (r.ok || ![404, 429, 500, 503].includes(r.status))) break;
  }
  if (!r) throw shown("Web trends unavailable. Try again later.");
  if (r.status === 429) throw shown("Gemini limit reached. Try again in a few minutes.");
  if ([400, 403].includes(r.status)) throw shown("This Gemini key or model cannot use Google Search. Check the plan and model.");
  if (!r.ok) throw shown("Web trends unavailable (HTTP " + r.status + ").");
  const body = await r.json();
  const cand = body.candidates?.[0];
  let json;
  try {
    json = JSON.parse(strip((cand?.content?.parts || []).map((p) => p.text || "").join("")));
  } catch {
    throw shown("The answer could not be read. Press Refresh to try again.");
  }
  const clip = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
  const items = (json.items || []).slice(0, 10).map((i) => ({
    name: clip(i.name, 80),
    type: ["ring", "necklace", "earrings", "bracelet", "set", "other"].includes(i.type) ? i.type : "other",
    why: clip(i.why, 240),
    materials: clip(i.materials, 120),
    keywords: (Array.isArray(i.keywords) ? i.keywords : []).slice(0, 3).map((k) => clip(k, 40)).filter(Boolean),
  })).filter((i) => i.name);
  const seen = new Set();
  const sources = (cand?.groundingMetadata?.groundingChunks || [])
    .map((c) => c.web).filter((w) => w?.uri && /^https?:\/\//.test(w.uri))
    .filter((w) => !seen.has(w.uri) && seen.add(w.uri))
    .slice(0, 10).map((w) => ({ url: w.uri, title: clip(w.title, 90) }));
  if (!items.length) throw shown("No trends came back. Press Refresh to try again.");
  return { region, label: REGIONS[region], at: Date.now(), summary: clip(json.summary, 400), items, sources };
}
