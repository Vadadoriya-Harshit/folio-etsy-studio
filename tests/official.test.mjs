import test from "node:test";
import assert from "node:assert/strict";
import { inventory } from "../lib/jewellery.js";
import { officialize } from "../lib/official.js";

test("sizes use Etsy ids only when every value matches", () => {
  const inv = inventory(
    {
      kind: "Ring",
      axes: [{ name: "Size", values: ["US 3", "US 3.5"] }],
      rows: [
        { sku: "a", price: 10, stock: 1 },
        { sku: "b", price: 12, stock: 1 },
      ],
    },
    "1",
  );
  const prop = {
    property_id: 900,
    name: "Ring size",
    supports_variations: true,
    scales: [{ scale_id: 5, display_name: "US/Canada" }],
    possible_values: [
      { value_id: 1, name: "3", scale_id: 5 },
      { value_id: 2, name: "3 1/2", scale_id: 5 },
    ],
  };
  const out = officialize(inv, [prop]);
  assert.deepEqual(out.price_on_property, [900]);
  assert.deepEqual(out.products[1].property_values[0].value_ids, [2]);
  prop.possible_values.pop();
  assert.equal(officialize(inv, [prop]).products[0].property_values[0].property_id, 513);
});
