import { z } from "zod";

// Workshop stages. "Shipped" is not here: Etsy says when an order has shipped.
export const STAGES = [
  ["new", "New"],
  ["casting", "Casting"],
  ["setting", "Stone setting"],
  ["polish", "Polish"],
  ["qc", "Quality check"],
  ["packed", "Packed"],
];
const keys = STAGES.map(([k]) => k);
export const stageLabel = (k) => STAGES.find(([x]) => x === k)?.[1] || "New";
export const nextStage = (k, step = 1) => keys[Math.min(keys.length - 1, Math.max(0, keys.indexOf(k) + step))] || "new";

// "Metal: 14K Gold, Ring size: 7" becomes [["Metal","14K Gold"],["Ring size","7"]]
export const chips = (text) =>
  String(text || "").split(/,\s*(?=[^:,]+:)/).map((p) => p.split(/:\s*/)).filter((p) => p.length >= 2 && p[1]).map((p) => [p[0].trim(), p.slice(1).join(": ").trim()]);

const plain = (v) => String(v ?? "").replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim();
export const daysLeft = (iso, now = Date.now()) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : Math.ceil((t - now) / 86400000);
};
export const dueOf = (o) => o.items.map((t) => t.shipBy).filter(Boolean).sort()[0] || "";
export const tone = (o, now = Date.now()) => {
  const d = daysLeft(dueOf(o), now);
  return d === null ? "" : d < 0 ? "late" : d <= 2 ? "soon" : "";
};

// What the workshop needs: what to make, in which size and metal, by when. No buyer name or address.
export function jobText(o, { stage = "new", note = "", buyerNote = true, now = Date.now() } = {}) {
  const due = dueOf(o);
  const left = daysLeft(due, now);
  const lines = [`*JOB CARD · Order #${o.id}*`];
  if (due) lines.push(`Due: ${due}${left === null ? "" : left < 0 ? " (LATE)" : left === 0 ? " (today)" : ` (${left} day${left === 1 ? "" : "s"})`}`);
  lines.push("Stage: " + stageLabel(stage));
  o.items.forEach((t, i) => {
    lines.push(`${i + 1}. ${t.quantity} × ${plain(t.title)}`);
    const sub = [plain(t.options), t.sku && "SKU " + plain(t.sku)].filter(Boolean).join(" · ");
    if (sub) lines.push("   " + sub);
  });
  if (buyerNote && o.note) lines.push("Buyer note: " + plain(o.note));
  if (note) lines.push("Workshop note: " + plain(note));
  return lines.join("\n");
}

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// One page per order, ready for the printer.
export function jobHtml(list, stages = {}, now = Date.now()) {
  const pages = list.map((o) => {
    const s = stages[o.id] || {};
    const due = dueOf(o);
    return `<section><h1>Job card · Order #${esc(o.id)}</h1>
<p class="due">${due ? "Due " + esc(due) : "No ship date"} · Stage: ${esc(stageLabel(s.stage))}</p>
${o.items.map((t) => `<div class="item"><b>${esc(t.quantity)} × ${esc(t.title)}</b><br>${esc(t.options)}${t.sku ? "<br>SKU " + esc(t.sku) : ""}</div>`).join("")}
${o.note ? `<p><b>Buyer note:</b> ${esc(o.note)}</p>` : ""}
${s.note ? `<p><b>Workshop note:</b> ${esc(s.note)}</p>` : ""}
<table><tr>${STAGES.slice(1).map(([, l]) => `<td>${esc(l)}<br><br>☐</td>`).join("")}</tr></table></section>`;
  });
  return `<!doctype html><meta charset="utf-8"><title>Job cards</title><style>
body{font:15px/1.4 system-ui,sans-serif;margin:0}section{padding:28px;page-break-after:always}h1{font-size:22px;margin:0 0 4px}
.due{color:#444;margin:0 0 16px}.item{border:1px solid #999;border-radius:8px;padding:12px;margin:10px 0;font-size:17px}
table{width:100%;border-collapse:collapse;margin-top:22px}td{border:1px solid #999;padding:10px;font-size:13px;width:20%}
</style>${pages.join("")}`;
}

const ids = z.array(z.string().regex(/^\d{1,20}$/)).min(1).max(500);
const set = z.object({
  id: z.string().regex(/^\d{1,20}$/),
  stage: z.enum(keys).optional(),
  note: z.string().trim().max(300).optional(),
});
// Stores only the order number, the stage and the workshop's own note. Buyer data stays with Etsy.
export async function production(db, owner, shop, body) {
  const c = db.collection("production");
  const scope = { owner, shop: String(shop) };
  if (body.op === "get") {
    const list = ids.parse(body.ids);
    const found = await c.find({ ...scope, order: { $in: list } }).toArray();
    return { stages: Object.fromEntries(found.map((d) => [d.order, { stage: d.stage, note: d.note || "", updated: d.updated }])) };
  }
  if (body.op === "set") {
    const s = set.parse(body);
    const patch = { updated: Date.now(), ...(s.stage ? { stage: s.stage } : {}), ...(s.note !== undefined ? { note: s.note } : {}) };
    await c.updateOne(
      { _id: `${owner}:${scope.shop}:${s.id}` },
      { $set: { ...scope, order: s.id, ...patch }, ...(s.stage ? {} : { $setOnInsert: { stage: "new" } }) },
      { upsert: true },
    );
    return { ok: true, id: s.id, ...patch };
  }
  throw Error("Unknown production action.");
}
