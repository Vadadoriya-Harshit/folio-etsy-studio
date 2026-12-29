import test from "node:test";
import assert from "node:assert/strict";
import { translate, LANGS } from "../lib/i18n/index.js";
import a from "../lib/i18n/dict-a.js";
import b from "../lib/i18n/dict-b.js";
import c from "../lib/i18n/dict-c.js";
import d from "../lib/i18n/dict-d.js";
import e from "../lib/i18n/dict-e.js";
import f from "../lib/i18n/dict-f.js";
import { AI_FLAG, STOCK_FLAG, SITE_FLAG, COPY_FLAG } from "../lib/photocheck.js";

const rows = [...a, ...b, ...c, ...d, ...e, ...f];

test("every dictionary row has all three languages", () => {
  for (const r of rows) {
    assert.equal(r.length, 3, r[0]);
    assert.ok(r[1].trim() && r[2].trim(), "empty translation for " + r[0]);
  }
});

test("both languages keep the same number slots and the same Latin product words", () => {
  const slots = (s) => (s.match(/#\d?/g) || []).map((x) => x.replace("#", "") || "").length;
  for (const [en, gu, hi] of rows) {
    assert.equal(slots(gu), slots(en), "gu slots: " + en);
    assert.equal(slots(hi), slots(en), "hi slots: " + en);
    for (const word of ["Etsy", "SKU", "CSV", "PDF", "GLB", "WhatsApp", "Gemini", "TinEye", "Google"])
      if (en.includes(word)) {
        assert.ok(gu.includes(word), `gu lost ${word}: ${en}`);
        assert.ok(hi.includes(word), `hi lost ${word}: ${en}`);
      }
  }
});

test("English text and unknown text are left alone", () => {
  assert.equal(translate("Cancel", "en"), null);
  assert.equal(translate("Some unknown sentence here", "gu"), null);
  assert.equal(translate("12:30", "gu"), null);
});

test("numbers and the seller's own words survive translation", () => {
  assert.equal(translate("Importing 27 of 47", "gu"), "47 માંથી 27 ઇમ્પોર્ટ થઈ રહ્યું છે");
  assert.equal(translate("Importing 27 of 47", "hi"), "47 में से 27 इम्पोर्ट हो रहा है");
  const risk = translate('title: "Zara inspired" is risky (brand or trademark name)', "gu");
  assert.ok(risk.includes('"Zara inspired"') && risk.includes("બ્રાન્ડ"));
  assert.ok(translate("Folder 3 of 9 · Oval Halo Ring 1-2gm", "hi").includes("Oval Halo Ring 1-2gm"));
});

test("every photo-check flag and its message wrapper read in both languages", () => {
  for (const flag of [AI_FLAG, STOCK_FLAG, SITE_FLAG, COPY_FLAG]) {
    assert.ok(translate(flag, "gu") && translate(flag, "hi"), flag);
  }
  const msg = `Photo check: ${COPY_FLAG}; ${SITE_FLAG} (seen: Zara logo; brand Zara). Confirm the photos are yours.`;
  for (const lang of ["gu", "hi"]) {
    const out = translate(msg, lang);
    assert.ok(out && !out.includes("watermark") && !out.includes("another shop"), out);
    assert.ok(out.includes("Zara logo; brand Zara"));
  }
});

test("three languages are offered", () => {
  assert.deepEqual(LANGS.map((l) => l.id), ["en", "gu", "hi"]);
});

test("listing health hints from the checklist read in both languages", async () => {
  const { grade } = await import("../lib/grade.js");
  const now = 2_000_000_000;
  const l = { images: [1, 2, 3, 4], tags: ["a", "b"], title: "short", description: "tiny", created_timestamp: now - 30 * 86400, last_modified_timestamp: now - 300 * 86400, views: 3 };
  const g = grade(l, now);
  const texts = [...g.issues.map((i) => i.text), ...g.signals.map((s) => s.text), "Only 1 photo. Add at least 5, ideally 8 or more", "50 views but no favourites. Check the first photo and the price"];
  for (const t of texts) for (const lang of ["gu", "hi"]) assert.ok(translate(t, lang), `${lang}: ${t}`);
  assert.ok(translate("13/13 tags · 4 photos · created 2026-12-26", "gu").includes("2026-12-26"));
  assert.equal(translate("44 of 44 shown", "hi"), "44 में से 44 दिखाए");
});
