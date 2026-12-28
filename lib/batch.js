import { clean } from "./clean.js";
import { z } from "zod";
import { fields } from "./model.js";
import { variants, combinations } from "./jewellery.js";
import { scan, missing } from "./safety.js";
import { metals, stones, rates } from "./pricing.js";

export const defaults = {
  type: "Physical",
  category: "",
  template: "{description}",
  shipping: "",
  processing: "",
  price: "",
  chart: "",
  quantity: "1",
  materials: "",
  colors: "",
  sizes: "",
  sizeLabel: "Size",
  personalization: "",
  attributes: "",
  maker: "i_did",
  made: "made_to_order",
  facts: "",
};
export const empty = {
  ...defaults,
  name: "",
  title: "",
  description: "",
  sku: "",
  tags: "",
  alt: "",
};
export const columns = Object.keys(empty);
export const settings = z
  .object(
    Object.fromEntries(
      columns.map((k) => [
        k,
        k === "chart" ? z.string().max(500).default("") : z
          .string()
          .transform(clean)
          .pipe(z.string().max(
            { description: 9000, template: 2000, facts: 2000, alt: 5500 }[k] ||
              500,
          )),
      ]),
    ),
  )
  .strict();
export const presets = {
  Jewelry: { sizeLabel: "Ring size", template: "{description}\n\n{materials}" },
  Apparel: { sizeLabel: "Size", template: "{description}\n\n{facts}" },
  "Personalized gifts": {
    personalization: "Enter your personalization",
    template: "{description}\n\n{facts}",
  },
  "Home decor": { sizeLabel: "Dimensions" },
  "Digital products": {
    type: "Digital",
    template:
      "{description}\n\nDigital PDF download. No physical item will be shipped.",
  },
  "Art and accessories": { sizeLabel: "Print size" },
};
export const split = (s) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
// Materials the seller typed, or else worked out from the price preset or the metal colours
// that are switched on, so the same fact never has to be entered twice.
export function materialsOf(d) {
  const typed = split(d.materials || "");
  if (typed.length) return typed;
  const out = [];
  if (d.chart) out.push("Silver", "Gold", "Cubic zirconia", "Moissanite", "Lab grown diamond");
  else {
    if (/gold/i.test(d.colors || "")) out.push("Gold");
    if (/silver/i.test(d.colors || "")) out.push("Silver");
  }
  return out;
}
export const renderDescription = (d) =>
  d.template
    .replace(
      /\{(name|description|facts|materials|attributes|title)\}/g,
      (_, k) => (k === "materials" ? materialsOf(d).join(", ") : d[k]),
    )
    .trim();
export const editable = (r) =>
  ["draft", "approved", "failed"].includes(r.state);
