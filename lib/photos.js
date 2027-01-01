import sharp from "sharp";
sharp.cache(false);
import { apiHeader } from "./etsy-app.js";
import { photoFlagsOf } from "./photocheck.js";
import { shown } from "./errors.js";

const BASE = "https://api.etsy.com/v3/application/";
export const MAX_PHOTOS = 10;
const hdr = (access, app) => ({ "x-api-key": apiHeader(app), authorization: "Bearer " + access });
async function json(url, access, app) {
  const r = await fetch(BASE + url, { headers: hdr(access, app), signal: AbortSignal.timeout(24000), cache: "no-store", redirect: "error" }).catch(() => null);
  if ([401, 403].includes(r?.status)) throw shown("Reconnect Etsy and allow access to listings.");
  if (!r?.ok) throw shown("Etsy photos unavailable. Try again.");
  return r.json();
}
export async function owned(access, account, app, id) {
  const l = await json("listings/" + id, access, app);
  if (String(l.shop_id) !== String(account.id)) throw shown("That listing is not in your shop.");
  return l;
}
export async function photos(access, account, app, id) {
  await owned(access, account, app, id);
  const r = await json(`listings/${id}/images`, access, app);
  return (r.results || []).map((i) => ({ id: String(i.listing_image_id), rank: i.rank, thumb: i.url_170x135 || i.url_75x75 || "", big: i.url_570xN || i.url_170x135 || "" }));
}
// One photo: rotate, shrink, flatten to JPEG. Re-encoding drops GPS and camera data, which protects the seller's privacy.
export async function prepare(file) {
  if (!file?.size || file.size > 10 * 1048576) throw shown("A photo is empty or larger than 10 MB.");
  const raw = Buffer.from(await file.arrayBuffer());
  const warnings = photoFlagsOf(raw);
  let meta;
  try {
    const src = sharp(raw, { limitInputPixels: 60000000 });
    meta = await src.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format)) throw shown();
    const out = await src.rotate().resize(3000, 3000, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).jpeg({ quality: 91 }).toBuffer();
    if (Math.min(meta.width, meta.height) < 1000) warnings.push("small photo, Etsy recommends at least 2000 pixels on the long side");
    return { bytes: out, warnings };
  } catch {
    throw shown("Use JPEG, PNG or WebP photos.");
  }
}
export async function addPhotos(access, account, app, id, files, mine, send = fetch) {
  if (mine !== true) throw shown("Confirm that these photos are yours, or that you have permission to use them.");
  const have = (await photos(access, account, app, id)).length;
  if (!files.length) throw shown("Choose at least one photo.");
  if (have + files.length > MAX_PHOTOS) throw shown(`Etsy allows ${MAX_PHOTOS} photos. This listing has ${have}, so you can add ${Math.max(0, MAX_PHOTOS - have)} more.`);
  const warnings = [];
  const ready = [];
  for (const f of files) {
    const p = await prepare(f);
    warnings.push(...p.warnings);
    ready.push(p.bytes);
  }
  let n = 0;
  for (const bytes of ready) {
    const form = new FormData();
    form.set("image", new Blob([bytes], { type: "image/jpeg" }), "photo.jpg");
    const r = await send(`${BASE}shops/${account.id}/listings/${id}/images`, { method: "POST", headers: hdr(access, app), body: form, signal: AbortSignal.timeout(45000), redirect: "error" }).catch(() => null);
    if (!r?.ok) throw shown(`Etsy accepted ${n} of ${ready.length} photos` + (r ? " (HTTP " + r.status + ")" : "") + ". Check the listing in Shop Manager.");
    n++;
  }
  return { added: n, warnings: [...new Set(warnings)] };
}

export async function removeListingPhoto(access, account, app, id, image, confirmed, send = fetch) {
  if (confirmed !== true || !/^\d{1,20}$/.test(id) || !/^\d{1,20}$/.test(image))
    throw shown("Confirm the listing and photo first.");
  const current = await photos(access, account, app, id);
  if (current.length <= 1) throw shown("Keep at least one listing photo.");
  if (!current.some(p => p.id === image)) throw shown("Photo changed. Reopen the listing.");
  const result = await send(BASE + "shops/" + account.id + "/listings/" + id + "/images/" + image, {
    method: "DELETE", headers: hdr(access, app), redirect: "error", signal: AbortSignal.timeout(24000)
  }).catch(()=>null);
  if ([401,403].includes(result?.status)) throw shown("Etsy denied photo removal. Check listing permissions in Shop Manager.");
  if (!result?.ok) throw shown("Could not confirm removal. Check Etsy before trying again.");
  return current.filter(p=>p.id!==image);
}
