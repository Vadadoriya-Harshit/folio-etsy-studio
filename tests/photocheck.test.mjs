import test from "node:test";
import assert from "node:assert/strict";
import { photoFlagsOf } from "../lib/photocheck.js";

test("file markers for AI tools and stock credits are flagged", () => {
  assert.equal(photoFlagsOf(Buffer.from("xx trainedAlgorithmicMedia xx")).length, 1);
  assert.equal(photoFlagsOf(Buffer.from("xx c2pa xx")).length, 1);
  assert.equal(photoFlagsOf(Buffer.from("Credit: Shutterstock")).length, 1);
  assert.deepEqual(photoFlagsOf(Buffer.from("plain camera photo")), []);
});
