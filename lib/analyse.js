// Reads the folder name (never guesses from photos) and fills only what the name says.
export const ringSizes = Array.from({ length: 21 }, (_, i) => "US " + (3 + i / 2));
export const metalColors = ["Yellow Gold", "White Gold", "Rose Gold", "Silver"];
const types = [
  [/ear[\s_-]?rings?|studs?\b|hoops?\b/i, "Earrings"],
  [/pendants?|necklaces?/i, "Necklaces"],
  [/bracelets?/i, "Bracelets"],
  [/\brings?\b|ring[\s_-]*set/i, "Rings"],
];
import { bands, detect } from "./pricing.js";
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
  // standard Product details block, built only from the folder name and your own settings
  if (!d.facts) {
    const band = bands[detect(path)]?.[0];
    const lines = [
      type && "Type: " + type.replace(/s$/, ""),
      band && detect(path) !== "set" && "Approx. weight: " + band.replace("gm", "g") + " (varies with metal and size)",
      detect(path) === "set" && "Set: ring set, weight varies with metal and size",
      d.chart && "Metal options: Silver, 10K, 14K or 18K gold",
      d.chart && "Stone options: Cubic zirconia (CZ), Moissanite or Lab grown diamond",
      !d.chart && d.materials && "Materials: " + d.materials,
      d.personalization && "Size: " + d.personalization.replace(/^Enter your /, "give your ") + " at checkout",
      "Care: keep away from water and perfume, store in a dry pouch",
    ].filter(Boolean);
    const order = [
      d.chart && "Choose your metal and stone from the options above",
      d.personalization && "Add your ring size in the personalization box",
      "Message me before ordering if you have any question",
    ].filter(Boolean);
    if (lines.length > 1) {
      d.template = "{description}\n\n{facts}";
      d.facts =
        "Product details:\n" + lines.map((l) => "• " + l).join("\n") +
        "\n\nHow to order:\n" + order.map((l, i) => i + 1 + ". " + l).join("\n");
    }
  }
  return d;
}
