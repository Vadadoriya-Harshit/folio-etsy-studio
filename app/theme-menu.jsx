"use client";
import { useEffect, useRef, useState } from "react";
import { Palette, Check } from "lucide-react";

const MODES = [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]];
const ACCENTS = [
  ["violet", "Violet", "#4f3596"],
  ["emerald", "Emerald", "#17695a"],
  ["ocean", "Ocean", "#1d57b8"],
  ["rose", "Rose", "#a3294f"],
  ["amber", "Amber", "#8a5a0b"],
  ["slate", "Slate", "#2f3a4a"],
];
const read = (k, ok, fallback) => {
  try {
    const v = localStorage.getItem(k);
    return ok.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
};
const save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

export default function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("auto");
  const [accent, setAccent] = useState("violet");
  const box = useRef(null);
  useEffect(() => {
    setMode(read("folio-theme", MODES.map((m) => m[0]), "auto"));
    setAccent(read("folio-accent", ACCENTS.map((a) => a[0]), "violet"));
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = mode; }, [mode]);
  useEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);
  useEffect(() => {
    if (!open) return;
    const away = (e) => !box.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="themeMenu" ref={box}>
      <button type="button" className="themeBtn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Theme and colours" title="Theme and colours">
        <Palette size={18} />
      </button>
      {open && (
        <div className="themePop" role="dialog" aria-label="Theme">
          <b>Appearance</b>
          <div className="themeModes" role="group" aria-label="Light or dark">
            {MODES.map(([k, t]) => (
              <button key={k} type="button" aria-pressed={mode === k} onClick={() => { setMode(k); save("folio-theme", k); }}>{t}</button>
            ))}
          </div>
          <b>Colour</b>
          <div className="themeSwatches" role="group" aria-label="Accent colour">
            {ACCENTS.map(([k, t, c]) => (
              <button key={k} type="button" className="themeSw" style={{ "--sw": c }} aria-pressed={accent === k} aria-label={t} title={t} onClick={() => { setAccent(k); save("folio-accent", k); }}>
                {accent === k && <Check size={14} />}
              </button>
            ))}
          </div>
          <small>Saved on this device.</small>
        </div>
      )}
    </div>
  );
}
