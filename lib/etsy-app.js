import { z } from "zod";
import { hash, seal, unseal } from "./store.js";

export const input = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{8,128}$/),
    secret: z
      .string()
      .trim()
      .regex(/^[!-9;-~]{6,256}$/),
  })
  .strict();

export const serverApp = () => ({
  key: process.env.ETSY_KEY,
  secret: process.env.ETSY_SECRET,
});
export const apiHeader = (app = serverApp()) => app.key + ":" + app.secret;
export const appId = (app = serverApp()) => hash(app.key || "");
export const tokenScope = (owner, shop, id) =>
  "etsy:" + id + ":" + owner + ":" + shop;

// No credential is stored on a shared process object or a public shop profile.
export function savedApp(owner, ctx) {
  if (!ctx.custom) return serverApp();
  const { credentials } = unseal(
    ctx.encrypted,
    tokenScope(owner, ctx.shop.id, ctx.app),
  );
  if (!credentials || appId(credentials) !== ctx.app)
    throw Error("Reconnect Etsy.");
  return credentials;
}

function binding(auth) {
  return JSON.stringify([
    "etsy-setup",
    auth.owner,
    auth.session,
    auth.state,
    auth.revision,
    auth.app,
  ]);
}
export function beginSetup(auth, ctx, credentials, verifier) {
  auth.revision = ctx.revision || "";
  auth.app = appId(credentials || savedApp(auth.owner, ctx));
  auth.pending = seal({ credentials, verifier }, binding(auth));
}
export function finishSetup(auth, ctx) {
  if (auth.revision !== (ctx.revision || ""))
    throw Error("Etsy connection changed.");
  const { credentials, verifier } = unseal(auth.pending, binding(auth));
  const app = credentials || savedApp(auth.owner, ctx);
  if (appId(app) !== auth.app) throw Error("Etsy app changed.");
  return { app, verifier, custom: !!credentials || !!ctx.custom };
}
