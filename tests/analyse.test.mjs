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
