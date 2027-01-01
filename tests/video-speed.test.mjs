import test from "node:test";
import assert from "node:assert/strict";
import { partitionUploads, lightFolderBytes, createLanes } from "../lib/lanes.js";
import { routeFolder } from "../lib/import-dispatch.js";

test("video scheduling counts all media without losing mixed folders", () => {
  const photo = { images: [{ size: 200 }] };
  const small = { ...photo, video: { size: lightFolderBytes - 200 } };
  const large = { ...small, pdf: { size: 1 } };
  assert.deepEqual(partitionUploads([photo, large, small]), {
    regular: [photo, small], heavy: [large], videoTotal: 2, smallVideos: 1,
  });
});

test("small video lanes back off on refusal", () => {
  const pool = createLanes({ start: 4 });
  for (let i = 0; i < 8; i++) pool.finish({ size: 100, startedAt: 1, now: 10+i });
  assert.equal(pool.allowed, 5);
  for (let i = 0; i < 8; i++) pool.finish({ ok: false });
  assert.equal(pool.allowed, 2);
});

const video = { has: key => key === "video" };
const unexpected = () => assert.fail("unexpected dispatch or release");
test("busy video worker can spill small folders to import worker only", async () => {
  const busy = async () => null;
  const spare = async (_, __, form, parallel) => {
    assert.equal(form, video);
    assert.equal(parallel, true);
    return "saved";
  };
  assert.equal(await routeFolder({}, {}, video, false, unexpected, busy, spare, true), "saved");
  assert.equal(await routeFolder({}, {}, video, true, unexpected, busy, unexpected, false), null);
});

test("once handed off, even a timeout cannot dispatch twice", async () => {
  for (const result of [null, { state: "draft" }]) {
    let released = 0;
    const take = async (_, __, ___, ____, release) => { release(); return result; };
    assert.equal(await routeFolder({}, {}, video, true, () => released++, take, unexpected, true), result);
    assert.equal(released, 1);
  }
});

test("photos retain the existing dispatch policy", async () => {
  const photo = new FormData();
  const normal = async (_, __, form, parallel) => { assert.equal(form, photo); return parallel; };
  assert.equal(await routeFolder({}, {}, photo, false, unexpected, unexpected, normal, true), false);
});
