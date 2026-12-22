"use client";
import { useEffect, useState } from "react";
const modes = ["auto", "light", "dark"];
export default function ThemeToggle() {
  const [mode, setMode] = useState("auto");
  const apply = (m) => {
    setMode(m);
    document.documentElement.dataset.theme = m;
  };
  useEffect(() => {
    try {
      const m = localStorage.getItem("folio-theme");
      if (modes.includes(m)) apply(m);
    } catch {}
  }, []);
  return (
    <button
      className="themeToggle"
      onClick={() => {
        const next = modes[(modes.indexOf(mode) + 1) % 3];
        apply(next);
        try {
          localStorage.setItem("folio-theme", next);
        } catch {}
      }}
    >
      Theme: {mode}
    </button>
  );
}
