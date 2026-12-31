import test from "node:test";
import assert from "node:assert/strict";
import { stages, nextStep } from "../lib/stages.js";

const row = (o = {}) => ({ state: "draft", keys: ["a"], photoFlags: [], photoOk: false, result: { group: "Ready", reasons: [] }, ...o });
const st = (r) => Object.fromEntries(stages(r).map((x) => [x.id, x.state]));

test("a finished draft is ready to approve", () => {
  assert.deepEqual(st(row()), { photos: "ok", text: "ok", setup: "ok", approved: "next", etsy: "todo" });
  assert.equal(nextStep(row()).go, "approve");
});
test("missing photos and text problems are told apart", () => {
  const r = row({ keys: [], result: { group: "Needs review", reasons: ["Missing images", "Use 3–13 unique tags, up to 20 characters each", "Check price"] } });
  assert.deepEqual(st(r), { photos: "todo", text: "todo", setup: "todo", approved: "todo", etsy: "todo" });
  assert.equal(nextStep(r).go, "photos");
});
test("a photo warning asks for a confirmation until it is given", () => {
  const r = row({ photoFlags: ["watermark"] });
  assert.equal(st(r).photos, "check");
  assert.equal(st(r).approved, "todo");
  assert.equal(nextStep(r).go, "photos");
  assert.equal(st({ ...r, photoOk: true }).photos, "ok");
  const withReason = row({ photoFlags: ["watermark"], result: { group: "Needs review", reasons: ["Confirm the photos are yours"] } });
  assert.equal(st(withReason).photos, "check");
});
test("approved, sending, on Etsy and failed", () => {
  assert.equal(st(row({ state: "approved" })).etsy, "next");
  assert.equal(nextStep(row({ state: "approved" })).go, "send");
  assert.equal(st(row({ state: "publishing" })).etsy, "busy");
  assert.equal(st(row({ state: "published" })).etsy, "ok");
  assert.equal(stages(row({ state: "published", asDraft: true })).at(-1).label, "Etsy draft");
  const f = row({ state: "failed", message: "Etsy said no" });
  assert.equal(st(f).etsy, "bad");
  assert.equal(nextStep(f).text, "Etsy said no");
});
test("published rows never ask for fixes", () => {
  const r = row({ state: "published", result: { group: "Needs review", reasons: ["Check price"] } });
  assert.deepEqual(Object.values(st(r)), ["ok", "ok", "ok", "ok", "ok"]);
});
