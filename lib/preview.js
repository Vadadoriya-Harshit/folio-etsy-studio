import { planPhoto } from "./single-photo.js";
import { variants } from "./jewellery.js";
import { product, transition } from "./model.js";

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++)
    binary += String.fromCharCode(bytes[i]);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function digestBytes(bytes) {
  if (globalThis.crypto?.subtle) {
    const buf = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return toBase64Url(new Uint8Array(buf));
  }
  let h1 = 0x811c9dc5,
    h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193);
    h2 = Math.imul(h2 ^ bytes[i], 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(36).padStart(7, "0") +
    (h2 >>> 0).toString(36).padStart(7, "0") +
    bytes.length.toString(36)
  );
}

const digestText = (text) => digestBytes(new TextEncoder().encode(text));
const normalizeDesc = (text) => String(text || "").trim().toLowerCase();

function hasDuplicateDescription(items, row) {
  const target = normalizeDesc(row.description);
  return items.some(
    (x) =>
      x.id !== row.id &&
      x.demo === row.demo &&
      x.practice === row.practice &&
      normalizeDesc(x.description) === target,
  );
}

function isSupportedImage(file) {
  return (
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    /\.(jpe?g|png|webp)$/i.test(file.name || "")
  );
}

/**
 * Creates an in-memory studio session for browser preview mode when server
 * database/auth configuration is absent or unreachable.
 */
export function createPreviewSession(initial = {}) {
  const shop = initial.shop?.name
    ? structuredClone(initial.shop)
    : { id: "", name: "My Studio", currency: "USD" };
  const callback = initial.callback || "";
  const config = initial.config ? structuredClone(initial.config) : null;
  let items = Array.isArray(initial.items) ? structuredClone(initial.items) : [];
  const photos = new Map();

  function list() {
    return {
      preview: true,
      items: structuredClone(items),
      live: false,
      shop: structuredClone(shop),
      ai: false,
      connected: false,
      configured: false,
      callback,
      gated: false,
      config,
    };
  }

  async function upload(form) {
    if (!(form instanceof FormData)) throw Error("Invalid upload request.");
    const files = form.getAll("images");
    if (!files.length || files.length > 10)
      throw Error("Choose 1–10 images.");

    let rawProduct;
    try {
      rawProduct = JSON.parse(form.get("product"));
    } catch {
      throw Error("Check the required fields and try again.");
    }
    const parsed = product.safeParse(rawProduct);
    if (!parsed.success)
      throw Error(
        "Check product.json • " +
          parsed.error.issues
            .map((x) => x.path.join(".") + " " + x.message)
            .join(", "),
      );

    const p = parsed.data;
    if (p.variants !== undefined) Object.assign(p, variants(p.variants));

    const keys = [];
    for (const file of files) {
      if (!file.size || file.size > 8 * 1024 * 1024)
        throw Error("Each photo must be under 8 MB.");
      if (!isSupportedImage(file)) throw Error("Use JPG, PNG or WebP.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      keys.push(await digestBytes(bytes));
    }

    const demo = !!p.demo || form.get("sample") === "yes";
    const photoId = await digestText([...keys].sort().join("|"));
    const id = await digestText(
      JSON.stringify([shop.id, demo, true, false, photoId]),
    );
    if (items.some((x) => x.id === id))
      throw Error("These photos are already in the workspace.");

    const row = {
      ...p,
      id,
      keys,
      title: p.name,
      description: p.facts,
      tags: [],
      rev: Date.now(),
      status: "review",
      taxonomy_id: p.taxonomy_id ?? Number(shop.category || 0),
      ai: false,
      shop: structuredClone(shop),
      demo,
      practice: true,
      sandbox: true,
    };
    if (hasDuplicateDescription(items, row))
      row.warning = "Duplicate description. Edit before approval.";

    files.forEach((file, i) => {
      const key = keys[i];
      if (!photos.has(key)) photos.set(key, URL.createObjectURL(file));
    });
    items = [row, ...items];
    return structuredClone(row);
  }

  async function call(action, body) {
    const route = action.split("?")[0];
    if (route === "list") return list();
    if (route === "progress") return { message: "" };
    if (route === "session") return { ok: true };
    if (route === "upload") return upload(body);

    if (route === "single-photo") {
      const old = items.find(r=>r.id===body.get("id"));
      const {next,oldKey,file,index} = planPhoto(old,body);
      if (file) {
        if (!isSupportedImage(file)) throw Error("Use JPG, PNG or WebP.");
        const key = await digestBytes(new Uint8Array(await file.arrayBuffer()));
        if (old.keys.includes(key)) throw Error("Photo already added.");
        if (items.find(r=>r.id===old.id)?.rev!==old.rev) throw Error("Version changed.");
        photos.set(key,URL.createObjectURL(file));
        next.keys[index] = key;
      }
      items = items.map(r=>r.id===old.id?next:r);
      if (oldKey && photos.has(oldKey) && !items.some(r=>r.keys.includes(oldKey))) {
        URL.revokeObjectURL(photos.get(oldKey));
        photos.delete(oldKey);
      }
      return structuredClone(next);
    }
    const { id, rev, input, confirm } = body || {};
    const old = items.find((x) => x.id === id);
    if (!old) throw Error("Listing not found.");

    if (route === "remove") {
      if (
        old.rev !== rev ||
        !["review", "approved", "simulated"].includes(old.status)
      )
        throw Error("Refresh and try again.");
      items = items.filter((x) => x.id !== old.id);
      return {};
    }

    if (
      !["edit", "approve", "variants", "publish"].includes(route)
    )
      throw Error("Unavailable in demo preview mode.");

    if (route === "approve" && hasDuplicateDescription(items, old))
      throw Error("Duplicate description. Edit before approval.");

    const row = transition(old, route, rev, input);
    if (route === "edit") delete row.warning;
    if (route === "publish") {
      if (confirm !== true) throw Error("Confirmation required");
      row.status = "simulated";
    }
    items = items.map((x) => (x.id === row.id ? row : x));
    return structuredClone(row);
  }

  return {
    list,
    call,
    photo: (k) => photos.get(k) || "/api/photo?key=" + k,
  };
}
