import { z } from "zod";
import { apiHeader } from "./etsy-app.js";
import { scan } from "./safety.js";
import { riskFix } from "./risk.js";
export { riskFix };
import { clean } from "./clean.js";
import { shown } from "./errors.js";

const BASE = "https://api.etsy.com/v3/application/";
const STATES = ["active", "draft", "inactive", "expired", "sold_out"];
const hdr = (access, app) => ({ "x-api-key": apiHeader(app), authorization: "Bearer " + access });
async function get(url, access, app) {
  const r = await fetch(BASE + url, { headers: hdr(access, app), signal: AbortSignal.timeout(24000), cache: "no-store", redirect: "error" }).catch(() => null);
  if ([401, 403].includes(r?.status)) throw shown("Reconnect Etsy and allow access to listings.");
  if (!r?.ok) throw shown("Etsy listings unavailable. Try again.");
  return r.json();
}
export const row = (l) => ({
  id: String(l.listing_id),
  title: l.title || "",
  state: l.state,
  tags: l.tags || [],
  price: l.price?.divisor ? l.price.amount / l.price.divisor : 0,
  currency: l.price?.currency_code || "",
  views: l.views ?? 0,
  favs: l.num_favorers ?? 0,
  photos: l.images?.length ?? 0,
  thumb: l.images?.[0]?.url_75x75 || "",
  created: l.original_creation_timestamp || l.created_timestamp || 0,
  updated: l.last_modified_timestamp || l.updated_timestamp || 0,
  url: l.url || "",
  descLength: (l.description || "").length,
});
async function listState(account, access, app, state) {
  const out = [];
  for (let offset = 0; offset < 400; offset += 100) {
    const page = await get(`shops/${account.id}/listings?state=${state}&limit=100&offset=${offset}&includes=Images`, access, app);
    if (!Array.isArray(page.results)) throw shown("Etsy listing data unavailable.");
    out.push(...page.results);
    if (page.results.length < 100 || out.length >= page.count) break;
  }
  return out;
}

const edit = z.object({
  id: z.string().regex(/^\d{1,20}$/),
  title: z.string().transform(clean).pipe(z.string().min(5).max(140)),
  description: z.string().transform((v) => clean(v).slice(0, 13000)).pipe(z.string().min(30)),
  tags: z.array(z.string().transform(clean).pipe(z.string().min(1).max(20))).max(13),
  confirm: z.literal(true),
  override: z.boolean().optional(),
});

// Only listings of the connected shop can be read or changed.
async function owned(account, access, app, id) {
  const l = await get("listings/" + id, access, app);
  if (String(l.shop_id) !== String(account.id)) throw shown("That listing is not in your shop.");
  return l;
}
export async function manage(access, account, app, body, send = fetch) {
  if (body.op === "get") {
    const id = z.string().regex(/^\d{1,20}$/).parse(body.id);
    const l = await owned(account, access, app, id);
    return { id, title: l.title, description: l.description, tags: l.tags || [], state: l.state };
  }
  if (body.op === "delete") {
    // only drafts: a live listing is deactivated in Etsy Shop Manager, so nothing selling is ever removed here
    const id = z.string().regex(/^\d{1,20}$/).parse(body.id);
    if (body.confirm !== true) throw shown("Confirm before deleting.");
    const l = await owned(account, access, app, id);
    if (l.state !== "draft") throw shown("Only drafts can be deleted here. This listing is " + l.state + ". Use Etsy Shop Manager.");
    const r = await send(`${BASE}shops/${account.id}/listings/${id}`, {
      method: "DELETE",
      headers: hdr(access, app),
      signal: AbortSignal.timeout(30000),
      redirect: "error",
    }).catch(() => null);
    if (!r?.ok && r?.status !== 404) throw shown("Etsy did not delete the draft" + (r ? " (HTTP " + r.status + ")" : "") + ". Check Shop Manager.");
    return { deleted: id };
  }
  if (body.op === "update") {
    const e = edit.parse(body);
    const risks = scan({ title: e.title, description: e.description, tags: e.tags.join(", ") });
    if (risks.length && !e.override) {
      const err = shown("Risky wording found. Use Fix risks, or confirm that you want to keep it.");
      err.risks = risks;
      throw err;
    }
    await owned(account, access, app, e.id);
    const r = await send(`${BASE}shops/${account.id}/listings/${e.id}`, {
      method: "PATCH",
      headers: hdr(access, app),
      body: new URLSearchParams({ title: e.title, description: e.description, tags: e.tags.join(",") }),
      signal: AbortSignal.timeout(30000),
      redirect: "error",
    }).catch(() => null);
    if (!r?.ok) throw shown("Etsy did not confirm the change" + (r ? " (HTTP " + r.status + ")" : "") + ". Check the listing in Shop Manager.");
    return { saved: e.id };
  }
  const wanted = z.array(z.enum(STATES)).min(1).parse(body.states || ["active", "draft", "inactive"]);
  const all = await Promise.allSettled(wanted.map((s) => listState(account, access, app, s)));
  const ok = all.filter((x) => x.status === "fulfilled");
  if (!ok.length) throw all[0].reason;
  return { listings: ok.flatMap((x) => x.value).map(row), partial: ok.length < all.length };
}
