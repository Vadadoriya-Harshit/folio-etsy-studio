// Reads the folder name (never guesses from photos) and fills only what the name says.
export const ringSizes = Array.from({ length: 21 }, (_, i) => "US " + (3 + i / 2));
export const metalColors = ["Yellow Gold", "White Gold", "Rose Gold", "Silver"];
export const chainLengths = ["14 in", "16 in", "18 in", "20 in", "22 in", "24 in"];
export const braceletSizes = ["6 in", "6.5 in", "7 in", "7.5 in", "8 in"];
// what a buyer must choose for each kind of piece: its size list, the option name and the prompt when sizes are typed
export const fitFor = {
  Rings: { sizes: ringSizes, label: "Ring size", prompt: "Enter your US ring size" },
  Necklaces: { sizes: chainLengths, label: "Chain length", prompt: "Enter your chain length (inches)" },
  Bracelets: { sizes: braceletSizes, label: "Bracelet length", prompt: "Enter your wrist size (inches)" },
  Earrings: { sizes: [], label: "Size", prompt: "" },
};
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
  // made to order by the seller: these are the defaults, change them only when a product differs
  d.maker ||= "i_did";
  d.made ||= "made_to_order";
  // a price preset already uses both of Etsy's option slots
  if (!d.chart) {
    const colors = metalColors.filter((c) => new RegExp(c.replace(" Gold", "[\\s-]*gold"), "i").test(name));
    if (!d.colors && colors.length > 1) d.colors = colors.join(", ");
    const stone = [/moissanite/i, /lab[\s-]*(grown|diamond)/i, /\bcz\b|cubic zirconia/i].map((re, i) =>
      re.test(name) ? ["Moissanite", "Lab grown diamond", "Cubic zirconia"][i] : "",
    );
    if (!d.materials) d.materials = stone.filter(Boolean).join(", ");
    // a piece with its own price: every metal and every size that fits this kind of piece is offered
    if (type) {
      if (!d.colors) d.colors = metalColors.join(", ");
      if (!d.sizes && fitFor[type].sizes.length) d.sizes = fitFor[type].sizes.join(", ");
    }
  }
  // made to order: stock per option starts at 10 (the untouched default 1 is replaced) and labels are named for the buyer
  if (!d.quantity || d.quantity === "1") d.quantity = "10";
  if (type && fitFor[type].label !== "Size" && (!d.sizeLabel || d.sizeLabel === "Size")) d.sizeLabel = fitFor[type].label;
  // no price typed and no preset: the price sheet decides (folder weight first, then Gemini's guess)
  if (!d.chart && !d.price) d.chart = "auto";
  // a price preset already uses both of Etsy's option slots, sizes go in personalization
  if (d.chart) d.sizes = d.colors = "";
  if (type && !d.sizes && !d.personalization && fitFor[type].prompt) d.personalization = fitFor[type].prompt;
  // standard Product details block, built only from the folder name and your own settings
  if (!d.facts) {
    const band = bands[detect(path)]?.[0];
    const lines = [
      type && "Type: " + type.replace(/s$/, ""),
      (!d.made || d.made === "made_to_order") && "Made to order: crafted for you after you order",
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
    const custom =
      "\n\nCustom orders:\nHave your own design in mind? Message me a photo and we can talk about a custom piece.";
    if (lines.length > 1) {
      d.template = "{description}\n\n{facts}";
      d.facts =
        "Product details:\n" + lines.map((l) => "• " + l).join("\n") +
        "\n\nHow to order:\n" + order.map((l, i) => i + 1 + ". " + l).join("\n") +
        custom;
    }
  }
  return d;
}

// Puts the approximate weight into the Product details block (after Gemini picked a band).
export function addWeight(facts, key) {
  const label = bands[key]?.[0];
  if (!label || !String(facts || "").startsWith("Product details:") || /Approx\. weight|Set: ring set/i.test(facts)) return facts;
  const line = key === "set" ? "• Set: ring set, weight varies with metal and size" : "• Approx. weight: " + label.replace("gm", "g") + " (varies with metal and size)";
  const rows = facts.split("\n");
  const at = rows.findIndex((r) => r.startsWith("• Care:"));
  rows.splice(at < 0 ? 1 : at, 0, line);
  return rows.join("\n");
}

// Gemini names a category ("Rings"); this finds the matching Etsy id in the shop's own category list.
export function pickCategory(name, categories = []) {
  const want = String(name || "").toLowerCase().replace(/^.*\//, "").trim().replace(/s$/, "");
  if (!want) return "";
  const jewel = categories.filter((c) => /^Jewelry \//i.test(c.label));
  const last = (c) => c.label.split(" / ").pop().toLowerCase().replace(/s$/, "");
  return (jewel.find((c) => last(c) === want) || jewel.find((c) => last(c).includes(want)))?.id || "";
}
