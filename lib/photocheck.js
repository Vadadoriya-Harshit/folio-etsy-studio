// Looks only at what the file says about itself. It cannot see the picture,
// so a clean result proves nothing: the seller stays responsible for every photo.
const ai = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|Midjourney|DALL[-·\s]?E|Stable Diffusion|Adobe Firefly|Imagen|Made with Google AI|OpenAI|Leonardo\.Ai/i;
const stock = /Getty Images|Shutterstock|Alamy|Adobe Stock|iStock|Depositphotos|AliExpress|Alibaba|Temu/i;
// Hidden details that name a website or another shop. Standard format addresses that every
// camera or editor writes (Adobe, W3C, ICC profiles, camera makers) are ignored.
const quiet = /(^|\.)(adobe\.com|w3\.org|purl\.org|iptc\.org|useplus\.org|cipa\.jp|microsoft\.com|apple\.com|google\.com|c2pa\.org|jpeg\.org|color\.org|hp\.com|canon\.com|nikon\.com|sony\.com|panasonic\.com|olympus\.com|fujifilm\.com|samsung\.com|ricoh\.com|leica-camera\.com|exiftool\.org|creativecommons\.org)$/i;
const host = /(?:https?:\/\/(?:www\.)?|\bwww\.|(?<![\w.@-]))((?:[a-z0-9-]{3,}\.)+(?:com|net|org|co|in|shop|store|io|ly|me|biz|info|uk|de|fr|cn|ru|us|ca|au|site|online|xyz))\b/gi;
const places = /\b(Pinterest|Instagram|Facebook|Etsy|Amazon|eBay|Shopify|Walmart|Flipkart|Meesho|IndiaMART|DHgate|Pandora|Tiffany|Cartier|Swarovski|Bulgari|Mejuri|Blue Nile|Brilliant Earth)\b/i;
export function sitesOf(text) {
  const found = new Set();
  for (const m of text.matchAll(host)) if (!quiet.test(m[1])) found.add(m[1].toLowerCase());
  const place = text.match(places);
  if (place) found.add(place[1].toLowerCase());
  return [...found];
}
export const SITE_FLAG = "file details name a website or another shop: check the photo is yours";
export const COPY_FLAG = "the photos may show a watermark, logo or another shop's name: use your own photo";
export const AI_FLAG = "file says it was made or edited with AI tools: tell buyers in the description";
export const STOCK_FLAG = "file carries a stock or marketplace photo credit";
// same test on plain text, so the browser can run it before it shrinks (and so strips) the photo
export function flagsOfText(text) {
  const out = [];
  if (text.includes("c2pa") || ai.test(text)) out.push(AI_FLAG);
  if (stock.test(text)) out.push(STOCK_FLAG);
  if (sitesOf(text).length) out.push(SITE_FLAG);
  return out;
}
export function photoFlagsOf(raw) {
  const head = raw.subarray(0, 524288);
  const text = head.toString("latin1");
  const out = [];
  if (head.includes("c2pa") || ai.test(text))
    out.push(AI_FLAG);
  if (stock.test(text)) out.push(STOCK_FLAG);
  if (sitesOf(text).length) out.push(SITE_FLAG);
  return out;
}
