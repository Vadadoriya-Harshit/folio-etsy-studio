import { exclusive } from "./store.js";
import { workspace, verify } from "./workspace.js";
import { orders } from "./orders.js";

const e = process.env;
// Digits only, with country code, e.g. 919876543210
export const target = () => String(e.WHATSAPP_TO || "").replace(/\D/g, "");
export const enabled = () => !!(target().length >= 8 && e.WHATSAPP_TOKEN && e.WHATSAPP_PHONE_ID);

export function message(o, withAddress = e.WHATSAPP_INCLUDE_ADDRESS === "true") {
  return [
    "New Etsy order #" + o.id,
    ...o.items.map((t) => [`${t.quantity} x ${t.title}`, t.sku && "SKU: " + t.sku, t.options, t.shipBy && "Ship by: " + t.shipBy].filter(Boolean).join("\n")),
    o.note && "Buyer note: " + o.note,
    withAddress && "Ship to:\n" + (o.address || o.buyer),
  ].filter(Boolean).join("\n\n").slice(0, 3800);
}

// WhatsApp Cloud API. Plain text only works inside Meta's 24 hour window,
// so WHATSAPP_TEMPLATE (an approved template with one body variable) is used when set.
export async function send(text, fetcher = fetch) {
  const body = e.WHATSAPP_TEMPLATE
    ? {
        messaging_product: "whatsapp",
        to: target(),
        type: "template",
        template: {
          name: e.WHATSAPP_TEMPLATE,
          language: { code: e.WHATSAPP_TEMPLATE_LANG || "en" },
          components: [{ type: "body", parameters: [{ type: "text", text: text.replace(/\s*\n+\s*/g, " | ").slice(0, 1000) }] }],
        },
      }
    : { messaging_product: "whatsapp", to: target(), type: "text", text: { body: text } };
  const r = await fetcher(`https://graph.facebook.com/v21.0/${encodeURIComponent(e.WHATSAPP_PHONE_ID)}/messages`, {
    method: "POST",
    headers: { authorization: "Bearer " + e.WHATSAPP_TOKEN, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  }).catch(() => null);
  if (!r?.ok) throw Error("WhatsApp send failed" + (r ? " (HTTP " + r.status + ")" : ""));
}

// Called by the background worker. The first run only records existing orders,
// so turning this on never floods the number with old orders.
export async function alertJob(db, deps = {}) {
  if (!enabled()) return false;
  const post = deps.send || send;
  let any = false;
  for (const doc of await db.collection("accounts").find({}).toArray()) {
    const owner = doc._id;
    try {
      const list = await exclusive(db, owner, async () => {
        const ctx = await (deps.workspace || workspace)(db, owner);
        const { account, access, client } = await (deps.verify || verify)(db, owner, ctx);
        return (await (deps.orders || orders)(access, account, client, { op: "list" })).orders;
      });
      const col = db.collection("order_alerts"),
        key = (id) => owner + ":" + id;
      const first = !(await col.findOne({ owner }));
      const fresh = [];
      for (const o of list) if (!(await col.findOne({ _id: key(o.id) }))) fresh.push(o);
      if (first) {
        await col.updateOne({ _id: "start:" + owner }, { $set: { owner, at: new Date() } }, { upsert: true });
        for (const o of fresh) await col.insertOne({ _id: key(o.id), owner, silent: true, at: new Date() });
        continue;
      }
      for (const o of fresh.reverse()) {
        await post(message(o));
        await col.insertOne({ _id: key(o.id), owner, at: new Date() });
        any = true;
      }
    } catch (err) {
      console.warn("Order alert delayed:", String(err.message).slice(0, 120));
    }
  }
  return any;
}
