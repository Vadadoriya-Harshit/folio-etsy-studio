// The five steps every listing goes through, worked out from the data the list already has.
// Used by the product list (small pips) and the editor (labelled rail and the "next step" line).
const BUSY = ["waiting", "writing", "queued", "checking", "publishing"];
const AFTER = ["approved", ...BUSY.slice(2), "published", "simulated"];
const TEXT = /title|description|tags?\b|product name|template/i;
const PHOTO = /image|photo/i;

export const STAGES = [
  ["photos", "Photos"],
  ["text", "Text"],
  ["setup", "Price and setup"],
  ["approved", "Approved"],
  ["etsy", "On Etsy"],
];

export function stages(r) {
  const state = r.state;
  const draft = state === "draft" || state === "failed" || state === "waiting" || state === "writing";
  const reasons = draft && r.result?.reasons ? r.result.reasons : [];
  const flagged = !!r.photoFlags?.length && !r.photoOk;
  const out = {
    photos: !r.keys?.length || (reasons.some((x) => PHOTO.test(x)) && !flagged) ? "todo" : flagged ? "check" : "ok",
    text: reasons.some((x) => TEXT.test(x)) ? "todo" : "ok",
    setup: reasons.some((x) => !TEXT.test(x) && !PHOTO.test(x)) ? "todo" : "ok",
  };
  if (state === "waiting" || state === "writing") out.text = "busy";
  const prep = out.photos === "ok" && out.text === "ok" && out.setup === "ok";
  out.approved = AFTER.includes(state) ? "ok" : prep && state === "draft" ? "next" : "todo";
  out.etsy =
    state === "published" ? "ok"
    : state === "simulated" ? "ok"
    : state === "failed" ? "bad"
    : ["queued", "checking", "publishing"].includes(state) ? "busy"
    : state === "approved" ? "next"
    : "todo";
  return STAGES.map(([id, label]) => ({
    id,
    label: id === "etsy" && r.asDraft && state === "published" ? "Etsy draft" : label,
    state: out[id],
  }));
}

// One sentence about what to do now, and which step it belongs to.
export function nextStep(r) {
  const s = Object.fromEntries(stages(r).map((x) => [x.id, x.state]));
  const state = r.state;
  if (state === "failed") return { tone: "bad", text: r.message || "Sending failed. Fix the problem and try again.", go: null };
  if (["waiting", "writing"].includes(state)) return { tone: "busy", text: "Gemini is writing the title, tags and description.", go: null };
  if (["queued", "checking", "publishing"].includes(state)) return { tone: "busy", text: "Sending to Etsy. You can keep working.", go: null };
  if (state === "published") return { tone: "done", text: r.asDraft ? "Saved as an Etsy draft. Check it in Shop Manager, then publish." : "This listing is on Etsy.", go: null };
  if (state === "simulated") return { tone: "done", text: "Test run finished. Nothing was sent to Etsy.", go: null };
  if (state === "approved") return { tone: "next", text: "Approved. Choose Send to Etsy when you are ready.", go: "send" };
  if (s.photos === "todo") return { tone: "todo", text: r.keys?.length ? "Fix the photo problem first." : "Add at least one photo.", go: "photos" };
  if (s.photos === "check") return { tone: "todo", text: "Look at the photo warning, then confirm the photos are yours.", go: "photos" };
  if (s.text === "todo") return { tone: "todo", text: "Finish the title, tags or description.", go: "text" };
  if (s.setup === "todo") return { tone: "todo", text: "Check the price, category and options.", go: "setup" };
  return { tone: "next", text: "Everything is filled in. Approve it to move on.", go: "approve" };
}
