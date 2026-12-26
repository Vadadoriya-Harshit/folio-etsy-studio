// Makes 50 fake product folders for load and timing tests. Nothing here is a real product photo:
// the pictures are drawn by this script, so there is nothing to protect and nothing to upload to Etsy.
//   node scripts/make-test-products.mjs              -> ./test-products  (50 folders, phone-size photos)
//   node scripts/make-test-products.mjs --count 20 --small --out D:\tests
import sharp from "sharp";
import { mkdirSync, writeFileSync, copyFileSync, readFileSync, appendFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]?.startsWith("--") || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const COUNT = Number(arg("count", 50)), OUT = String(arg("out", "test-products")), SMALL = arg("small", false) === true;
const here = dirname(fileURLToPath(import.meta.url));
const clips = join(here, "..", "samples", "test-videos");

// small seeded random so the same run always gives the same folders
let seed = 20261226;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const styles = ["Oval", "Round", "Pear", "Marquise", "Emerald Cut", "Princess", "Cushion", "Heart", "Radiant", "Vintage", "Minimal", "Bridal", "Art Deco", "Twisted", "Stackable", "Eternity", "Cluster", "Trilogy", "Floral", "Celtic"];
const stones = ["Moissanite", "CZ", "Lab Grown", "Moissanite", "CZ"];
const kinds = [
  ["Ring", ["1-2gm", "3-4gm", "6-7gm", "7-10gm", ""]],
  ["Ring", ["3-4gm", "6-7gm", ""]],
  ["Ring Set", [""]],
  ["Stud Earrings", ["1-2gm", "3-4gm"]],
  ["Hoop Earrings", ["3-4gm", "6-7gm"]],
  ["Pendant Necklace", ["1-2gm", "3-4gm"]],
  ["Tennis Bracelet", ["6-7gm", "7-10gm"]],
];
const names = new Set();
function folderName(i) {
  for (;;) {
    const [kind, w] = kinds[i % kinds.length];
    const n = [pick(styles), pick(stones), kind, pick(w)].filter(Boolean).join(" ");
    if (!names.has(n)) { names.add(n); return n; }
    if (names.size > 400) return n + " " + i;
  }
}

const sizes = SMALL ? [[1200, 900]] : [[1600, 1200], [3000, 2250], [4000, 3000], [3000, 4000]];
const palette = ["#7c3aed", "#0ea5e9", "#10b981", "#f43f5e", "#f59e0b", "#64748b"];
async function drawPhoto(file, w, h, n, kind) {
  const c = pick(palette), c2 = pick(palette), cx = w / 2, cy = h / 2, r = Math.min(w, h) * (0.14 + rnd() * 0.08);
  const shape = /Ring/.test(kind)
    ? `<circle cx="${cx}" cy="${cy + r * 0.5}" r="${r}" fill="none" stroke="#e8c36a" stroke-width="${r * 0.18}"/><polygon points="${cx - r * 0.5},${cy - r * 0.9} ${cx + r * 0.5},${cy - r * 0.9} ${cx + r * 0.75},${cy - r * 0.55} ${cx},${cy - r * 0.05} ${cx - r * 0.75},${cy - r * 0.55}" fill="${c}" stroke="#fff" stroke-width="${r * 0.03}"/>`
    : /Earrings/.test(kind)
      ? [-1, 1].map((s) => `<circle cx="${cx + s * r * 1.1}" cy="${cy}" r="${r * 0.55}" fill="${c}" stroke="#e8c36a" stroke-width="${r * 0.1}"/>`).join("")
      : /Pendant/.test(kind)
        ? `<path d="M${cx - r * 1.6} ${cy - r * 1.2} Q${cx} ${cy + r * 0.6} ${cx + r * 1.6} ${cy - r * 1.2}" fill="none" stroke="#e8c36a" stroke-width="${r * 0.05}"/><circle cx="${cx}" cy="${cy + r * 0.35}" r="${r * 0.45}" fill="${c}"/>`
        : `<rect x="${cx - r * 1.6}" y="${cy - r * 0.25}" width="${r * 3.2}" height="${r * 0.5}" rx="${r * 0.25}" fill="none" stroke="#e8c36a" stroke-width="${r * 0.1}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}" stop-opacity=".35"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${shape}<text x="${w * 0.04}" y="${h * 0.95}" font-size="${h * 0.04}" font-family="sans-serif" fill="#333">TEST ${n}</text></svg>`;
  // noise makes the file as heavy as a real phone photo (a flat picture would compress to almost nothing)
  const noise = await sharp({ create: { width: w, height: h, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: SMALL ? 14 : 40 } } }).jpeg({ quality: 80 }).toBuffer();
  await sharp(Buffer.from(svg)).composite([{ input: noise, blend: SMALL ? "soft-light" : "overlay" }]).jpeg({ quality: 92 }).toFile(file);
}

if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
// a valid MP4 padded past the 14 MB video limit: used to test the "video skipped" warning
const big = join(OUT, ".big-video.mp4");
copyFileSync(join(clips, "clip-medium.mp4"), big);
const pad = 16 * 1024 * 1024 - readFileSync(big).length;
const box = Buffer.alloc(8); box.writeUInt32BE(pad + 8, 0); box.write("free", 4);
appendFileSync(big, Buffer.concat([box, Buffer.alloc(pad)]));

const jobs = [], plan = [];
for (let i = 1; i <= COUNT; i++) {
  const name = folderName(i - 1), kind = kinds[(i - 1) % kinds.length][0];
  const dir = join(OUT, String(i).padStart(2, "0") + " " + name);
  mkdirSync(dir);
  const photos = [1, 3, 5, 8, 2, 6, 4, 10, 5, 7][i % 10] ;
  const video = i === 13 ? "big" : i % 5 === 0 ? "small" : i % 7 === 0 ? "medium" : "";
  plan.push(`${String(i).padStart(2, "0")} ${name} · ${photos} photos${video ? " · video " + video : ""}${i === 20 ? " · + notes.txt" : ""}`);
  for (let p = 1; p <= photos; p++) {
    const [w, h] = pick(sizes);
    jobs.push(() => drawPhoto(join(dir, `photo-${p}.jpg`), w, h, `${i}-${p}`, kind));
  }
  if (video === "big") copyFileSync(big, join(dir, "video.mp4"));
  else if (video) copyFileSync(join(clips, `clip-${video}.mp4`), join(dir, "video.mp4"));
  if (i === 20) writeFileSync(join(dir, "notes.txt"), "This file is not a photo. The app should skip it with a warning.");
}
rmSync(big);
let done = 0;
async function lane() { while (jobs.length) { await jobs.shift()(); if (++done % 20 === 0) console.log(done + " photos made"); } }
const t0 = Date.now();
await Promise.all([lane(), lane(), lane()]);
writeFileSync(join(OUT, "_plan.txt"), plan.join("\n") + "\n");
console.log(`\nDone in ${Math.round((Date.now() - t0) / 1000)}s: ${COUNT} folders in "${OUT}" (list in _plan.txt).`);
console.log("Videos: every 5th folder has a small clip, every 7th a medium one, folder 13 a 16 MB clip (must be skipped), folder 20 has a notes.txt (must be skipped).");
