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
