"use client";
import { ShieldAlert } from "lucide-react";
import { LangPanel } from "./lang";

// Loud on purpose: a copied photo can get a shop suspended, so this never hides in a small line.
export default function RiskAlert({ row }) {
  const brands = String(row.photoBrand || "").split(",").map((v) => v.trim()).filter(Boolean);
  const flags = row.photoFlags || [];
  if (!brands.length && !flags.length && !row.photoNotice) return null;
  if (row.photoOk)
    return (
      <p className="riskDone" role="status">
        You confirmed these photos are yours{brands.length ? " (flagged: " + brands.join(", ") + ")" : ""}.
      </p>
    );
  return (
    <div className="riskAlert" role="alert">
      <ShieldAlert className="riskIcon" aria-hidden="true" />
      <div className="riskBody">
        <LangPanel>
        <b>Copy risk: do not list these photos until you have checked them</b>
        {!!brands.length && (
          <p className="riskBrands">Brand, shop or logo seen: {brands.map((b) => <mark key={b}>{b}</mark>)}</p>
        )}
        <details>
          <summary>{"What was found (" + (flags.length + (row.photoNotice ? 1 : 0)) + ")"}</summary>
          <ul>
            {row.photoNotice && <li>Seen on the photo: {row.photoNotice}</li>}
            {flags.map((f) => <li key={f}>{f}</li>)}
          </ul>
        </details>
        </LangPanel>
        <p className="riskLinks">
          <a href="https://lens.google.com/" target="_blank" rel="noopener noreferrer">Search on Google</a>
          <a href="https://tineye.com/" target="_blank" rel="noopener noreferrer">Search on TinEye</a>
          <small>Drop your photo there. Nothing is uploaded from this app.</small>
        </p>
      </div>
    </div>
  );
}
