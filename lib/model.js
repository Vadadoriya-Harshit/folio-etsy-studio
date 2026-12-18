import { variants } from "./jewellery.js";
import { z } from "zod";
export const fields = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().min(1).max(10000),
  tags: z
    .array(z.string().trim().min(1).max(20))
    .max(13)
    .refine((a) => new Set(a.map((t) => t.toLowerCase())).size === a.length),
  price: z.number().positive().max(9999999).multipleOf(0.01),
  quantity: z.number().int().min(1).max(999),
  taxonomy_id: z.number().int().nonnegative(),
  who_made: z.enum(["i_did", "someone_else", "collective"]),
  when_made: z.string().trim().min(1).max(50),
});
export const product = z
  .object({
    name: z.string().trim().min(1).max(120),
    facts: z.string().trim().min(1).max(2500),
    price: fields.shape.price,
    quantity: fields.shape.quantity,
    taxonomy_id: fields.shape.taxonomy_id.optional(),
    who_made: fields.shape.who_made,
    when_made: fields.shape.when_made,
    demo: z.boolean().optional(),
    variants: z.unknown().optional(),
  })
  .strict();
export function transition(old, action, rev, input) {
  if (old.rev !== rev)
    throw Error("Version changed. Refresh and review again.");
  if (!["review", "approved"].includes(old.status))
    throw Error("Listing is locked.");
  let x = { ...old, rev: old.rev + 1, status: "review" };
  if (action === "variants") {
    if (input === null) return { ...x, variants: undefined, quantity: 1 };
    return { ...x, ...variants(input) };
  }
  if (action === "edit")
    return {
      ...x,
      ...fields.parse(input),
      ...(old.variants ? variants(old.variants) : {}),
    };
  if (old.variants) variants(old.variants);
  if (action === "approve") {
    fields.parse(old);
    if (old.status !== "review") throw Error("Already approved.");
    return { ...x, status: "approved" };
  }
  if (action === "publish" && old.status === "approved")
    return { ...x, status: "publishing" };
  throw Error("Review and approve this version first.");
}
