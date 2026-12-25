import { scan } from "./safety.js";

// Words Etsy or buyers may challenge. Removed or softened, never invented.
const swaps = [
  [/\bhand[\s-]?made\b\s*/gi, ""],
  [/\b(100%|guaranteed?|certified|genuine|natural)\s*/gi, ""],
  [/\b(best[\s-]?seller|bestselling|cheapest)\b\s*/gi, ""],
];
const tidy = (s) => s.replace(/\s{2,}/g, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/^[\s,.-]+|[\s,-]+$/g, "");
export function riskFix(d) {
  const changes = [];
  const fix = (field, v) => {
    let out = String(v || "");
    for (const [re, to] of swaps) out = out.replace(re, to);
    out = tidy(out);
    if (out !== String(v || "")) changes.push(field + ": risky wording removed");
    return out;
  };
  const title = fix("title", d.title),
    description = fix("description", d.description);
  const keep = (d.tags || []).filter((t) => t.length <= 20 && !scan({ tags: t }).length);
  if (keep.length !== (d.tags || []).length) changes.push(`tags: ${(d.tags || []).length - keep.length} risky or too long tag removed`);
  const out = { title, description, tags: keep };
  return { ...out, changes, remaining: scan({ title, description, tags: keep.join(", ") }) };
}

