// Order sharing helpers: search, filters and WhatsApp-ready reports. Pure functions, used by the Orders page.
export const digits = (v) => String(v || "").replace(/\D/g, "");
const day = (ts) => (ts ? new Date(ts * 1000).toISOString().slice(0, 10) : "");
export const countryOf = (o) => {
  const lines = String(o.address || "").split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length > 1 ? lines[lines.length - 1] : "";
};
export const stateOf = (o) => (o.canceled ? "canceled" : o.shipped ? "shipped" : "open");

// "ring sku:R12 country:canada buyer:anna" : words must all match, key:value limits one field
export function matches(o, query) {
  const fields = {
    order: o.id,
    id: o.id,
    buyer: o.buyer,
    name: o.buyer,
    country: countryOf(o),
    address: o.address,
    item: o.items.map((t) => t.title).join(" "),
    sku: o.items.map((t) => t.sku).join(" "),
    option: o.items.map((t) => t.options).join(" "),
    note: o.note,
    total: o.total,
    date: day(o.created),
  };
  const all = Object.values(fields).join(" \n ").toLowerCase();
  return String(query || "").toLowerCase().split(/\s+/).filter(Boolean).every((w) => {
    const m = /^([a-z]+):(.+)$/.exec(w);
    return m && fields[m[1]] !== undefined ? String(fields[m[1]] ?? "").toLowerCase().includes(m[2]) : all.includes(w);
  });
}

export function filterOrders(list, f = {}) {
  const now = Date.now() / 1000;
  return list
    .filter((o) => !f.status || f.status === "all" || stateOf(o) === f.status)
    .filter((o) => !f.country || countryOf(o) === f.country)
    .filter((o) => !f.shipDays || o.items.some((t) => t.shipBy && Date.parse(t.shipBy) / 1000 <= now + f.shipDays * 86400))
    .filter((o) => !f.minTotal || parseFloat(o.total) >= f.minTotal)
    .filter((o) => matches(o, f.q))
    .sort((a, b) => {
      const by = f.sort || "new";
      if (by === "old") return (a.created || 0) - (b.created || 0);
      if (by === "ship") return (a.items[0]?.shipBy || "9").localeCompare(b.items[0]?.shipBy || "9");
      if (by === "total") return parseFloat(b.total) - parseFloat(a.total);
      return (b.created || 0) - (a.created || 0);
    });
}

// WhatsApp bold is *text*; stars inside user text would break it, so they are removed.
const plain = (v) => String(v ?? "").replace(/[*_~`]/g, "").trim();
export function orderBlock(o, opt = {}) {
  const lines = [`*Order #${o.id}*${o.created ? " · " + day(o.created) : ""}${o.canceled ? " · CANCELED" : o.shipped ? " · shipped" : ""}`];
  if (opt.buyer !== false && o.buyer) lines.push("Buyer: " + plain(o.buyer));
  o.items.forEach((t, i) => {
    lines.push(`${i + 1}. ${t.quantity} × ${plain(t.title)}`);
    const sub = [t.sku && "SKU " + plain(t.sku), plain(t.options)].filter(Boolean).join(" · ");
    if (sub) lines.push("   " + sub);
    if (t.shipBy) lines.push("   Ship by " + t.shipBy);
  });
  if (opt.total !== false && o.total) lines.push("Total: " + o.total);
  if (opt.note !== false && o.note) lines.push("Note: " + plain(o.note));
  if (opt.address && o.address) lines.push("Ship to:\n" + plain(o.address));
  return lines.join("\n");
}

// One message can hold only so much in a wa.me link, so long reports are cut between orders into numbered parts.
export function buildReport(list, opt = {}, maxChars = 1200, when = new Date()) {
  const units = list.reduce((n, o) => n + o.items.reduce((s, t) => s + (Number(t.quantity) || 1), 0), 0);
  const head = `*${opt.title || "Etsy orders"}* · ${when.toISOString().slice(0, 10)}\n${list.length} orders · ${units} items`;
  const blocks = list.map((o) => orderBlock(o, opt));
  const parts = [];
  let cur = head;
  for (const b of blocks) {
    const piece = b.length > maxChars ? b.slice(0, maxChars - 1) + "…" : b;
    if (cur && (cur + "\n\n" + piece).length > maxChars) {
      parts.push(cur);
      cur = piece;
    } else cur = cur ? cur + "\n\n" + piece : piece;
  }
  if (cur) parts.push(cur);
  return parts.length > 1 ? parts.map((p, i) => `(${i + 1}/${parts.length})\n${p}`) : parts;
}
export const waLink = (number, text) =>
  "https://wa.me/" + (digits(number) ? digits(number) : "") + "?text=" + encodeURIComponent(text);
