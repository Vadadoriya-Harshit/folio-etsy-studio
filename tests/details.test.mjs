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

test("pasted styled letters and HTML entities become plain text", async () => {
  const { clean } = await import("../lib/clean.js");
  assert.equal(clean("𝐏𝐫𝐨𝐝𝐮𝐜𝐭 𝐎𝐯𝐞𝐫𝐯𝐢𝐞𝐰: we&#39;re ready &amp; happy"), "Product Overview: we're ready & happy");
  assert.equal(clean("Emerald cut ½ ct"), "Emerald cut ½ ct");
});
test("details block lists made to order and custom orders", async () => {
  const { analyse } = await import("../lib/analyse.js");
  const d = analyse({}, "Oval Halo Ring 3-4gm", []);
  assert.match(d.facts, /Made to order:/);
  assert.match(d.facts, /Custom orders:/);
  assert.match(d.facts, /How to order:/);
});
