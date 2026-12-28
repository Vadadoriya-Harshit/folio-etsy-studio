import { uploadError } from "../lib/upload-error.js";
import test from "node:test";
import assert from "node:assert/strict";
import { zipSync } from "fflate";
import { collect } from "../lib/folders.js";
import { empty, review, makeListing } from "../lib/batch.js";
import { push } from "../lib/services.js";
const d = {
  ...empty,
  name: "Silver ring",
  price: "30",
  quantity: "3",
  maker: "i_did",
  made: "made_to_order",
  sku: "R1",
  facts: "Sterling silver, approx. weight: 3 g",
  title: "Open band silver ring",
  description:
    "Simple, open ring with a smooth polished band and an oval detail.",
  tags: "open band, oval ring, gift",
  category: "3",
  shipping: "10",
  processing: "20",
};
const options = {
  category: [{ id: "3" }],
  shipping: [{ id: "10" }],
  processing: [{ id: "20" }],
};
const check = (patch) =>
  review({ keys: ["one"], d: { ...d, ...patch } }, options, true).group;
test("ZIP groups folders, chooses cover, sorts naturally and flags unsupported images", async () => {
  const b = new Uint8Array([1, 2, 3]);
  const rows = await collect([
    new File(
      [
        zipSync({
          "A/10.jpg": b,
          "A/2.png": b,
          "A/main.webp": b,
          "B/bad.heic": b,
          "C/details.txt": b,
        }),
      ],
      "catalog.zip",
    ),
  ]);
  assert.equal(rows.length, 3);
  assert.deepEqual(
    rows[0].images.map((f) => f.name),
    ["main.webp", "2.png", "10.jpg"],
  );
  assert.match(rows[1].error, /Unsupported/);
  assert.match(rows[2].error, /Missing/);
});
test("a video over 14 MB inside a ZIP is skipped with a note, the rest of the ZIP still imports", async () => {
  const photo = new Uint8Array([1, 2, 3]);
  const big = new Uint8Array(15 * 1024 * 1024);
  big.set([0, 0, 0, 24, 102, 116, 121, 112]);
  const rows = await collect([
    new File([zipSync({ "A/1.jpg": photo, "A/clip.mp4": big, "B/1.jpg": photo }, { level: 0 })], "catalog.zip"),
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].video, null);
  assert.match(rows[0].ignored.join(" "), /clip\.mp4.*14 MB/);
  assert.equal(rows[0].images.length, 1);
});
test("Invalid category, incomplete variation, unsupported attribute and weak copy block approval", () => {
  assert.equal(check({}), "Ready");
  for (const p of [
    { category: "4" },
    { price: "0" },
    { colors: "red, " + "x".repeat(60) },
    { attributes: "Warranty: yes" },
    { tags: "old" },
    { title: "a" },
    { type: "Digital" },
    { description: "tiny" },
  ])
    assert.equal(check(p), "Needs review");
  assert.equal(
    makeListing({ ...d, colors: "Red, Blue", sizes: "6,7" }, {}).quantity,
    12,
  );
});
test("Etsy draft records ID before images, sets alt text, personalization and SKU before activation", async (t) => {
  let recorded,
    activated = false;
  t.mock.method(globalThis, "fetch", async (url, { method, body }) => {
    if (method === "PATCH") {
      activated = true;
      return Response.json({ state: "active" });
    }
    if (url.endsWith("/inventory")) return Response.json(JSON.parse(body));
    if (url.endsWith("/images")) {
      assert.equal(recorded, 9);
      assert.equal(body.get("alt_text"), "Side view");
      return Response.json({ listing_image_id: 12 });
    }
    if (url.endsWith("/personalization")) {
      assert.equal(
        JSON.parse(body).personalization_questions[0].question_text,
        "Choose initials",
      );
      return Response.json({});
    }
    assert.equal(body.get("materials"), "silver");
    return Response.json({ listing_id: 9 });
  });
  const r = makeListing(
    {
      ...d,
      materials: "silver",
      alt: "Side view",
      personalization: "Choose initials",
    },
    { id: "1" },
  );
  assert.equal(
    await push(r, [Buffer.from("test")], "mock", async (id) => (recorded = id)),
    9,
  );
  assert.ok(activated);
});

