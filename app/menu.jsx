"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import "./menu.css";

// A button that opens a short list. Any button or link inside closes it, Esc and an outside click too.
export default function Menu({ label, icon, children, className = "", disabled, align = "left", title }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className={"fmenu " + className} ref={box} data-open={open}>
      <button type="button" className="fmenuBtn" aria-haspopup="menu" aria-expanded={open} disabled={disabled} title={title} onClick={() => setOpen(!open)}>
        {icon}{label}<ChevronDown className="fmenuArrow" />
      </button>
      {open && (
        <div className="fmenuList" role="menu" data-align={align} onClick={(e) => { if (e.target.closest("button:not(:disabled), a")) setOpen(false); }}>
          {children}
        </div>
      )}
    </div>
  );
}
