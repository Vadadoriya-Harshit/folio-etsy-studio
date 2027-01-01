import { shown } from "./errors.js";

export function planPhoto(row, form) {
  if (!row || row.etsyId || !["review","approved"].includes(row.status) ||
      String(row.rev)!==form.get("rev")) throw shown("This listing changed or is locked. Refresh and try again.");
  const op = form.get("op");
  if (!["add","replace","remove"].includes(op)) throw shown("Invalid photo operation.");
  const keys = [...row.keys];
  const index = op==="add" ? keys.length : keys.indexOf(form.get("key"));
  if (index<0) throw shown("Select a photo from this listing.");
  if (op==="remove" && keys.length<2) throw shown("Keep at least one photo.");
  if (op==="add" && keys.length>=10) throw shown("Up to 10 photos per listing.");
  const file = op==="remove" ? null : form.get("image");
  if (op!=="remove" && (!file?.size || file.size>8388608)) throw shown("Choose a photo up to 8 MB.");
  const oldKey=keys[index];
  if (!file) keys.splice(index,1);
  return { file, index, oldKey, next: {...row, keys, rev: row.rev+1, status:"review"} };
}
