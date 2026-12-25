// Studio price sheet. Each band: Silver, 10K, 14K, 18K × CZ, Moissanite, Lab grown.
export const metals = ["Silver", "10K Gold", "14K Gold", "18K Gold"];
export const stones = ["CZ", "Moissanite", "Lab Grown"];
export const bands = {
  "1-2g": ["1–2 gm", "60,120,300,400,500,700,600,700,1000,800,900,1300"],
  "3-4g": ["3–4 gm", "80,150,400,500,600,800,700,800,1200,900,1000,1500"],
  "6-7g": ["6–7 gm", "120,250,500,600,700,1000,800,900,1400,1000,1100,1700"],
  "7-10g": ["7–10 gm", "150,300,600,700,800,1200,900,1000,1500,1100,1200,1800"],
  set: ["Ring set", "150,300,600,700,800,1200,900,1000,1500,1100,1200,1800"],
};
export const rates = (chart) => String(chart).split(",").map(Number);
export const lowest = (chart) => {
  const list = rates(chart).filter((n) => n > 0);
  return list.length ? String(Math.min(...list)) : "";
};
export function detect(path) {
  if (/ring[\s_-]*set/i.test(path)) return "set";
  const m = /(?<!\d)(1[\s_-]+2|3[\s_-]+4|6[\s_-]+7|7[\s_-]+10)[\s_-]*g/i.exec(path);
  return m ? m[1].replace(/[\s_-]+/, "-") + "g" : "";
}
// "auto" becomes the band named in the folder path; unknown names stay "auto" and need a choice.
export function applyChart(d, path) {
  if (d.type === "Digital") return;
  if (d.chart === "auto") d.chart = bands[detect(path)]?.[1] || "auto";
  if (d.chart && d.chart !== "auto") d.price = lowest(d.chart);
}
// Gemini may only choose one of the sheet's own bands; the prices always come from the sheet.
export const bandKeys = Object.keys(bands);
export function guess(band) {
  const key = String(band || "").trim().toLowerCase().replace(/\s+/g, "");
  const hit = bandKeys.find((k) => k === key);
  return hit ? { key: hit, label: bands[hit][0], chart: bands[hit][1], price: lowest(bands[hit][1]) } : null;
}