export function makeListing(d, shop) {
  // Etsy needs 2 to 30 different values for an option. One value is not a choice, so it
  // stays as plain product text, repeats are removed, and the two labels never match.
  const once = (list) => [...new Map(list.map((v) => [v.toLowerCase(), v])).values()];
  const sizeName = /^colou?r$/i.test(d.sizeLabel.trim()) ? "Size" : d.sizeLabel.trim() || "Size";
  const axes = [
    { name: sizeName, values: once(split(d.sizes)) },
    { name: "Color", values: once(split(d.colors)) },
  ].filter((a) => a.values.length > 1);
  let matrix = {};
  if (d.chart) {
    if (axes.length) throw Error("Price preset already uses both option slots");
    const price = rates(d.chart);
    matrix = variants({
      kind: "Ring",
      axes: [
        { name: "Metal", values: metals },
        { name: "Stone", values: stones },
      ],
      rows: price.map((p, i) => ({
        sku: d.sku + "-" + (i + 1),
        stock: Number(d.quantity),
        price: p,
      })),
    });
  } else if (axes.length) {
    if (axes.some((a) => a.values.length > 30)) throw Error("Too many options");
    matrix = variants({
      kind: "Other jewellery",
      axes,
      rows: combinations(axes).map((_, i) => ({
        sku: d.sku + "-" + (i + 1),
        stock: Number(d.quantity),
        price: Number(d.price),
      })),
    });
  }
  return {
    title: d.title.trim(),
    description: renderDescription(d),
    tags: split(d.tags),
    price: Number(d.price),
    quantity: Number(d.quantity),
    taxonomy_id: Number(d.category),
    who_made: d.maker,
    when_made: d.made,
    ...matrix,
    sku: d.sku,
    materials: materialsOf(d),
    alts: d.alt.split("\n"),
    personalization: d.personalization,
    digital: d.type === "Digital",
    shop: { ...shop, shipping: d.shipping, processing: d.processing },
  };
}
// reasons a seller may accept at their own risk
export const SOFT = /is risky \(sounds like generic AI copy\)|^Details missing: add the metal/;
export function review(row, options, live = false) {
  const d = row.d,
    reasons = [],
    digital = d.type === "Digital",
    tags = split(d.tags),
    description = renderDescription(d);
  const check = (ok, reason) => {
    if (!ok) reasons.push(reason);
  };
  check(row.keys.length, "Missing images");
  check(d.name.trim(), "Missing product name");
  check(
    d.title.trim().length >= 12 && d.title.length <= 140,
    "Use a descriptive title (12–140 characters)",
  );
  check(
    description.length >= 50 &&
      description.length <= 10000 &&
      !/\{\w+\}/.test(description),
    "Check description or template (50–10,000 characters)",
  );
  check(
    tags.length >= 3 &&
      tags.length <= 13 &&
      tags.every((t) => t.length <= 20) &&
      new Set(tags.map((t) => t.toLowerCase())).size === tags.length,
    "Use 3–13 unique tags, up to 20 characters each",
  );
  check(["Physical", "Digital"].includes(d.type), "Unsupported product type");
  check(fields.shape.price.safeParse(Number(d.price)).success, "Check price");
  check(
    fields.shape.quantity.safeParse(Number(d.quantity)).success,
    "Check stock (1–999 per option)",
  );
  check(/^[\w.-]{1,28}$/.test(d.sku), "Use a unique SKU up to 28 characters");
  check(
    fields.shape.who_made.safeParse(d.maker).success &&
      ["made_to_order", "2020_2026", "2010_2019"].includes(d.made),
    "Confirm maker and production date",
  );
  for (const k of [
    "category",
    ...(!digital && live ? ["shipping", "processing"] : []),
  ]) {
    check(
      /^[1-9]\d*$/.test(d[k]) &&
        Number.isSafeInteger(+d[k]) &&
        ((!live && !options?.[k]?.length) ||
          options?.[k]?.some((o) => o.id === d[k])),
      "Select a valid " + k,
    );
  }
  check(!digital || !!row.file, "Digital products require a PDF");
  check(
    !digital || !(d.sizes || d.colors || d.personalization),
    "Digital items cannot use these physical options",
  );
  check(
    !d.personalization || /^[\p{L}\p{N}].{0,44}$/u.test(d.personalization),
    "Check personalization prompt (45 characters max)",
  );
  check(
    materialsOf(d).length <= 13 &&
      materialsOf(d).every((x) => x.length <= 45),
    "Check materials",
  );
  check(
    d.alt.split("\n").length <= row.keys.length &&
      d.alt.split("\n").every((t) => t.length <= 500),
    "Use one alt text per image, up to 500 characters",
  );
  check(
    !d.attributes ||
      (d.attributes
        .split("\n")
        .every((v) =>
          /^(Style|Pattern|Shape|Occasion|Color|Finish): .+/i.test(v),
        ) &&
        d.template.includes("{attributes}")),
    "Attributes need supported labels and {attributes} in the description",
  );
  check(d.chart !== "auto", "Choose a price preset (folder name has no weight)");
  check(!d.chart || !(d.sizes || d.colors), "Price preset: clear sizes and colors");
  reasons.push(...scan(d), ...missing(d));
  try {
    const l = makeListing(d, {});
    if (!reasons.length) fields.parse(l);
  } catch {
    reasons.push(
      "Check variations, labels and stock. Use 2–30 unique values per axis, max 200 combinations and 999 units.",
    );
  }
  if (row.photoFlags?.length && !row.photoOk)
    reasons.push("Photo check: " + row.photoFlags.join("; ") + (row.photoNotice || row.photoBrand ? " (seen: " + [row.photoNotice, row.photoBrand && "brand " + row.photoBrand].filter(Boolean).join("; ") + ")" : "") + ". Confirm the photos are yours.");
  if (row.duplicate) reasons.push(row.duplicate);
  if (row.state === "failed" || row.state === "check")
    reasons.push(row.message);
  // Only style advice can be accepted by the seller. Anything Etsy's API rejects, any brand or claim
  // risk, a missing photo, or an unconfirmed photo check always stays blocked.
  const soft = reasons.length > 0 && row.keys.length > 0 && reasons.every((x) => SOFT.test(x));
  return {
    reasons,
    soft,
    group:
      ["failed", "check"].includes(row.state) || !row.keys.length
        ? "Failed"
        : reasons.length
          ? "Needs review"
          : "Ready",
    score: Math.max(
      0,
      100 -
        8 * reasons.length -
        Math.max(0, 10 - tags.length) -
        (d.alt ? 0 : 5),
    ),
  };
}
