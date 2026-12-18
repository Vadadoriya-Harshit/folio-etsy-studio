import test from "node:test";
import assert from "node:assert/strict";
import { day, visible, sales, aggregate } from "../lib/sales.js";
const today = Math.floor(Date.now() / 1000 / day) * day;
const row = {
  receipt_id: 1,
  create_timestamp: today + 3,
  is_paid: true,
  buyer_email: "private",
  transactions: [
    {
      listing_id: 4,
      title: "Ring",
      quantity: 2,
      price: { amount: 1250, divisor: 100, currency_code: "USD" },
    },
  ],
};
test("Paid units, prices, deduplication, UTC and buyer privacy", () => {
  const report = aggregate(
    [
      row,
      row,
      { ...row, receipt_id: 2, status: "Canceled" },
      { ...row, receipt_id: 3, is_paid: false },
      { ...row, receipt_id: 4, create_timestamp: today - 1 },
      { ...row, receipt_id: 5, create_timestamp: today - 90 * day },
    ],
    "USD",
    today,
  );
  assert.equal(report.days.length, 90);
  assert.deepEqual(report.days.at(-1), {
    date: today,
    units: 2,
    gross: 25,
    orders: 1,
    products: { id4: { title: "Ring", units: 2, gross: 25 } },
  });
  assert.equal(
    report.days.reduce((n, d) => n + d.orders, 0),
    2,
  );
  assert.ok(!JSON.stringify(report).includes("private"));
  assert.equal(aggregate([row], "INR", today).skipped, 1);
});
test("Connecting filters samples and other stores without dropping new shop drafts", () => {
  const shop = { id: "12" };
  for (const item of [
    { shop, demo: true },
    { shop, practice: true },
    { shop, sandbox: true },
  ]) {
    assert.ok(visible(item, "12", false));
    assert.ok(!visible(item, "12", true));
  }
  assert.ok(visible({ shop, practice: false, sandbox: true }, "12", true));
  assert.ok(!visible({ shop }, "13", true));
});
test("Order permission errors request reconnection", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 403 }),
  );
  await assert.rejects(
    sales("fake", { id: "123", currency: "USD" }),
    /Reconnect/,
  );
});
test("Sales paginate across receipts", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const offset = +new URL(url).searchParams.get("offset");
    return Response.json({
      count: 101,
      results: Array.from({ length: offset ? 1 : 100 }, (_, i) => ({
        ...row,
        receipt_id: i + offset,
      })),
    });
  });
  const report = await sales("fake", { id: "123", currency: "USD" });
  assert.equal(report.days.at(-1).orders, 101);
  assert.equal(report.partial, false);
});
