// Looks only at what the file says about itself. It cannot see the picture,
// so a clean result proves nothing: the seller stays responsible for every photo.
const ai = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|Midjourney|DALL[-·\s]?E|Stable Diffusion|Adobe Firefly|Imagen|Made with Google AI|OpenAI|Leonardo\.Ai/i;
const stock = /Getty Images|Shutterstock|Alamy|Adobe Stock|iStock|Depositphotos|AliExpress|Alibaba|Temu/i;
export function photoFlagsOf(raw) {
  const head = raw.subarray(0, 524288);
  const text = head.toString("latin1");
  const out = [];
  if (head.includes("c2pa") || ai.test(text))
    out.push("file says it was made or edited with AI tools: tell buyers in the description");
  if (stock.test(text)) out.push("file carries a stock or marketplace photo credit");
  return out;
}
