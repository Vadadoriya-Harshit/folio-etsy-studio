// Estimate only. US rates from June 2026: listing $0.20, transaction 6.5%, payment 3% + $0.25.
// Other countries, ads, currency conversion, tax and shipping change the real numbers.
export function fees(price) {
  const p = Number(price);
  if (!(p > 0)) return null;
  const total = 0.2 + p * 0.065 + p * 0.03 + 0.25;
  return { fees: Math.round(total * 100) / 100, keep: Math.round((p - total) * 100) / 100 };
}
