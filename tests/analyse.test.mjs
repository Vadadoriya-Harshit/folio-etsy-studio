import test from "node:test";
import assert from "node:assert/strict";
import { analyse, ringSizes } from "../lib/analyse.js";
import { empty } from "../lib/batch.js";

test("folder name fills category, ring size prompt and material", () => {
  const cats = [{ id: "7", label: "Jewelry / Rings" }, { id: "8", label: "Jewelry / Earrings" }];
  const d = analyse(empty, "Oval Moissanite Ring_Set", cats);
  assert.equal(d.category, "7");
  assert.equal(d.personalization, "Enter your US ring size");
  assert.equal(d.materials, "Moissanite");
  assert.equal(analyse(empty, "CZ Earrings", cats).category, "8");
  assert.equal(analyse(empty, "IMG 2041", cats).category, "");
  assert.equal(ringSizes.length, 21);
});
