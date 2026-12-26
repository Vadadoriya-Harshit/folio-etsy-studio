import test from "node:test";
import assert from "node:assert/strict";
import { filterOrders, buildReport, matches, waLink, countryOf } from "../lib/order-share.js";
const mk = (id, extra = {}) => ({
  id, buyer: "Anna Li", address: "Anna Li\n1 Main St\nToronto ON\nCanada", total: "120 USD", note: "gift *wrap*", created: 1766700000 + Number(id),
  shipped: false, canceled: false,
  items: [{ title: "Oval Moissanite Ring", sku: "R" + id, quantity: 1, options: "Metal: 14K, Stone: CZ", shipBy: "2026-12-30" }],
  ...extra,
});
const list = [mk("1"), mk("2", { buyer: "Bob Ray", address: "Bob\n2 Elm\nAustin TX\nUnited States", shipped: true }), mk("3", { canceled: true })];
test("search handles words, fields and several filters together", () => {
  assert.equal(countryOf(list[0]), "Canada");
  assert.ok(matches(list[0], "ring toronto"));
  assert.ok(matches(list[1], "sku:r2 country:united"));
  assert.ok(!matches(list[0], "sku:r2"));
  assert.deepEqual(filterOrders(list, { status: "open" }).map((o) => o.id), ["1"]);
  assert.deepEqual(filterOrders(list, { country: "United States" }).map((o) => o.id), ["2"]);
  assert.deepEqual(filterOrders(list, { status: "all", sort: "old" }).map((o) => o.id), ["1", "2", "3"]);
});
test("report keeps every order, cuts between orders and numbers the parts", () => {
  const one = buildReport(list.slice(0, 1), { address: true }, 1200, new Date("2026-12-26"));
  assert.equal(one.length, 1);
  assert.match(one[0], /\*Order #1\*/);
  assert.match(one[0], /Ship to:\nAnna Li/);
  assert.match(one[0], /Note: gift wrap/, "stars removed so bold does not break");
  const many = buildReport(Array.from({ length: 30 }, (_, i) => mk(String(i + 1))), {}, 600);
  assert.ok(many.length > 1 && many[0].startsWith("(1/" + many.length + ")"));
  const text = many.join("\n");
  for (let i = 1; i <= 30; i++) assert.ok(text.includes("#" + i + "*"), "order " + i + " present");
  assert.ok(many.every((p) => p.length <= 700));
});
test("wa.me link uses digits only and encodes the text", () => {
  assert.equal(waLink("+91 98765-43210", "a b\nc"), "https://wa.me/919876543210?text=a%20b%0Ac");
  assert.equal(waLink("", "x"), "https://wa.me/?text=x");
});
