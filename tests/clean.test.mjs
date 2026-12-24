import test from "node:test";
import assert from "node:assert/strict";
import { clean } from "../lib/clean.js";
import { settings, empty } from "../lib/batch.js";
test("hidden characters and markup are removed, normal text is kept", () => {
  assert.equal(clean("Ring\u200B <b>gold</b>\u202E x\u0007"), "Ring gold x");
  assert.equal(clean("Line one\r\nLine two"), "Line one\nLine two");
  assert.equal(clean("I <3 rings, 5 < 6"), "I <3 rings, 5 < 6");
});
test("settings clean every field before the length check", () => {
  const out = settings.parse({ ...empty, title: "Oval\u200B ring <script>x</script>" });
  assert.equal(out.title, "Oval ring x");
});
