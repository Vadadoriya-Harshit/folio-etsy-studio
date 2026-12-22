// Swaps custom variation slots for Etsy's official colour / size properties
// when every chosen value exists in Etsy's list. Otherwise the slot stays custom.
const norm = (v) =>
  String(v).toLowerCase().replace(/^us\s+/, "").replace(/\s+1\/2$/, ".5").trim();
export function officialize(inv, properties = []) {
  const swaps = new Map();
  for (const own of inv.products[0]?.property_values || []) {
    const size = /size/i.test(own.property_name),
      color = /^colou?r$/i.test(own.property_name);
    if (!size && !color) continue;
    const wanted = [
      ...new Set(
        inv.products.map((p) => p.property_values.find((v) => v.property_id === own.property_id).values[0]),
      ),
    ];
    for (const prop of properties) {
      const name = prop.display_name || prop.name;
      if (!prop.supports_variations || !(size ? /^(ring )?size$/i : /^primary colou?r$/i).test(name)) continue;
      const scale = size ? prop.scales?.find((s) => /\bUS\b/i.test(s.display_name)) : null;
      if (size && !scale) continue;
      const found = new Map(
        wanted.map((w) => [
          w,
          prop.possible_values?.find(
            (x) => norm(x.name) === norm(w) && (!scale || x.scale_id === scale.scale_id),
          ),
        ]),
      );
      if ([...found.values()].every(Boolean)) {
        swaps.set(own.property_id, { prop, scale, found });
        break;
      }
    }
  }
  const id = (n) => swaps.get(n)?.prop.property_id || n;
  const out = { ...inv };
  for (const key of ["price_on_property", "quantity_on_property", "sku_on_property"])
    out[key] = inv[key].map(id);
  out.products = inv.products.map((p) => ({
    ...p,
    property_values: p.property_values.map((v) => {
      const s = swaps.get(v.property_id);
      if (!s) return v;
      const value = s.found.get(v.values[0]);
      return {
        property_id: s.prop.property_id,
        property_name: s.prop.display_name || s.prop.name,
        ...(s.scale ? { scale_id: s.scale.scale_id } : {}),
        value_ids: [value.value_id],
        values: [value.name],
      };
    }),
  }));
  return out;
}
