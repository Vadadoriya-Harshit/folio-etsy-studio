import { z } from "zod";
export const styles = {
  Ring: "Ring size (US)",
  Earrings: "Drop length (mm)",
  Necklace: "Length (in)",
  Bracelet: "Wrist size (cm)",
  Bangle: "Diameter (mm)",
  Pendant: "Height (mm)",
  Chain: "Length (in)",
  Anklet: "Length (cm)",
  "Nose pin": "Gauge",
  Brooch: "Width (mm)",
  "Jewellery set": "Set size",
  "Other jewellery": "Size",
};
const label = z.string().trim().min(1).max(30);
const choice = z.object({ name: label, values: z.array(label).min(2).max(30) });
const schema = z.object({
  kind: z.enum(Object.keys(styles)),
  axes: z.array(choice).min(1).max(2),
  rows: z
    .array(
      z.object({
        sku: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9._-]{1,32}$/),
        price: z.number().positive().max(9999999).multipleOf(0.01),
        stock: z.number().int().min(0).max(999),
      }),
    )
    .min(2)
    .max(200),
});
const distinct = (a) =>
  new Set(a.map((v) => v.toLowerCase())).size === a.length;
export function combinations(axes) {
  return axes.reduce(
    (list, a) => list.flatMap((prefix) => a.values.map((v) => [...prefix, v])),
    [[]],
  );
}
export function variants(input) {
  const result = schema.safeParse(input);
  if (!result.success)
    throw Error(
      "Options require 2–30 values, a positive price, whole stock and valid SKUs up to 32 characters.",
    );
  const { axes, rows } = result.data;
  if (
    !distinct(axes.map((a) => a.name)) ||
    axes.some((a) => !distinct(a.values)) ||
    !distinct(rows.map((r) => r.sku))
  )
    throw Error("Options and SKUs must be unique.");
  if (combinations(axes).length !== rows.length)
    throw Error("Options are incomplete. Rebuild combinations.");
  const quantity = rows.reduce((n, v) => n + v.stock, 0);
  if (!quantity || quantity > 999)
    throw Error(
      "Options must total 1–999 units. Enter 0 for an unavailable combination.",
    );
  return {
    variants: result.data,
    price: Math.min(...rows.filter((r) => r.stock).map((r) => r.price)),
    quantity,
  };
}
export function inventory(input, readiness) {
  const { axes, rows } = variants(input).variants;
  const ids = axes.map((_, i) => 513 + i);
  const choices = combinations(axes);
  const depends = (key) =>
    ids.filter((_, axis) => {
      const map = new Map();
      return choices.some((c, i) => {
        const other = JSON.stringify(c.filter((_, j) => j !== axis));
        if (map.has(other) && map.get(other) !== rows[i][key]) return true;
        map.set(other, rows[i][key]);
        return false;
      });
    });
  return {
    price_on_property: depends("price"),
    quantity_on_property: depends("stock"),
    sku_on_property: ids,
    readiness_state_on_property: [],
    products: rows.map((row, i) => ({
      sku: row.sku,
      property_values: axes.map((a, j) => ({
        property_id: ids[j],
        property_name: a.name,
        values: [choices[i][j]],
      })),
      offerings: [
        {
          price: row.price,
          quantity: row.stock,
          is_enabled: row.stock > 0,
          readiness_state_id: Number(readiness),
        },
      ],
    })),
  };
}
export function confirmInventory(sent, reply) {
  const bySku = new Map(reply?.products?.map((p) => [p.sku, p]) || []);
  if (bySku.size !== sent.products.length)
    throw Error("Incomplete Etsy inventory");
  for (const p of sent.products) {
    const actual = bySku.get(p.sku),
      offer = actual?.offerings?.[0],
      expected = p.offerings[0];
    const amount =
      typeof offer?.price === "number"
        ? offer.price
        : offer?.price?.amount / offer?.price?.divisor;
    if (
      !offer ||
      offer.quantity !== expected.quantity ||
      offer.is_enabled !== expected.is_enabled ||
      amount !== expected.price ||
      p.property_values.some(
        (v) =>
          !actual.property_values?.some(
            (a) =>
              a.property_id === v.property_id && a.values?.[0] === v.values[0],
          ),
      )
    )
      throw Error("Inventory differs from approved combinations");
  }
}
