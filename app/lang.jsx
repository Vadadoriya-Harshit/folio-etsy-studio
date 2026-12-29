"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { LANGS, translate } from "../lib/i18n";

const KEY = "folio-lang";
const EVENT = "folio-lang";
const skip = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE", "NOSCRIPT", "SVG"]);
const attrs = ["placeholder", "title", "aria-label", "alt"];

export function getLang() {
  try {
    const v = localStorage.getItem(KEY);
    return LANGS.some((l) => l.id === v) ? v : "en";
  } catch {
    return "en";
  }
}
export function setLang(id) {
  try {
    localStorage.setItem(KEY, id);
    document.cookie = "folio_lang=" + id + ";path=/;max-age=31536000;samesite=lax";
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}
export function useLang() {
  const [lang, set] = useState("en");
  useEffect(() => {
    const read = () => set(getLang());
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);
  return lang;
}

const texts = new WeakMap(); // text node -> { orig, shown }
const attrsOf = new WeakMap(); // element -> { name: { orig, shown } }

function langFor(node, global) {
  const el = node.nodeType === 1 ? node : node.parentElement;
  const own = el?.closest?.("[data-lang]")?.getAttribute("data-lang");
  return own || global;
}
const blocked = (el) => !el || skip.has(el.tagName?.toUpperCase()) || el.isContentEditable || !!el.closest?.("[data-notranslate]");

function doText(node, global) {
  const el = node.parentElement;
  if (blocked(el)) return;
  const lang = langFor(node, global);
  const cur = node.data;
  let rec = texts.get(node);
  if (!rec || cur !== rec.shown) rec = { orig: cur, shown: cur }; // React wrote new text: it is the new original
  const next = lang === "en" ? rec.orig : translate(rec.orig, lang) ?? rec.orig;
  if (next !== cur) node.data = next;
  texts.set(node, { orig: rec.orig, shown: next });
}
function doAttrs(el, global) {
  if (!el || skip.has(el.tagName?.toUpperCase()) && el.tagName !== "TEXTAREA" || el.closest?.("[data-notranslate]")) return;
  const lang = langFor(el, global);
  let rec = attrsOf.get(el);
  if (!rec) attrsOf.set(el, (rec = {}));
  for (const name of attrs) {
    if (!el.hasAttribute(name)) continue;
    const cur = el.getAttribute(name);
    let r = rec[name];
    if (!r || cur !== r.shown) r = { orig: cur, shown: cur };
    const next = lang === "en" ? r.orig : translate(r.orig, lang) ?? r.orig;
    if (next !== cur) el.setAttribute(name, next);
    rec[name] = { orig: r.orig, shown: next };
  }
}
function walk(root, global) {
  if (root.nodeType === 3) return doText(root, global);
  if (root.nodeType !== 1) return;
  if (skip.has(root.tagName?.toUpperCase()) && root.tagName.toUpperCase() !== "TEXTAREA") return;
  if (root.closest?.("[data-notranslate]")) return;
  doAttrs(root, global);
  if (blocked(root)) return;
  for (let n = root.firstChild; n; n = n.nextSibling) walk(n, global);
}

// Mounted once in the layout. Translates the whole page and keeps it translated as the app changes.
export default function LangRoot() {
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.lang = lang;
    walk(document.body, lang);
    let queue = new Set(), frame = 0;
    const flush = () => {
      frame = 0;
      const work = [...queue];
      queue = new Set();
      for (const n of work) if (n.isConnected) walk(n, lang);
    };
    const watch = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "childList") m.addedNodes.forEach((n) => queue.add(n));
        else queue.add(m.type === "attributes" && m.attributeName === "data-lang" ? m.target : m.target);
      }
      if (!frame) frame = requestAnimationFrame(flush);
    });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: [...attrs, "data-lang"] });
    return () => {
      watch.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [lang]);
  return null;
}

// Dropdown in the app bar that switches the whole app.
export function LangSwitch() {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => !box.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => (document.removeEventListener("mousedown", away), document.removeEventListener("keydown", key));
  }, [open]);
  const current = LANGS.find((l) => l.id === lang) || LANGS[0];
  return (
    <div className="langMenu" ref={box} data-notranslate>
      <button type="button" className="langBtn" aria-haspopup="listbox" aria-expanded={open} aria-label="Language" onClick={() => setOpen(!open)}>
        <Globe size={16} />
        <span>{current.name}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <ul className="langList" role="listbox" aria-label="Language">
          {LANGS.map((l) => (
            <li key={l.id} role="option" aria-selected={lang === l.id}>
              <button type="button" className={lang === l.id ? "on" : ""} onClick={() => (setLang(l.id), setOpen(false))}>
                <span>{l.name}</span>
                {lang === l.id && <Check size={15} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Wraps a list of warnings so the seller can flip just that list between languages,
// for example to show an English reason to a helper while the app stays in Gujarati.
export function LangPanel({ children, className }) {
  const app = useLang();
  const [own, setOwn] = useState("");
  const shown = own || app;
  return (
    <div className={className} data-lang={own || undefined}>
      <div className="langPanelBar" data-notranslate>
        {LANGS.map((l) => (
          <button key={l.id} type="button" className={shown === l.id ? "on" : ""} aria-pressed={shown === l.id} onClick={() => setOwn(l.id === app ? "" : l.id)} title={l.name}>
            {l.short}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
