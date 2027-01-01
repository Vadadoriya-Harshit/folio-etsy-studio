import { Unzip, UnzipInflate } from "fflate";
const image = /\.(png|jpe?g|jfif|webp)$/i;
const video = /\.(mp4|mov|m4v)$/i;
const otherVideo = /\.(avi|mpe?g|3gp|flv|wmv|mkv|webm)$/i;
export const VIDEO_MAX = 14 * 1024 * 1024;
const otherPhoto = /\.(heic|heif|avif|gif|tiff?|bmp|raw|cr2|nef|dng)$/i;
const cover = /(?:^|[ _.-])(cover|main|front|hero|primary)(?:[ _.-]|$)/i;
export function groups(entries) {
  const folders = new Map();
  for (const { file, path } of entries) {
    const parts = path.replaceAll("\\", "/").split("/").filter(Boolean);
    if (parts.some((p) => p.startsWith(".") || p === "__MACOSX")) continue;
    const name = parts.pop() || "";
    if (!parts.length && !name) continue;
    const key = parts.join("/") || name.replace(/\.[^.]*$/, "");
    if (!folders.has(key))
      folders.set(key, { path: key, images: [], error: "", ignored: [] });
    const row = folders.get(key);
    if (!name || !file) continue;
    if (image.test(name)) row.images.push(file);
    else if (name === "product.json" && file.size <= 16000) row.info = file;
    else if (/\.pdf$/i.test(name)) {
      if (row.pdf) row.error = "Only one PDF per folder";
      row.pdf = file;
    } else if (video.test(name)) {
      if (!row.video) row.video = file;
      else row.ignored.push(name + " (only one video per listing)");
    } else if (otherVideo.test(name))
      row.ignored.push(name + " (convert to MP4 to upload it)");
    else if (otherPhoto.test(name))
      row.error = "Unsupported photo format: " + name + " · save it as JPG or PNG";
    else if (!/\.(json|csv|txt|db|ini)$/i.test(name) && !/^(thumbs\.db|desktop\.ini)$/i.test(name))
      row.ignored.push(name); // videos and other non-photo files are skipped, not fatal
  }
  const rows = [...folders.values()];
  for (const row of rows) {
    row.images.sort(
      (a, b) =>
        Number(cover.test(b.name)) - Number(cover.test(a.name)) ||
        a.name.localeCompare(b.name, "en", { numeric: true }),
    );
    if (row.video && (!row.video.size || row.video.size > VIDEO_MAX)) {
      row.ignored.push(row.video.name + " (video over 14 MB, trim or compress it)");
      row.video = null;
    }
    if (!row.images.length) row.error ||= "Missing photos";
    if (row.images.length > 10) row.error = "More than 10 photos";
    // big photos are shrunk in the browser before upload, so only empty files and big PDFs fail here
    if (row.images.some((f) => !f.size) || (row.pdf && (!row.pdf.size || row.pdf.size > 8388608)))
      row.error = "Empty file or PDF over 8 MB";
  }
  return rows;
}
export async function dropped(transfer) {
  const roots = Array.from(transfer.items || [])
    .map((item) => item.webkitGetAsEntry?.())
    .filter(Boolean);
  if (!roots.length) return Array.from(transfer.files);
  const all = [];
  async function visit(entry) {
    if (entry.isFile) {
      const file = await new Promise((ok, fail) => entry.file(ok, fail));
      all.push({ file, path: entry.fullPath.slice(1) });
      return;
    }
    const reader = entry.createReader();
    let count = 0;
    for (;;) {
      const page = await new Promise((ok, fail) =>
        reader.readEntries(ok, fail),
      );
      if (!page.length) break;
      count += page.length;
      for (const child of page) await visit(child);
    }
    if (!count)
      all.push({ file: null, path: entry.fullPath.slice(1) + "/empty.txt" });
  }
  for (const root of roots) await visit(root);
  return all;
}
export async function collect(items, { archiveOnly = false } = {}) {
  const files = [];
  let size = 0,
    count = 0;
  for (const item of items) {
    const f = item.path ? item.file : item;
    if (!f || (archiveOnly && (item.path?.includes("/") || f.webkitRelativePath)) || !/\.zip$/i.test(f.name)) {
      files.push(
        item.path ? item : { file: f, path: f.webkitRelativePath || f.name },
      );
      continue;
    }
    if (f.size > 512 * 1024 * 1024)
      throw Error("Split ZIP files larger than 512 MB.");
    let index = 0,
      pending = 0;
    const directories = new Set(),
      parents = new Set();
    const archive = new Unzip((entry) => {
      const path = entry.name;
      const dir = path.split("/").slice(0, -1).filter(Boolean);
      if (path.endsWith("/")) {
        directories.add(dir.join("/"));
        dir.pop();
      }
      while (dir.length) {
        parents.add(dir.join("/"));
        dir.pop();
      }
      if (!archiveOnly && (
        path.endsWith("/") ||
        path.includes("__MACOSX") ||
        path.split("/").some((p) => p.startsWith("."))
      ))
        return;
      if (++count > 5000 || ![0, 8].includes(entry.compression))
        throw Error("ZIP has too many entries or unsupported compression.");
      let chunks = [];
      let length = 0,
        over = false;
      // photos are shrunk in the browser later, so they may be large here; a video bigger than the
      // 14 MB limit is dropped from memory at once and reported, instead of failing the whole ZIP
      const cap = archiveOnly ? Infinity : video.test(path) ? VIDEO_MAX : 60 * 1024 * 1024;
      pending++;
      entry.ondata = (error, chunk, last) => {
        if (error) throw Error("Corrupt ZIP entry");
        size += chunk.length;
        length += chunk.length;
        if (size > 512 * 1024 * 1024) throw Error("ZIP limit exceeded · 512 MB expanded.");
        if (length > cap && !over) {
          over = true;
          chunks = [];
        }
        if (!over) chunks.push(chunk);
        if (last) {
          pending--;
          // an empty file stands for "too large": the video rule reports it, a photo is flagged as empty
          files.push({ path, file: new File(over ? [] : chunks, path.split("/").pop()) });
        }
      };
      entry.start();
    });
    archive.register(UnzipInflate);
    const chunkSize = 256 * 1024;
    for (let pos = 0; pos < f.size; pos += chunkSize) {
      const b = new Uint8Array(await f.slice(pos, pos + chunkSize).arrayBuffer());
      archive.push(b, pos + b.length === f.size);
      if (++index % 10 === 0)
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (pending) throw Error("Truncated ZIP file.");
    if (archiveOnly) continue;
    for (const path of directories)
      if (path && !parents.has(path))
        files.push({ file: null, path: path + "/empty.txt" });
  }
  if (archiveOnly) return files;
  const rows = groups(files);
  if (!rows.length || rows.length > 500)
    throw Error("Choose 1–500 product folders per import.");
  return rows;
}
// Big photos are shrunk to 2400 px JPEG here (browser only): they upload 5 to 10 times faster and fit the 8 MB limit.
import { flagsOfText } from "./photocheck.js";
// The browser re-draws a big photo, which removes the file's own AI and credit tags. So the tags are read first.
export async function flagsOf(file) {
  try {
    return flagsOfText(new TextDecoder("latin1").decode(await file.slice(0, 524288).arrayBuffer()));
  } catch {
    return [];
  }
}
export async function shrink(file) {
  if (file.size <= 1.2 * 1024 * 1024 || typeof createImageBitmap !== "function") return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

// Share a small decode pool across folders. Keep original image order regardless
// of completion order, and read source metadata before discarding the original.
export function photoPreparer(signal, limit = 3) {
  let active = 0;
  const waiting = [];
  async function prepare(file) {
    if (active >= limit) await new Promise((resolve) => waiting.push(resolve));
    else active++;
    try {
      if (signal.aborted) throw signal.reason || new DOMException("Cancelled", "AbortError");
      const [flags, image] = await Promise.all([flagsOf(file), shrink(file)]);
      return { flags, image };
    } finally {
      if (waiting.length) waiting.shift()();
      else active--;
    }
  }
  return async (files) => {
    const photos = await Promise.all(files.map(prepare));
    return {
      flags: [...new Set(photos.flatMap((p) => p.flags))],
      imgs: photos.map((p) => p.image),
      imageFlags: photos.map((p) => p.flags),
    };
  };
}