test("Upload diagnostics distinguish configuration and storage failures without leaking secrets", () => {
  assert.match(
    uploadError(new Error("Incomplete media configuration"))[1],
    /Cloudinary/,
  );
  for (const [error, status] of [
    [{ code: 13 }, 403],
    [{ name: "CloudUploadError", status: 401 }, 422],
    [{ name: "MongoNetworkError" }, 503],
    [{}, 500],
  ]) {
    const [code, message] = uploadError({ ...error, message: "private-token" });
    assert.equal(code, status);
    assert.doesNotMatch(message, /private-token/);
  }
});
import { makeListing as ml } from "../lib/batch.js";
test("one-value options are not turned into variations and labels stay unique", async () => {
  const { fields: f } = await import("../lib/model.js");
  assert.equal(check({ colors: "red" }), "Ready");
  assert.equal(check({ sizes: "6,6" }), "Ready");
  const base = { ...d, sizes: "7", colors: "Silver, silver, Gold", sizeLabel: "Color" };
  const l = ml(base, {});
  f.parse(l);
  assert.ok(JSON.stringify(l).includes("Gold"));
});
import { materialsOf as mo, renderDescription as rd } from "../lib/batch.js";
test("materials come from the metal colours or preset unless typed", () => {
  assert.deepEqual(mo({ materials: "", colors: "Yellow Gold, Silver", chart: "" }), ["Gold", "Silver"]);
  assert.ok(mo({ materials: "", colors: "", chart: "1,2" }).includes("Moissanite"));
  assert.deepEqual(mo({ materials: "Brass", colors: "Silver", chart: "" }), ["Brass"]);
  assert.equal(rd({ template: "{materials}", materials: "", colors: "Gold", chart: "" }), "Gold");
});

test("videos and other non-photo files are skipped, not fatal", async () => {
  const b = new Uint8Array([1, 2, 3]);
  const rows = await collect([
    new File([zipSync({ "A/1.jpg": b, "A/WhatsApp Video.mp4": b, "A/clip.mov": b })], "c.zip"),
  ]);
  assert.equal(rows[0].error, "");
  assert.equal(rows[0].images.length, 1);
  assert.equal(rows[0].video.name, "WhatsApp Video.mp4");
  assert.deepEqual(rows[0].ignored, ["clip.mov (only one video per listing)"]);
});
test("unsupported video formats are skipped with a hint", async () => {
  const b = new Uint8Array([1, 2, 3]);
  const rows = await collect([new File([zipSync({ "A/1.jpg": b, "A/x.avi": b, "A/y.mkv": b })], "c.zip")]);
  assert.equal(rows[0].error, "");
  assert.equal(rows[0].video, undefined);
  assert.equal(rows[0].ignored.length, 2);
});
test("AI and stock tags are found in plain text, so the browser can check before it shrinks a photo", async () => {
  const { flagsOfText, AI_FLAG, STOCK_FLAG } = await import("../lib/photocheck.js");
  assert.deepEqual(flagsOfText("xx trainedAlgorithmicMedia yy"), [AI_FLAG]);
  assert.deepEqual(flagsOfText("Getty Images"), [STOCK_FLAG]);
  assert.deepEqual(flagsOfText("plain camera jpeg"), []);
});

test("a seller may accept style advice only; hard problems stay blocked", async () => {
  const { review, SOFT } = await import("../lib/batch.js");
  assert.ok(SOFT.test('description: "stunning" is risky (sounds like generic AI copy)'));
  assert.ok(SOFT.test("Details missing: add the metal to Materials or Confirmed product facts"));
  assert.ok(!SOFT.test('title: "Rolex" is risky (brand or trademark name)'));
  assert.ok(!SOFT.test("Missing images"));
  assert.ok(!SOFT.test("Photo check: file says it was made or edited with AI tools. Confirm the photos are yours."));
  assert.ok(!SOFT.test('description: "diamond" is risky (say \'lab grown diamond\' or the real stone name)'));
  const none = review({ keys: [], d: { ...(await import("../lib/batch.js")).empty, name: "x" } }, {});
  assert.equal(none.soft, false);
});

test("a flagged photo blocks approval until the seller confirms, and that block cannot be accepted as style advice", async () => {
  const { review, empty } = await import("../lib/batch.js");
  const d = { ...empty, name: "Oval Ring 6-7gm", title: "Oval Silver Ring With Moissanite, Dainty Promise Ring for Her, Gift Idea", description: "An oval ring with a clear centre stone and a slim band, sized to sit low on the finger for daily wear. Made to order.", tags: "oval ring, moissanite ring, silver ring, gift for her, promise ring, engagement ring, wedding band, dainty ring, stackable ring, solitaire ring, bridal ring, anniversary gift, ring for women", price: 50, quantity: 1 };
  const flagged = review({ keys: ["k"], d, photoFlags: ["x"], photoBrand: "Pandora" }, {});
  assert.ok(flagged.reasons.some((r) => r.startsWith("Photo check:") && r.includes("brand Pandora")));
  assert.equal(flagged.soft, false);
  const confirmed = review({ keys: ["k"], d, photoFlags: ["x"], photoOk: true }, {});
  assert.ok(!confirmed.reasons.some((r) => r.startsWith("Photo check:")));
});
