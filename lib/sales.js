import { apiHeader } from "./etsy-app.js";
export const day = 86400;
export function visible(item, shop, connected) {
  return (
    item.shop?.id === shop &&
    !(
      connected &&
      (item.demo ||
        item.practice ||
        (item.sandbox && item.practice === undefined))
    )
  );
}
export function aggregate(receipts, currency, end, partial = false) {
  const days = Array.from({ length: 90 }, (_, i) => ({
    date: end - (89 - i) * day,
    orders: 0,
    units: 0,
    gross: 0,
    products: {},
  }));
  const seen = new Set();
  let skipped = 0;
  for (const r of receipts) {
    if (
      !r.is_paid ||
      r.is_canceled ||
      /cancel/i.test(r.status) ||
      seen.has(r.receipt_id)
    )
      continue;
    seen.add(r.receipt_id);
    const index = Math.floor(
      ((r.create_timestamp ?? r.created_timestamp) - days[0].date) / day,
    );
    if (index < 0 || index >= 90) continue;
    const d = days[index];
    if (
      !d ||
      !r.transactions?.length ||
      r.transactions.some(
        (t) =>
          !Number.isInteger(t.quantity) ||
          t.quantity < 1 ||
          t.price?.currency_code !== currency ||
          !Number.isFinite(t.price.amount) ||
          !(t.price.divisor > 0),
      )
    ) {
      skipped++;
      continue;
    }
    d.orders++;
    for (const t of r.transactions) {
      let key = "id" + (t.listing_id || "unknown");
      let p = (d.products[key] ??= {
        title: t.listing_id ? t.title : "Other sales",
        units: 0,
        gross: 0,
      });
      const gross = (t.price.amount / t.price.divisor) * t.quantity;
      p.units += t.quantity;
      p.gross += gross;
      d.units += t.quantity;
      d.gross += gross;
    }
  }
  return { days, currency, partial, skipped };
}
export async function sales(access, account, app) {
  const end = Math.floor(Date.now() / 1000 / day) * day;
  const receipts = [];
  const signal = AbortSignal.timeout(24000);
  for (let offset = 0; offset < 1000; offset += 100) {
    const params = new URLSearchParams({
      min_created: end - 89 * day,
      was_paid: true,
      was_canceled: false,
      limit: 100,
      offset,
      sort_on: "created",
      sort_order: "desc",
    });
    const r = await fetch(
      "https://api.etsy.com/v3/application/shops/" +
        account.id +
        "/receipts?" +
        params,
      {
        headers: {
          "x-api-key": apiHeader(app),
          authorization: "Bearer " + access,
        },
        signal,
        cache: "no-store",
        redirect: "error",
      },
    ).catch(() => null);
    if ([401, 403].includes(r?.status))
      throw Error("Reconnect Etsy and allow access to orders to see sales.");
    if (!r?.ok) throw Error("Etsy sales unavailable. Try refreshing later.");
    const page = await r.json();
    if (!Array.isArray(page.results))
      throw Error("Etsy order data unavailable.");
    receipts.push(...page.results);
    if (page.results.length < 100 || receipts.length >= page.count)
      return aggregate(receipts, account.currency, end);
  }
  return aggregate(receipts, account.currency, end, true);
}
