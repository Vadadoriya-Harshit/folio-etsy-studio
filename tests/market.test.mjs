import test from "node:test";
import assert from "node:assert/strict";
import { keywords, rankTags } from "../lib/market.js";

test("market tags rank by favourites and skip risky claims", () => {
  assert.equal(keywords("Rose_Ring 6-7gm"), "Rose Ring");
  const tags = rankTags(
    [
      { tags: ["halo ring", "diamond ring"], num_favorers: 50 },
      { tags: ["promise ring"], num_favorers: 1 },
    ],
    "my ring",
  );
  assert.equal(tags, "my ring, halo ring, promise ring");
});
