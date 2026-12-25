import test from "node:test";
import assert from "node:assert/strict";
import { scan } from "../lib/safety.js";

test("risky wording is flagged, honest wording passes", () => {
  const bad = scan({ title: "Handmade Tiffany style ring", description: "A stunning diamond ring", tags: "ring" });
  assert.equal(bad.length, 4);
  const ok = scan({
    title: "Oval moissanite ring in silver",
    description: "A plain silver band with a lab grown diamond alternative, sized to order.",
    tags: "silver ring, moissanite",
  });
  assert.deepEqual(ok, []);
});
import { missing as miss } from "../lib/safety.js";
test("metal colours that are switched on count as the metal", () => {
  const base = { type: "Physical", description: "", facts: "Approx. weight: 4 g", materials: "", chart: "" };
  assert.equal(miss(base).length, 1);
  assert.equal(miss({ ...base, colors: "Yellow Gold, White Gold, Silver" }).length, 0);
});
test("no weight is ever required, a metal still is", () => {
  const base = { type: "Physical", description: "", facts: "Approx. weight: Ring set (varies with metal and size)", materials: "Silver" };
  assert.equal(miss({ ...base, chart: "" }).length, 0);
  assert.equal(miss({ ...base, chart: "1,2,3" }).length, 0);
});
