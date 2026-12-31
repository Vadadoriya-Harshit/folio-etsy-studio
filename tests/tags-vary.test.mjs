import test from "node:test";
import assert from "node:assert/strict";
import { fillTags, suggestTags, batchChecks } from "../lib/seo.js";

const row = (id, name) => ({ _id: id, d: { name, title: name + " in silver", tags: "", chart: "auto" } });
test("auto-filled tags differ between similar listings and stay within the rules", () => {
  const names = ["Round Halo Ring 3-4gm", "Oval Cluster Ring 3-4gm", "Pear Solitaire Ring 3-4gm", "Emerald Cut Eternity Ring 3-4gm", "Heart Floral Ring 6-7gm"];
  const rows = names.map((n, i) => row("r" + i, n));
  for (const r of rows) {
    r.d.tags = fillTags(r.d);
    const tags = r.d.tags.split(", ");
    assert.equal(tags.length, 13);
    assert.ok(tags.every((t) => t.length <= 20));
    assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, 13);
  }
  assert.ok(suggestTags(rows[0].d).some((t) => /round|halo/.test(t)), "uses the listing's own words");
  for (const r of rows) assert.equal(batchChecks(r, rows).filter((m) => /Tags almost the same/.test(m)).length, 0, r.d.name);
});
