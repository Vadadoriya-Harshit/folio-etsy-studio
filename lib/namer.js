// Folder names for the app's own rules: type, stone and a weight band like "3-4gm" are read from the name later.
import { bands } from "./pricing.js";
export const STONES = ["", "Moissanite", "CZ", "Lab Grown"];
const clean = (v) => String(v || "").replace(/\s+/g, " ").trim();
// a folder name that Windows, macOS and ZIP files all accept
export const safeName = (v) =>
  clean(String(v || "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")).replace(/[. ]+$/, "").slice(0, 100) || "Product";
export function buildName({ kind, shape, style, band }, { stone = "", weight = true } = {}) {
  const piece = kind && kind !== "Other" ? kind : "Jewellery";
  const label = band && band !== "set" && bands[band] ? bands[band][0].replace(/\s*gm$/i, "").replace("–", "-").replace(/\s+/g, "") + "gm" : "";
  return safeName([shape, style, stone, piece, weight && piece !== "Ring Set" ? label : ""].filter(Boolean).join(" "));
}
// two folders with the same name get " 2", " 3" and so on, so nothing is overwritten
export function uniqueNames(names) {
  const seen = new Map();
  return names.map((n) => {
    const key = n.toLowerCase();
    const count = (seen.get(key) || 0) + 1;
    seen.set(key, count);
    return count === 1 ? n : safeName(n + " " + count);
  });
}
