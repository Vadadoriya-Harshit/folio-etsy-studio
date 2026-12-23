import { keywords } from "./market.js";
// Plain description from facts the seller already gave, used until (or if) AI copy arrives.
export function basicCopy(d) {
  const name = keywords(d.name || d.title || "") || "This piece";
  const offer = d.chart
    ? "offered in silver, 10K, 14K and 18K gold with cubic zirconia, moissanite or lab grown diamond"
    : d.materials
      ? "made with " + d.materials
      : "";
  const order = d.chart
    ? "Choose your metal and stone from the options"
    : "Choose your options";
  return (
    `${name}${offer ? ", " + offer : ""}. ` +
    `${order}${d.personalization ? " and add your ring size when you order" : ""}. ` +
    "Every detail is listed below, and you are welcome to message me before ordering."
  );
}
