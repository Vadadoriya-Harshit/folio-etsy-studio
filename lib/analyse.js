// Reads the folder name (never guesses from photos) and fills only what the name says.
export const ringSizes = Array.from({ length: 21 }, (_, i) => "US " + (3 + i / 2));
export const metalColors = ["Yellow Gold", "White Gold", "Rose Gold", "Silver"];
const types = [
  [/ear[\s_-]?rings?|studs?\b|hoops?\b/i, "Earrings"],
  [/pendants?|necklaces?/i, "Necklaces"],
  [/bracelets?/i, "Bracelets"],
  [/\brings?\b|ring[\s_-]*set/i, "Rings"],
];
export function analyse(master, path, categories = []) {
  const d = { ...master },
    name = path.replace(/_/g, " ");
  if (d.type === "Digital") return d;
  const type = types.find(([re]) => re.test(name))?.[1];
  const found = type && categories.find((c) => new RegExp("Jewelry / " + type + "$", "i").test(c.label));
  if (found) d.category = found.id;
  if (type === "Rings" && !d.sizes && !d.personalization) d.personalization = "Enter your US ring size";
  // a price preset already uses both of Etsy's option slots
  if (!d.chart) {
    const colors = metalColors.filter((c) => new RegExp(c.replace(" Gold", "[\\s-]*gold"), "i").test(name));
    if (!d.colors && colors.length > 1) d.colors = colors.join(", ");
    const stone = [/moissanite/i, /lab[\s-]*(grown|diamond)/i, /\bcz\b|cubic zirconia/i].map((re, i) =>
      re.test(name) ? ["Moissanite", "Lab grown diamond", "Cubic zirconia"][i] : "",
    );
    if (!d.materials) d.materials = stone.filter(Boolean).join(", ");
  }
  return d;
}
