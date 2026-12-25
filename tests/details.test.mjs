import test from "node:test";
import assert from "node:assert/strict";
import { analyse } from "../lib/analyse.js";
import { missing } from "../lib/safety.js";
import { empty } from "../lib/batch.js";

test("folder name builds a standard details block", () => {
  const d = analyse({ ...empty, chart: "auto" }, "Oval Ring 6-7gm", []);
  assert.match(d.facts, /Approx\. weight: 6–7 g/);
  assert.match(d.facts, /Metal options/);
  assert.deepEqual(missing({ ...d, description: "x", chart: "1,2" }), []);
});
test("only a missing metal is reported, weight is optional (made to order)", () => {
  const out = missing({ ...empty, description: "A plain band", facts: "" });
  assert.equal(out.length, 1);
  assert.match(out[0], /metal/);
});

test("final listing text = intro + details block", async () => {
  const { applyChart } = await import("../lib/pricing.js");
  const { basicCopy } = await import("../lib/fallback.js");
  const { makeListing } = await import("../lib/batch.js");
  const path = "Oval Moissanite Ring 6-7gm";
  const d = analyse({ ...empty, chart: "auto", maker: "i_did", made: "made_to_order", sku: "R1", tags: "a,b,c", name: path, title: "Oval Moissanite Ring" }, path, []);
  applyChart(d, path);
  d.description = basicCopy(d);
  const text = makeListing(d, {}).description;
  assert.match(text, /^Oval Moissanite Ring/);
  assert.match(text, /Product details:/);
  assert.match(text, /Approx\. weight: 6–7 g/);
  assert.match(text, /How to order:/);
});
