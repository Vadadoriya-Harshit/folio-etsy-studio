"use client";
import { useRef } from "react";
import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import css from "./photo-actions.module.css";

export default function PhotoActions({ row, index, change, disabled, addOnly = false }) {
  const input = useRef(null);
  const target = useRef(null);
  if (!change || row.etsyId || !["draft","approved","failed"].includes(row.state)) return null;
  const key = row.keys[index];
  const choose = (k) => {
    target.current = k;
    input.current.click();
  };
  return <div className={css.actions}>
    <input hidden type="file" ref={input} accept="image/jpeg,image/png,image/webp,.jfif"
      onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) change(row, target.current ? "replace" : "add", target.current, file);
      }}/>
    {addOnly && <button type="button" disabled={disabled || row.keys.length >= 10} onClick={() => choose(null)}>
      <ImagePlus size={15}/> Add photo · {row.keys.length}/10
    </button>}
    {!addOnly && key && <>
      <button type="button" disabled={disabled} title="Replace photo" aria-label={"Replace photo " + (index+1)} onClick={() => choose(key)}>
        <RefreshCw size={14}/> Replace
      </button>
      <button type="button" className={css.remove} disabled={disabled || row.keys.length === 1}
        title={row.keys.length === 1 ? "Replace the last photo" : "Remove photo"} aria-label={"Remove photo " + (index+1)}
        onClick={() => {
          if (window.confirm("Remove photo " + (index+1) + " from " + row.d.name + "? This clears any approval.")) change(row, "remove", key);
        }}><Trash2 size={14}/></button>
    </>}
  </div>;
}
