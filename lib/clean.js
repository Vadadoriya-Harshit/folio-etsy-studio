// Plain-text cleaner for every product field: no hidden characters, no markup, no look-alike tricks.
const hidden = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
export function clean(v) {
  return String(v ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(hidden, "")
    .replace(/<\/?[a-z!][^>]*>/gi, "")
    .replace(/[ \t]{3,}/g, "  ")
    .replace(/\n{4,}/g, "\n\n\n");
}
