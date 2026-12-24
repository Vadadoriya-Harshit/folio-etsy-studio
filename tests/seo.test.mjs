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
