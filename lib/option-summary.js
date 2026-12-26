// Plain lines that say what is turned on for one product: options buyers can pick, stock and category.
import { rates } from "./pricing.js";
import { metals, stones } from "./pricing.js";
const list = (v) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean);
export function optionSummary(d, categories = []) {
  const out = [];
  const stock = Number(d.quantity) || 0;
  let combos = 1;
  if (d.chart && d.chart !== "auto") {
    combos = rates(d.chart).length;
    out.push({ ok: true, text: `Price preset: ${metals.length} metals × ${stones.length} stones = ${combos} options (${metals.join(", ")} · ${stones.join(", ")})` });
  } else if (d.chart === "auto") {
    out.push({ ok: false, text: "Price preset: waiting for the weight band (folder name or AI guess)" });
  } else {
    const sizes = list(d.sizes), colors = list(d.colors);
    if (sizes.length > 1) out.push({ ok: true, text: `${d.sizeLabel || "Size"}: ${sizes.length} options on (${sizes[0]} to ${sizes[sizes.length - 1]})` });
    if (colors.length > 1) out.push({ ok: true, text: `Metal colour: ${colors.length} options on (${colors.join(", ")})` });
    combos = (sizes.length > 1 ? sizes.length : 1) * (colors.length > 1 ? colors.length : 1);
    if (sizes.length <= 1 && colors.length <= 1) out.push({ ok: true, text: "One single option, no choices for the buyer" });
  }
  if (d.personalization) out.push({ ok: true, text: `Buyer types: "${d.personalization}"` });
  if (combos > 1 || stock) out.push({ ok: stock > 0, text: `${combos} ${combos === 1 ? "variation" : "variations"} · stock ${stock} each · ${combos * stock} units in total` });
  if (categories.length) {
    const c = categories.find((x) => x.id === d.category);
    out.push({ ok: !!c, text: c ? "Category: " + c.label.replace(/ · #\d+$/, "") : d.category ? "Category is not in your Etsy list, choose another" : "Category not chosen yet" });
  }
  return out;
}
