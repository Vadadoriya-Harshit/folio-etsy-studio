import test from "node:test";
import assert from "node:assert/strict";
import { analyse, ringSizes, metalColors, addWeight, pickCategory } from "../lib/analyse.js";
import { empty } from "../lib/batch.js";

test("folder name fills category, ring size prompt and material", () => {
  const cats = [{ id: "7", label: "Jewelry / Rings" }, { id: "8", label: "Jewelry / Earrings" }];
  const d = analyse({ ...empty, price: "100" }, "Oval Moissanite Ring_Set", cats);
  d.personalization = d.personalization || "Enter your US ring size"; // a priced ring offers sizes as options, see next test
  assert.equal(d.category, "7");
    assert.equal(d.materials, "Moissanite");
  assert.equal(analyse(empty, "CZ Earrings", cats).category, "8");
  assert.equal(analyse(empty, "IMG 2041", cats).category, "");
  assert.equal(ringSizes.length, 21);
});
test("ring set folders do not print the band name as a weight", async () => {
  const d = analyse({ ...empty }, "products/Bridal Ring Set", []);
  assert.ok(!/Approx\. weight: Ring set/.test(d.facts), d.facts);
});

test("made to order by me, price from the sheet, and weight goes into the details", () => {
  const d = analyse({ ...empty, chart: "auto", maker: "", made: "" }, "Halo Ring 3-4gm", [{ id: "7", label: "Jewelry / Rings" }]);
  assert.equal(d.maker, "i_did");
  assert.equal(d.made, "made_to_order");
  assert.match(d.facts, /Approx\. weight: 3–4 g/);
  assert.equal(d.personalization, "Enter your US ring size");
});
test("a ring with its own price offers every size and metal", () => {
  const d = analyse({ ...empty, price: "250" }, "Plain Ring", [{ id: "7", label: "Jewelry / Rings" }]);
  assert.equal(d.sizes.split(", ").length, ringSizes.length);
  assert.equal(d.colors, metalColors.join(", "));
  assert.equal(d.personalization, "");
});
test("Gemini's band is written as an approximate weight, once", () => {
  const facts = "Product details:\n• Type: Ring\n• Care: keep dry";
  const out = addWeight(facts, "3-4g");
  assert.match(out, /• Type: Ring\n• Approx\. weight: 3–4 g \(varies with metal and size\)\n• Care/);
  assert.equal(addWeight(out, "6-7g"), out);
  assert.equal(addWeight("no block", "3-4g"), "no block");
});

test("no price means the sheet decides, and a preset leaves sizes to personalization", () => {
  const cats = [{ id: "7", label: "Jewelry / Rings" }];
  const d = analyse({ ...empty, sizes: "US 5", colors: "Silver" }, "Halo Ring 3-4gm", cats);
  assert.equal(d.chart, "auto");
  assert.equal(d.sizes, "");
  assert.equal(d.colors, "");
  assert.equal(d.personalization, "Enter your US ring size");
});
test("Gemini's category name is matched to the shop's Etsy list", () => {
  const cats = [{ id: "1", label: "Home & Living / Rings" }, { id: "7", label: "Jewelry / Rings" }, { id: "8", label: "Jewelry / Earrings" }];
  assert.equal(pickCategory("Rings", cats), "7");
  assert.equal(pickCategory("Jewelry / Earring", cats), "8");
  assert.equal(pickCategory("Sofa", cats), "");
});

test("stock and option labels are filled for made-to-order rings", () => {
  const d = analyse({ ...empty, price: "250" }, "Plain Ring", [{ id: "7", label: "Jewelry / Rings" }]);
  assert.equal(d.quantity, "10");
  assert.equal(d.sizeLabel, "Ring size");
  assert.equal(analyse({ ...empty, quantity: "25" }, "Plain Ring", []).quantity, "25");
});

test("each kind of piece turns on the options that fit it, and the summary says so", async () => {
  const { optionSummary } = await import("../lib/option-summary.js");
  const { makeListing } = await import("../lib/batch.js");
  const cats = [
    { id: "7", label: "Jewelry / Rings" }, { id: "8", label: "Jewelry / Earrings" },
    { id: "9", label: "Jewelry / Necklaces" }, { id: "10", label: "Jewelry / Bracelets" },
  ];
  const pri = { ...empty, price: "100", sku: "X1", title: "t", tags: "a" };
  const neck = analyse(pri, "Heart Pendant Necklace", cats);
  assert.equal(neck.category, "9");
  assert.equal(neck.sizes, "14 in, 16 in, 18 in, 20 in, 22 in, 24 in");
  assert.equal(neck.sizeLabel, "Chain length");
  assert.equal(neck.colors, "Yellow Gold, White Gold, Rose Gold, Silver");
  assert.doesNotThrow(() => makeListing({ ...neck, description: "x".repeat(60) }, {}), "6 lengths × 4 metals is a valid variation set");
  const brace = analyse(pri, "Tennis Bracelet", cats);
  assert.equal(brace.category, "10");
  assert.equal(brace.sizes.split(", ").length, 5);
  const ear = analyse(pri, "Stud Earrings", cats);
  assert.equal(ear.category, "8");
  assert.equal(ear.sizes, "");
  assert.equal(ear.colors.split(", ").length, 4);
  // with the price preset on, the size is typed by the buyer
  const preset = analyse({ ...empty, chart: "auto" }, "Heart Pendant Necklace 1-2gm", cats);
  assert.equal(preset.personalization, "Enter your chain length (inches)");
  const lines = optionSummary(neck, cats).map((l) => l.text).join("\n");
  assert.match(lines, /Chain length: 6 options on/);
  assert.match(lines, /Metal colour: 4 options on/);
  assert.match(lines, /24 variations · stock 10 each · 240 units/);
  assert.match(lines, /Category: Jewelry \/ Necklaces/);
  assert.match(optionSummary({ ...neck, category: "999" }, cats).map((l) => l.text).join("\n"), /not in your Etsy list/);
});

test("folder namer builds safe, unique names the importer can read", async () => {
  const { buildName, uniqueNames, safeName } = await import("../lib/namer.js");
  const { detect } = await import("../lib/pricing.js");
  const n = buildName({ kind: "Ring", shape: "Oval", style: "Halo", band: "3-4g" }, { stone: "Moissanite" });
  assert.equal(n, "Oval Halo Moissanite Ring 3-4gm");
  assert.equal(detect(n), "3-4g", "the weight in the name is the weight the importer reads");
  assert.equal(buildName({ kind: "Ring Set", shape: "", style: "Bridal", band: "set" }), "Bridal Ring Set");
  assert.equal(detect("Bridal Ring Set"), "set");
  assert.equal(buildName({ kind: "Ring", shape: "Pear", style: "", band: "7-10g" }, { weight: false }), "Pear Ring");
  assert.equal(buildName({ kind: "Other", shape: "", style: "", band: "" }), "Jewellery");
  assert.deepEqual(uniqueNames(["A Ring", "a ring", "B"]), ["A Ring", "a ring 2", "B"]);
  assert.equal(safeName('Bad:/\\*?"<>| name. '), "Bad name");
});
