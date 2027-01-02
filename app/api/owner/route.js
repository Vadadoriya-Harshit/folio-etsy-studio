import { NextResponse } from "next/server";
import { appOrigin } from "../../../lib/config.js";
import { database } from "../../../lib/store.js";
import { ownerAction } from "../../../lib/owner.js";

const reply = (body, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function POST(req) {
  try {
    const origin = appOrigin();
    if (req.headers.get("origin") !== origin || req.headers.get("host") !== new URL(origin).host ||
        req.headers.get("x-veyra-owner") !== "1" || !origin.startsWith("https://"))
      return reply({error: "Secure origin required."}, 403);
    const size = Number(req.headers.get("content-length"));
    if (!size || size > 4096) return reply({error: "Invalid request size."}, 413);
    const input = await req.json();
    const { token, maxAge, clear, status, ...body } = await ownerAction(
      await database(), input, req.cookies.get("__Host-veyra-owner")?.value,
    );
    const response = reply(body, status);
    if (token || clear) response.cookies.set("__Host-veyra-owner", token || "", {
      httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: maxAge || 0,
    });
    return response;
  } catch (error) {
    if (error.name === "ZodError" || error instanceof SyntaxError)
      return reply({error: "Check the email and required fields."}, 400);
    return reply({error: "Owner service unavailable. Refresh before trying again."}, 503);
  }
}
