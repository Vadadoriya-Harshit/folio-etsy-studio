const DAY = 86400;
// One listing: score out of 100 from the checklist, plus plain-language issues.
// This is a checklist of common Etsy seller advice, not Etsy's ranking.
export function grade(l, now = Date.now() / 1000) {
  const issues = [];
  const add = (key, lost, text) => issues.push({ key, lost, text });
  const photos = l.images?.length ?? 0,
    tags = l.tags?.length ?? 0,
    title = (l.title || "").length,
    desc = (l.description || "").length;
  if (photos < 3) add("photos", 25, `Only ${photos} photo${photos === 1 ? "" : "s"}. Add at least 5, ideally 8 or more`);
  else if (photos < 8) add("photos", 10, `${photos} photos. Add more angles, size and wearing shots (8+ is strong)`);
  if (tags < 13) add("tags", Math.round(((13 - tags) * 20) / 13), `${tags} of 13 tags used. Fill every tag with a phrase buyers type`);
  if (title < 70) add("title", 12, `Title is ${title} characters. Use 70 to 140 with real search words`);
  if (desc < 300) add("description", 12, `Description is ${desc} characters. Add materials, size, care and shipping details`);
  const age = (now - (l.original_creation_timestamp || l.created_timestamp || now)) / DAY;
  const stale = (now - (l.last_modified_timestamp || l.created_timestamp || now)) / DAY;
  if (stale > 180) add("stale", 5, `Not edited for ${Math.floor(stale / 30)} months. Refresh the photos or tags`);
  const views = l.views ?? 0,
    favs = l.num_favorers ?? 0;
  const signals = [];
  if (age >= 21 && views < 20) signals.push({ key: "unseen", text: `Only ${views} views in ${Math.floor(age)} days. Buyers are not finding it: improve title and tags` });
  if (views >= 40 && favs === 0) signals.push({ key: "nofav", text: `${views} views but no favourites. Check the first photo and the price` });
  const score = Math.max(0, 100 - issues.reduce((a, i) => a + i.lost, 0));
  return { score, issues, signals, age: Math.floor(age) };
}

