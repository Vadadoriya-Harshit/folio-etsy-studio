import test from "node:test";
import assert from "node:assert/strict";
import { bands, detect, applyChart } from "../lib/pricing.js";
import { empty, makeListing, settings } from "../lib/batch.js";

test("folder names pick the right price band", () => {
  assert.equal(detect("Launch/Rose 6-7gm"), "6-7g");
  assert.equal(detect("7_10 g/Halo"), "7-10g");
  assert.equal(detect("Bridal Ring Set"), "set");
  assert.equal(detect("Ring 12g"), "");
});
test("preset builds 12 priced combinations", () => {
  for (const [, chart] of Object.values(bands)) assert.equal(chart.split(",").length, 12);
  const d = { ...empty, chart: "auto", sku: "R1", tags: "a,b,c" };
  applyChart(d, "3-4g/Ring");
  assert.equal(d.price, "80");
  const rows = makeListing(d, {}).variants.rows;
  assert.equal(rows.length, 12);
  assert.equal(rows[11].price, 1500);
});
test("old settings without a chart still load", () => {
  const { chart, ...old } = empty;
  assert.equal(settings.parse(old).chart, "");
});
