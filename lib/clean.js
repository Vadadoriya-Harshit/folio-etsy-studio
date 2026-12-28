// Plain-text cleaner for every product field: no hidden characters, no markup, no look-alike tricks.
const hidden = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
// Pasted text often carries styled letters (𝐁𝐨𝐥𝐝 or 𝘐𝘵𝘢𝘭𝘪𝘤). Etsy search and screen readers do not read them as words,
// so they become plain letters. A few HTML entities from copied web text are decoded as well.
const styled = /[\u{1D400}-\u{1D7FF}]/gu;
const entities = { "&#39;": "'", "&#x27;": "'", "&apos;": "'", "&quot;": '"', "&amp;": "&", "&nbsp;": " " };
export function clean(v) {
  return String(v ?? "")
    .replace(styled, (ch) => ch.normalize("NFKC"))
    .replace(/&(#39|#x27|apos|quot|amp|nbsp);/gi, (m) => entities[m.toLowerCase()] ?? m)
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(hidden, "")
    .replace(/<\/?[a-z!][^>]*>/gi, "")
    .replace(/[ \t]{3,}/g, "  ")
    .replace(/\n{4,}/g, "\n\n\n");
}
