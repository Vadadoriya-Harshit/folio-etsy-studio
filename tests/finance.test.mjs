import test from "node:test";
import assert from "node:assert/strict";
import { categorize, summarize } from "../lib/finance.js";
import { webTrends } from "../lib/webtrends.js";

test("ledger lines are grouped by their Etsy wording", () => {
  assert.equal(categorize("Listing fee", -20), "listing");
  assert.equal(categorize("Transaction fee: Oval ring", -150), "transaction");
  assert.equal(categorize("Processing fee", -300), "processing");
  assert.equal(categorize("Payment for Order #55", 5000), "sales");
  assert.equal(categorize("Deposit to bank account", -8000), "payout");
  assert.equal(categorize("Etsy Ads", -500), "ads");
  assert.equal(categorize("Something new", -1), "other");
});
test("summary adds sales, fees, net, payouts and latest balance", () => {
  const t = 1_800_000_000;
  const e = [
    { description: "Payment for Order #1", amount: 10000, create_date: t, currency: "USD", balance: 10000 },
    { description: "Transaction fee", amount: -650, create_date: t + 10, currency: "USD", balance: 9350 },
    { description: "Listing fee", amount: -20, create_date: t + 20, currency: "USD", balance: 9330 },
    { description: "Deposit to bank", amount: -9000, create_date: t + 30, currency: "USD", balance: 330 },
    { description: "Old line", amount: 999, create_date: t - 99999999, currency: "USD" },
  ];
  const s = summarize(e, t - 100, t + 100);
  assert.equal(s.totals.sales, 100);
  assert.ok(Math.abs(s.totals.fees - 6.7) < 1e-9);
  assert.ok(Math.abs(s.totals.net - 93.3) < 1e-9);
  assert.equal(s.totals.payoutTotal, 90);
  assert.equal(s.balance, 3.3);
  assert.equal(s.days.length, 1);
});
test("web trends keeps only readable items and real source links", async () => {
  process.env.GEMINI_API_KEY = "k";
  const answer = { items: [{ name: "Moissanite solitaire", type: "ring", why: "Popular as lab-grown alternative.", materials: "silver", keywords: ["moissanite ring"] }, { name: "" }], summary: "Short." };
  const f = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "```json\n" + JSON.stringify(answer) + "\n```" }] }, groundingMetadata: { groundingChunks: [{ web: { uri: "https://example.com/a", title: "A" } }, { web: { uri: "javascript:alert(1)", title: "bad" } }] } }] }) });
  const out = await webTrends("world", f);
  assert.equal(out.items.length, 1);
  assert.deepEqual(out.sources.map((s) => s.url), ["https://example.com/a"]);
  await assert.rejects(webTrends("mars", f), /listed region/);
});
