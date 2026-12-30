import { v2 as cloud } from "cloudinary";
import { random } from "./store.js";
function enabled() {
  const {
    CLOUDINARY_CLOUD_NAME: cloud_name,
    CLOUDINARY_API_KEY: api_key,
    CLOUDINARY_API_SECRET: api_secret,
  } = process.env;
  if (![cloud_name, api_key, api_secret].some((v) => v?.trim())) return false;
  if (!cloud_name?.trim() || !api_key?.trim() || !api_secret?.trim())
    throw Error("Incomplete media configuration");
  cloud.config({ cloud_name, api_key, api_secret, secure: true });
  return true;
}
export async function storePhoto(db, owner, bytes) {
  const _id = random();
  const doc = { _id, owner };
  if (enabled()) {
    const public_id = "folio/" + owner + "/" + _id;
    try {
      await new Promise((resolve, reject) =>
        cloud.uploader
          .upload_stream(
            {
              public_id,
              type: "authenticated",
              resource_type: "image",
              overwrite: false,
            },
            (err) => (err ? reject(err) : resolve()),
          )
          .end(bytes),
      );
    } catch (err) {
      throw Object.assign(new Error("Cloudinary upload failed"), {
        name: "CloudUploadError",
        status: err?.http_code,
      });
    }
    doc.asset = public_id;
  } else doc.bytes = bytes;
  try {
    await db.collection("photos").insertOne(doc);
  } catch (err) {
    if (doc.asset)
      await cloud.uploader.destroy(doc.asset, { type: "authenticated" });
    throw err;
  }
  return _id;
}
export async function readPhoto(db, owner, _id) {
  const photo = await db.collection("photos").findOne({ owner, _id });
  if (!photo) throw Error("Missing photo");
  if (!photo.asset) return Buffer.from(photo.bytes.buffer);
  if (!enabled()) throw Error("Missing Cloudinary credentials");
  const url = cloud.url(photo.asset, {
    type: "authenticated",
    format: "jpg",
    sign_url: true,
    secure: true,
  });
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Missing photo");
  return Buffer.from(await response.arrayBuffer());
}
export async function removePhotos(db, owner, keys) {
  for (const _id of keys) {
    const photo = await db.collection("photos").findOne({ owner, _id });
    if (photo?.asset) {
      if (!enabled()) throw Error("Missing credentials");
      await cloud.uploader.destroy(photo.asset, {
        type: "authenticated",
        invalidate: true,
      });
    }
    await db.collection("photos").deleteOne({ owner, _id });
  }
}

// Product IDs and photo keys are unique per import. Read only remote references,
// never the image bytes. Retain failed Cloudinary references for recovery.
export async function removePhotoBatch(db, owner, keys) {
  const photos = db.collection("photos");
  const ids = [...new Set(keys)];
  let failed = 0;
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    const remote = await photos.find(
      { owner, _id: { $in: part }, asset: { $exists: true } },
      { projection: { asset: 1 } },
    ).toArray();
    const keep = new Set();
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, remote.length) }, async () => {
      while (next < remote.length) {
        const { _id, asset } = remote[next++];
        try {
          if (!enabled()) throw Error("Missing credentials");
          const result = await cloud.uploader.destroy(asset, { type: "authenticated", invalidate: true });
          if (!["ok", "not found"].includes(result?.result)) keep.add(_id);
        } catch {
          keep.add(_id);
        }
      }
    }));
    failed += keep.size;
    const cleared = part.filter(id => !keep.has(id));
    if (cleared.length) await photos.deleteMany({ owner, _id: { $in: cleared } });
  }
  return failed;
}
