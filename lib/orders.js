import { z } from "zod";
import { apiHeader } from "./etsy-app.js";

async function etsy(path, access, app, body) {
  const r = await fetch("https://api.etsy.com/v3/application/shops/" + path, {
    method: body ? "POST" : "GET",
    headers: { "x-api-key": apiHeader(app), authorization: "Bearer " + access },
    body: body && new URLSearchParams(body),
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
    redirect: "error",
  }).catch(() => null);
  if ([401, 403].includes(r?.status))
    throw Error("Reconnect Etsy and allow access to orders.");
  if (!r?.ok)
    throw Error(body ? "Tracking not confirmed. Check Etsy Shop Manager before retrying." : "Etsy orders unavailable. Try again.");
  return r.json();
}
export const history = (r) => ({
  ...simplify(r),
  created: r.created_timestamp ?? r.create_timestamp ?? 0,
  shipped: !!r.is_shipped,
  canceled: !!r.is_canceled,
});
export const simplify = (r) => ({
  id: String(r.receipt_id),
  buyer: r.name || "",
  address: r.formatted_address || "",
  total: r.grandtotal ? r.grandtotal.amount / r.grandtotal.divisor + " " + r.grandtotal.currency_code : "",
  note: r.message_from_buyer || "",
  items: (r.transactions || []).map((t) => ({
    title: t.title,
    sku: t.sku || "",
    quantity: t.quantity,
    options: (t.variations || []).map((v) => v.formatted_name + ": " + v.formatted_value).join(", "),
    shipBy: t.expected_ship_date ? new Date(t.expected_ship_date * 1000).toISOString().slice(0, 10) : "",
  })),
});
const shipment = z.object({
  id: z.string().regex(/^\d{1,20}$/),
  tracking: z.string().trim().regex(/^[A-Za-z0-9 -]{4,60}$/, "Check the tracking number."),
  carrier: z.string().trim().min(2).max(40),
  confirm: z.literal(true),
});
// Buyer details are fetched live and never stored.
// The seller's own WhatsApp number (WHATSAPP_TO) lets the Orders page open a ready chat when the Meta API is not set up.
export async function orders(access, account, app, body) {
  const r = await run(access, account, app, body);
  return r?.orders ? { ...r, whatsapp: String(process.env.WHATSAPP_TO || "").replace(/\D/g, "") } : r;
}
async function run(access, account, app, body) {
  if (body.op === "ship") {
    const s = shipment.parse(body);
    await etsy(account.id + "/receipts/" + s.id + "/tracking", access, app, {
      tracking_code: s.tracking,
      carrier_name: s.carrier,
    });
    return { shipped: s.id };
  }
  if (body.op === "history") {
    const from = Math.floor(Number(body.from)) || Math.floor(Date.now() / 1000) - 90 * 86400,
      to = Math.floor(Number(body.to)) || Math.floor(Date.now() / 1000);
    const list = [];
    for (let offset = 0; offset < 500; offset += 100) {
      const page = await etsy(
        `${account.id}/receipts?was_paid=true&limit=100&offset=${offset}&min_created=${from}&max_created=${to}&sort_on=created&sort_order=desc`,
        access,
        app,
      );
      list.push(...page.results);
      if (page.results.length < 100 || list.length >= page.count) return { orders: list.map(history) };
    }
    return { orders: list.map(history), more: true };
  }
  const page = await etsy(
    account.id + "/receipts?was_paid=true&was_shipped=false&was_canceled=false&limit=100&sort_on=created&sort_order=desc",
    access,
    app,
  );
  return { orders: page.results.map(simplify), more: page.count > page.results.length };
}
