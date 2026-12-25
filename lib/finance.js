import { apiHeader } from "./etsy-app.js";
import { sales } from "./sales.js";
import { shown } from "./errors.js";

const DAY = 86400;
export const CATS = {
  sales: "Sales",
  listing: "Listing fees",
  transaction: "Transaction fees",
  processing: "Payment processing",
  ads: "Etsy Ads",
  labels: "Shipping labels",
  refund: "Refunds",
  tax: "Tax",
  payout: "Payouts to bank",
  other: "Other",
};
// Etsy describes each ledger line in words, so the group is guessed from the text.
export function categorize(description, amount) {
  const d = String(description || "").toLowerCase();
  if (/deposit|payout|transfer to|sent to (your )?bank/.test(d) && amount < 0) return "payout";
  if (/refund|reversal|chargeback/.test(d)) return "refund";
  if (/listing fee|renew/.test(d)) return "listing";
  if (/transaction fee/.test(d)) return "transaction";
  if (/processing fee|payment processing/.test(d)) return "processing";
  if (/etsy ads|offsite|advertis|promoted/.test(d)) return "ads";
  if (/shipping label|postage|label/.test(d)) return "labels";
  if (/\b(tax|vat|gst)\b/.test(d)) return "tax";
  if (amount > 0 && /(payment|sale|order|receipt|credit)/.test(d)) return "sales";
  return "other";
}
const fees = ["listing", "transaction", "processing", "ads", "labels"];
export function summarize(entries, from, to) {
  const total = Object.fromEntries(Object.keys(CATS).map((k) => [k, 0]));
  const days = new Map();
  const payouts = [];
  let balance = null, balanceAt = 0, currency = "";
  for (const x of entries) {
    const amount = (Number(x.amount) || 0) / 100;
    const at = x.create_date || x.created_timestamp || 0;
    if (!at || at < from || at > to) continue;
    currency ||= x.currency || "";
    const cat = categorize(x.description, amount);
    total[cat] += amount;
    const key = Math.floor(at / DAY) * DAY;
    const d = days.get(key) || { date: key, sales: 0, fees: 0 };
    if (cat === "sales") d.sales += amount;
    if (fees.includes(cat)) d.fees += -amount;
    days.set(key, d);
    if (cat === "payout") payouts.push({ date: at, amount: -amount, note: String(x.description || "").slice(0, 80) });
    if (x.balance != null && at >= balanceAt) { balance = Number(x.balance) / 100; balanceAt = at; }
  }
  const feeTotal = fees.reduce((a, k) => a - total[k], 0);
  return {
    currency,
    totals: { ...total, fees: feeTotal, net: total.sales - feeTotal + total.refund, payoutTotal: -total.payout },
    days: [...days.values()].sort((a, b) => a.date - b.date),
    payouts: payouts.sort((a, b) => b.date - a.date).slice(0, 50),
    balance,
  };
}
async function ledger(access, account, app, from, to, fetcher) {
  const out = [];
  for (let offset = 0; offset < 1500; offset += 100) {
    const r = await fetcher(
      `https://api.etsy.com/v3/application/shops/${account.id}/payment-account/ledger-entries?min_created=${from}&max_created=${to}&limit=100&offset=${offset}`,
      { headers: { "x-api-key": apiHeader(app), authorization: "Bearer " + access }, signal: AbortSignal.timeout(24000), cache: "no-store", redirect: "error" },
    ).catch(() => null);
    if ([401, 403].includes(r?.status)) throw shown("Reconnect Etsy and allow access to payments (transactions).");
    if (r?.status === 404) throw shown("Etsy payments are not available for this shop or country.");
    if (!r?.ok) throw shown("Etsy payment data unavailable. Try again later.");
    const page = await r.json();
    out.push(...(page.results || []));
    if ((page.results || []).length < 100 || out.length >= (page.count ?? Infinity)) return { entries: out, partial: false };
  }
  return { entries: out, partial: true };
}
export async function finance(access, account, app, body = {}, fetcher = fetch) {
  const range = [30, 90, 365].includes(Number(body.range)) ? Number(body.range) : 90;
  const to = Math.floor(Date.now() / 1000),
    from = to - range * DAY;
  const [l, s] = await Promise.allSettled([ledger(access, account, app, from, to, fetcher), range <= 90 ? sales(access, account, app) : Promise.reject(shown("Gross sales are shown for up to 90 days."))]);
  if (l.status === "rejected") throw l.reason;
  const sum = summarize(l.value.entries, from, to);
  const gross = s.status === "fulfilled" ? s.value.days.filter((d) => d.date >= from - DAY).reduce((a, d) => a + d.gross, 0) : null;
  return { range, at: Date.now(), partial: l.value.partial, gross, grossNote: s.status === "rejected" ? s.reason.message : "", labels: CATS, ...sum };
}
