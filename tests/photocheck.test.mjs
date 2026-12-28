import test from "node:test";
import assert from "node:assert/strict";
import { photoFlagsOf } from "../lib/photocheck.js";

test("file markers for AI tools and stock credits are flagged", () => {
  assert.equal(photoFlagsOf(Buffer.from("xx trainedAlgorithmicMedia xx")).length, 1);
  assert.equal(photoFlagsOf(Buffer.from("xx c2pa xx")).length, 1);
  assert.equal(photoFlagsOf(Buffer.from("Credit: Shutterstock")).length, 1);
  assert.deepEqual(photoFlagsOf(Buffer.from("plain camera photo")), []);
});

test("hidden website or shop names are flagged, standard format addresses are not", async () => {
  const { sitesOf, SITE_FLAG } = await import("../lib/photocheck.js");
  assert.deepEqual(photoFlagsOf(Buffer.from("xx https://www.somejeweller.com/ring-1 xx")), [SITE_FLAG]);
  assert.deepEqual(photoFlagsOf(Buffer.from("Source: pinterest")), [SITE_FLAG]);
  assert.deepEqual(sitesOf("photo by www.gemstudio.in"), ["gemstudio.in"]);
  const camera = 'http://ns.adobe.com/xap/1.0/ http://www.w3.org/1999/02/22-rdf-syntax-ns# http://purl.org/dc/elements/1.1/ http://www.color.org www.hp.com http://iptc.org/std/Iptc4xmpExt/2008-02-29/';
  assert.deepEqual(photoFlagsOf(Buffer.from(camera)), []);
  assert.deepEqual(photoFlagsOf(Buffer.from("plain camera photo")), []);
});
