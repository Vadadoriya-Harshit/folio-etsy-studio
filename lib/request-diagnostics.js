// Only emit allowlisted fields. Route params and body values are untrusted.
const routes = new Set(("login otp system-health server-console ai-status application-logs session logout bulk bulk-upload edit-photo name-folder categories connect orders production trending listingphotos finance webtrends manage insights sales templates disconnect defaults single-photo upload remove approve edit publish").split(" "));
const operations = new Set(("add replace remove update delete adopt ai prefs list daily-drafts keep-drafts drop reset forget golive confirm-photos photoOk market edit rewrite approve publish").split(" "));
const stages = new Set(["session","workspace","read JSON","read multipart data","execute","wait for slot","worker dispatch","read batch","image analysis","photo storage","save listing","AI writing","verify shop","publish listing"]);
export function uploadTrace(headers) {
  const value = headers.get("x-upload-trace") || "";
  return /^[a-f0-9]{12}\.[1-6]$/.test(value) ? value : "";
}

export function diagnostic({ action, op, stage, elapsed, err, disconnected, trace, length }) {
  const route = routes.has(action) ? action : "unknown";
  const operation = operations.has(op) ? op : route;
  const step = stages.has(stage) ? stage : "execute";
  const errors = [err, err?.cause].filter(Boolean);
  const timeout = errors.some(e => e.name === "TimeoutError" || ["ETIMEDOUT","UND_ERR_CONNECT_TIMEOUT","UND_ERR_HEADERS_TIMEOUT","UND_ERR_BODY_TIMEOUT"].includes(e.code));
  const reset = errors.some(e => e.code === "ECONNRESET");
  const abort = errors.some(e => e.name === "AbortError" || e.code === "ABORT_ERR" || /^aborted$/i.test(e.message));
  const reading = step === "read JSON" || step === "read multipart data";
  const interrupted = !timeout && (abort || reset || (reading && disconnected));
  const reason = timeout ? "timeout" : reset ? "connection reset" : interrupted ?
    disconnected ? "request disconnected" : "aborted" :
    /^Mongo/.test(err?.name) ? "database error" : err?.name === "CloudUploadError" ? "media error" : "request failed";
  const code = timeout ? "requestTimeout" : interrupted ? "interrupted" : "error";
  const detail = [route, operation !== route && operation, step, trace].filter(Boolean).join(" · ").replaceAll("-", " ");
  const message = ["[Folio]",reason,"api="+route,"op="+operation,"stage="+step.replaceAll(" ","_"),
    "ms="+elapsed,"disconnected="+!!disconnected, trace && "upload="+trace,
    route === "bulk-upload" && Number.isSafeInteger(length) && "bytes="+length].filter(Boolean).join(" ");
  return { code, detail, message, interrupted, timeout, reading };
}
