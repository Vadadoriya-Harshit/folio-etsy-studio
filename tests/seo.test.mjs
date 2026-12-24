import test from "node:test";
import assert from "node:assert/strict";
import { suggestTags, fillTags, seo } from "../lib/seo.js";
import { scan } from "../lib/safety.js";
import { empty } from "../lib/batch.js";

const d = { ...empty, name: "Oval Moissanite Ring 6-7gm", chart: "1,2", category: "7" };
test("tag suggestions are valid, safe and different", () => {
  const tags = fillTags(d).split(", ");
  assert.equal(tags.length, 13);
  assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, 13);
  assert.ok(tags.every((t) => t.length <= 20));
  assert.deepEqual(scan({ title: "x", description: "y", tags: tags.join(",") }), []);
  assert.ok(tags.includes("moissanite ring"));
});
test("own tags stay first and brands are never suggested", () => {
  assert.equal(fillTags({ ...d, tags: "my special ring" }).split(", ")[0], "my special ring");
  assert.ok(!suggestTags(d).some((t) => /tiffany|pandora/i.test(t)));
});
test("score rises when tags and photos are fixed", () => {
  const poor = seo({ ...d, title: "Ring", tags: "ring", description: "Nice" }, 1);
  const good = seo(
    {
      ...d,
      title: "Oval Moissanite Ring in Silver or Gold, Dainty Promise Ring for Her",
      tags: fillTags(d),
      materials: "Moissanite",
      description: "Oval moissanite ring in silver and gold. " + "Approx. weight 6-7 g, silver, gold, moissanite and cz options. ".repeat(3),
    },
    6,
  );
  assert.ok(poor.score < 40, "poor " + poor.score);
  assert.ok(good.score >= 85, "good " + good.score);
  assert.ok(poor.tips.length > good.tips.length);
});
import { autofix, batchChecks } from "../lib/seo.js";
test("autofix trims the title, drops bad tags and fills 13", () => {
  const p = autofix({ ...d, title: "Oval ring ".repeat(20), tags: "pandora ring, oval ring" });
  assert.ok(p.title.length <= 140);
  const tags = p.tags.split(", ");
  assert.equal(tags.length, 13);
  assert.ok(!tags.includes("pandora ring"));
});
test("batch checks catch duplicates and a missing price", () => {
  const a = { _id: "1", d: { ...d, name: "A", title: "Same Title", tags: fillTags(d), price: "10" } };
  const b = { _id: "2", d: { ...d, name: "B", title: "same title", tags: fillTags(d), price: "" } };
  const out = batchChecks(b, [a, b]);
  assert.equal(out.length, 3);
  assert.ok(out.some((x) => /Price/.test(x)));
});
import { fees } from "../lib/fees.js";
test("fee estimate for a 100 dollar item", () => {
  assert.deepEqual(fees("100"), { fees: 9.95, keep: 90.05 });
  assert.equal(fees(""), null);
});
