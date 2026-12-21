import { apiHeader } from "./etsy-app.js";
import { verifyShop } from "./services.js";
const idOk = (v) =>
  /^[1-9]\d*$/.test(String(v)) && Number.isSafeInteger(Number(v));
async function read(path, access, app) {
  const headers = {
    "x-api-key": apiHeader(app),
  };
  if (access) headers.authorization = "Bearer " + access;
  const r = await fetch("https://api.etsy.com/v3/application/" + path, {
    headers,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if ([401, 403].includes(r.status))
    throw Error("Reconnect Etsy to grant shop access.");
  if (!r.ok) throw Error("Etsy could not load shop settings.");
  return r.json();
}
export async function discover(access, app) {
  const member = /^([1-9]\d*)\./.exec(access)?.[1];
  if (!member) throw Error("Reconnect Etsy to identify the owner.");
  const info = await read("users/" + member + "/shops", access, app);
  if (!idOk(info.shop_id) || String(info.user_id) !== member)
    throw Error("Etsy shop not found for this seller.");
  return verifyShop(access, { id: String(info.shop_id) }, app);
}
export async function categories(app) {
  const data = await read("seller-taxonomy/nodes", undefined, app);
  const options = [];
  function visit(nodes, parent = "") {
    for (const n of nodes || []) {
      const label = parent ? parent + " / " + n.name : n.name;
      if (idOk(n.id)) options.push({ id: String(n.id), label });
      visit(n.children, label);
    }
  }
  visit(data.results);
  return options;
}
const routes = {
  shipping: "shipping-profiles",
  processing: "readiness-state-definitions",
  returns: "policies/return",
};
function describe(type, p) {
  if (type === "shipping")
    return [p.shipping_profile_id, p.title || "Shipping profile"];
  if (type === "processing") {
    const low = p.min_processing_days ?? p.min_processing_time,
      high = p.max_processing_days ?? p.max_processing_time;
    const timing =
      low != null
        ? " · " +
          low +
          "–" +
          (high ?? low) +
          " " +
          (p.min_processing_days != null
            ? "days"
            : p.processing_time_unit || "days")
        : "";
    return [
      p.readiness_state_id,
      (p.readiness_state === "made_to_order"
        ? "Made to order"
        : "Ready to ship") + timing,
    ];
  }
  return [
    p.return_policy_id,
    [
      p.accepts_returns ? "Returns" : "No returns",
      p.accepts_exchanges ? "exchanges" : "no exchanges",
      p.return_deadline && p.return_deadline + " days",
    ]
      .filter(Boolean)
      .join(" · "),
  ];
}
async function profiles(type, access, shop, app) {
  const path = "shops/" + shop + "/" + routes[type];
  const list = new Map();
  for (let page = 0; page < 10; page++) {
    const data = await read(
      path + (page ? "?limit=100&offset=" + list.size : ""),
      access,
      app,
    );
    const rows = Array.isArray(data) ? data : data.results;
    if (!Array.isArray(rows)) throw Error("Etsy profile response unavailable.");
    const before = list.size;
    for (const p of rows) {
      if (p.shop_id != null && String(p.shop_id) !== shop)
        throw Error("Etsy profile shop mismatch.");
      const [id, label] = describe(type, p);
      if (!idOk(id)) throw Error("Etsy profile identifier missing.");
      list.set(String(id), { id: String(id), label: label + " · #" + id });
    }
    if (!(data.count > list.size)) return [...list.values()];
    if (before === list.size) break;
  }
  throw Error("Etsy returned an incomplete profile list.");
}
export async function choices(access, shop, app) {
  const result = { errors: {} };
  await Promise.all(
    [...Object.keys(routes), "category"].map(async (key) => {
      try {
        result[key] =
          key === "category"
            ? await categories(app)
            : await profiles(key, access, shop, app);
      } catch (e) {
        result[key] = [];
        result.errors[key] = e.message.startsWith("Reconnect")
          ? e.message
          : "Could not load " + key + ". Refresh Etsy settings.";
      }
    }),
  );
  return result;
}
export function validateDefaults(input, available, shop) {
  if (!shop || input?.id !== shop)
    throw Error("Etsy shop changed. Reload the studio.");
  const result = {};
  for (const key of ["shipping", "processing", "returns", "category"]) {
    const id = input[key];
    if (!id && ["returns", "category"].includes(key)) continue;
    if (!available?.[key]?.some((o) => o.id === id))
      throw Error(
        "Etsy " + key + " selection unavailable. Refresh and choose again.",
      );
    result[key] = id;
  }
  return result;
}
