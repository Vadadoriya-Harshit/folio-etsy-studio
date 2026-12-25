"use client";
import { useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

// Gives a card or panel a full screen view. Esc or the same button goes back.
export function useFull() {
  const [on, set] = useState(false);
  useEffect(() => {
    if (!on) return;
    const key = (e) => e.key === "Escape" && set(false);
    window.addEventListener("keydown", key);
    document.body.classList.add("hasFull");
    return () => {
      window.removeEventListener("keydown", key);
      document.body.classList.remove("hasFull");
    };
  }, [on]);
  return {
    on,
    cls: on ? " isFull" : "",
    btn: (
      <button type="button" className="fullBtn noprint" onClick={() => set(!on)} aria-pressed={on} aria-label={on ? "Back to normal size" : "Full screen"} title={on ? "Back (Esc)" : "Full screen"}>
        {on ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
      </button>
    ),
  };
}
