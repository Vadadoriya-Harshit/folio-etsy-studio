import { audit, seal, unseal, hash } from "./store.js";
import { verifyShop, token } from "./services.js";
import { visible } from "./sales.js";

export const configured = () =>
  !!(process.env.ETSY_KEY && process.env.ETSY_SECRET);
const app = () => hash(process.env.ETSY_KEY || "");
const scope = (owner, id) => "etsy:" + app() + ":" + owner + ":" + id;
const profile = ({ id, name, currency }) => ({ id, name, currency });
export async function link(db, owner, account, t) {
  const id = account.id;
  // A shop belongs to one studio account, including after disconnect.
  await db
    .collection("settings")
    .updateOne(
      { _id: id, owner },
      { $setOnInsert: { defaults: {} } },
      { upsert: true },
    );
  await db
    .collection("accounts")
    .replaceOne(
      { _id: owner },
      {
        _id: owner,
        app: app(),
        profile: profile(account),
        encrypted: seal(t, scope(owner, id)),
      },
      { upsert: true },
    );
  await audit(db, owner, "connected");
}
export async function workspace(db, owner) {
  const doc =
    configured() &&
    (await db.collection("accounts").findOne({ _id: owner, app: app() }));
  if (!doc)
    return {
      shop: { id: "", name: "My Studio", currency: "USD" },
      connected: false,
    };
  const defaults = await db
    .collection("settings")
    .findOne({ _id: doc.profile.id, owner });
  if (!defaults) throw Error("Reconnect Etsy to check shop ownership.");
  return {
    shop: { ...doc.profile, ...defaults.defaults },
    connected: true,
    encrypted: doc.encrypted,
  };
}
export async function verify(db, owner, ctx) {
  if (!ctx.connected) throw Error("Reconnect Etsy to verify your shop.");
  const id = ctx.shop.id;
  let t = unseal(ctx.encrypted, scope(owner, id));
  if (t.until < Date.now() + 60000) {
    t = await token({ grant_type: "refresh_token", refresh_token: t.refresh });
    await db
      .collection("accounts")
      .updateOne(
        { _id: owner, "profile.id": id },
        { $set: { encrypted: seal(t, scope(owner, id)) } },
      );
  }
  const account = await verifyShop(t.access, ctx.shop);
  await db
    .collection("accounts")
    .updateOne(
      { _id: owner, "profile.id": id },
      { $set: { profile: profile(account) } },
    );
  ctx.shop = { ...ctx.shop, ...profile(account) };
  return { account, access: t.access };
}
export async function saveDefaults(db, owner, account, defaults) {
  const shop = { ...profile(account), ...defaults };
  const updated = await db
    .collection("settings")
    .updateOne({ _id: account.id, owner }, { $set: { defaults } });
  if (!updated.matchedCount) throw Error("Etsy shop changed.");
  const listings = db.collection("listings");
  const filter = {
    owner,
    shop: account.id,
    "row.shop.currency": shop.currency,
    "row.demo": false,
    "row.practice": false,
    "row.status": { $in: ["review", "approved"] },
  };
  for await (const doc of listings.find(filter)) {
    const row = doc.row;
    if (
      JSON.stringify(row.shop) === JSON.stringify(shop) &&
      (row.taxonomy_id || !shop.category)
    )
      continue;
    await listings.updateOne(
      { ...filter, _id: doc._id, "row.rev": row.rev },
      {
        $set: {
          "row.shop": shop,
          "row.taxonomy_id": row.taxonomy_id || Number(shop.category || 0),
          "row.status": "review",
        },
        $inc: { "row.rev": 1 },
      },
    );
  }
  return shop;
}
export function records(db, owner, ctx) {
  const listings = db.collection("listings"),
    filter = { owner, shop: ctx.shop.id };
  const key = (id) => hash(owner + ":" + id);
  const digest = (row) => hash(row.description.trim().toLowerCase());
  return {
    async list() {
      return (
        await listings
          .find(filter, { projection: { row: 1 } })
          .sort({ created: -1 })
          .toArray()
      )
        .map((d) => d.row)
        .filter((row) => visible(row, filter.shop, ctx.connected));
    },
    async find(id) {
      if (typeof id !== "string") return null;
      const doc = await listings.findOne({ ...filter, _id: key(id) });
      return doc && visible(doc.row, filter.shop, ctx.connected)
        ? doc.row
        : null;
    },
    async canSee(photo) {
      const doc = await listings.findOne({ ...filter, "row.keys": photo });
      return doc && visible(doc.row, filter.shop, ctx.connected);
    },
    async duplicate(row) {
      return listings.findOne({
        ...filter,
        _id: { $ne: key(row.id) },
        description: digest(row),
        "row.demo": row.demo,
        "row.practice": row.practice,
      });
    },
    async add(row) {
      await listings.insertOne({
        ...filter,
        _id: key(row.id),
        description: digest(row),
        created: new Date(),
        row,
      });
    },
    async change(row, rev) {
      const result = await listings.updateOne(
        { ...filter, _id: key(row.id), "row.rev": rev },
        { $set: { row, description: digest(row) } },
      );
      if (!result.matchedCount)
        throw Error("Version changed. Refresh and review again.");
    },
    async remove(row) {
      return (
        await listings.deleteOne({
          ...filter,
          _id: key(row.id),
          "row.rev": row.rev,
        })
      ).deletedCount;
    },
  };
}
