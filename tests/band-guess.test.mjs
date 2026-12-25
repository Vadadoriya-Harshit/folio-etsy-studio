import test from "node:test";
import assert from "node:assert/strict";
import { guess, bands, lowest } from "../lib/pricing.js";

test("only the sheet's own bands are accepted", () => {
  assert.equal(guess("3-4g").price, lowest(bands["3-4g"][1]));
  assert.equal(guess(" SET ").key, "set");
  assert.equal(guess("5-6g"), null);
  assert.equal(guess(""), null);
  assert.equal(guess("1-2g; drop table"), null);
});
