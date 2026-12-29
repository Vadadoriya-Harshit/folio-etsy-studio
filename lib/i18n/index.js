// Screen translation. Only what is shown is translated: the data, the Etsy payloads and the
// server's own messages stay in English, so nothing that is saved or published changes.
import gu from "./gu.js";
import hi from "./hi.js";
import { rules } from "./rules.js";

export const LANGS = [
  { id: "en", short: "EN", name: "English" },
  { id: "gu", short: "ગુ", name: "ગુજરાતી" },
  { id: "hi", short: "हि", name: "हिन्दी" },
];
const books = { gu, hi };
const squash = (s) => s.replace(/\s+/g, " ").trim();
const NUM = /\d+(?:[.,]\d+)?/g;

function lookup(book, t) {
  if (book.words[t] != null) return book.words[t];
  // Numbers become slots: "Importing 27 of 47" is found as "Importing # of #". Fewer slots are tried
  // first, so "Title: use 70 to 140 characters (now #)" keeps its fixed 70 and 140.
  const found = [...t.matchAll(NUM)];
  if (!found.length || found.length > 8) return null;
  const masks = [];
  for (let m = 1; m < 1 << found.length; m++) masks.push(m);
  const bits = (m) => m.toString(2).replace(/0/g, "").length;
  masks.sort((x, y) => bits(x) - bits(y) || y - x);
  for (const mask of masks) {
    const use = found.filter((_, i) => mask & (1 << i));
    let key = "", at = 0;
    for (const m of use) (key += t.slice(at, m.index) + "#"), (at = m.index + m[0].length);
    key += t.slice(at);
    const hit = book.words[key];
    if (hit != null) {
      let i = 0;
      return hit.replace(/#(\d)?/g, (_, k) => use[k ? k - 1 : i++]?.[0] ?? "#");
    }
  }
  return null;
}

export function translate(text, lang) {
  const book = books[lang];
  if (!book || typeof text !== "string") return null;
  const t = squash(text);
  if (!t || !/[A-Za-z]{2}/.test(t)) return null;
  let out = lookup(book, t);
  if (out == null) {
    for (const rule of rules) {
      const m = rule.re.exec(t);
      if (!m) continue;
      const tpl = book.rules?.[rule.id];
      if (!tpl) continue;
      const one = (s) => lookup(book, squash(s)) ?? s;
      // several notes in one message are joined with "; "
      const part = (s) => (s == null ? "" : s.split("; ").map(one).join("; "));
      out = tpl.replace(/\$(\d)(t?)/g, (_, n, tr) => (tr ? part(m[n]) : m[n] ?? ""));
      break;
    }
  }
  if (out == null) return null;
  return text.match(/^\s*/)[0] + out + text.match(/\s*$/)[0];
}

// Used by the coverage test: which of these English strings still have no translation.
export function missing(strings, lang) {
  return strings.filter((s) => translate(s, lang) == null);
}
