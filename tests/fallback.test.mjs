import test from "node:test";
import assert from "node:assert/strict";
import { basicCopy } from "../lib/fallback.js";
import { scan } from "../lib/safety.js";
import { empty } from "../lib/batch.js";

test("basic description is plain, long enough and passes the risk check", () => {
  const d = { ...empty, name: "Oval Moissanite Ring 6-7gm", chart: "1,2", personalization: "Enter your US ring size" };
  const text = basicCopy(d);
  assert.ok(text.length >= 50);
  assert.match(text, /^Oval Moissanite Ring/);
  assert.deepEqual(scan({ title: "x", description: text, tags: "a" }), []);
});
