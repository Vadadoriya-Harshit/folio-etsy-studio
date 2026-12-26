// Looks only at what the file says about itself. It cannot see the picture,
// so a clean result proves nothing: the seller stays responsible for every photo.
const ai = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|Midjourney|DALL[-·\s]?E|Stable Diffusion|Adobe Firefly|Imagen|Made with Google AI|OpenAI|Leonardo\.Ai/i;
const stock = /Getty Images|Shutterstock|Alamy|Adobe Stock|iStock|Depositphotos|AliExpress|Alibaba|Temu/i;
export const AI_FLAG = "file says it was made or edited with AI tools: tell buyers in the description";
export const STOCK_FLAG = "file carries a stock or marketplace photo credit";
// same test on plain text, so the browser can run it before it shrinks (and so strips) the photo
export function flagsOfText(text) {
  const out = [];
  if (text.includes("c2pa") || ai.test(text)) out.push(AI_FLAG);
  if (stock.test(text)) out.push(STOCK_FLAG);
  return out;
}
export function photoFlagsOf(raw) {
  const head = raw.subarray(0, 524288);
  const text = head.toString("latin1");
  const out = [];
  if (head.includes("c2pa") || ai.test(text))
    out.push(AI_FLAG);
  if (stock.test(text)) out.push(STOCK_FLAG);
  return out;
}
