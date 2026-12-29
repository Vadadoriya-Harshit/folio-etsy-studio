// Messages that carry words of the seller's own (a title, a brand, a tag). Each rule keeps
// those words as they are and translates the fixed parts. Templates live in the language files.
// $1 keeps capture 1 as it is, $1t translates it.
export const rules = [
  { id: "risk", re: /^(title|description|tags): "(.*)" is risky \((.*)\)$/ },
  { id: "photoCheck", re: /^Photo check: (.*?) \(seen: (.*)\)\. Confirm the photos are yours\.$/ },
  { id: "photoCheckPlain", re: /^Photo check: (.*)\. Confirm the photos are yours\.$/ },
  { id: "validField", re: /^Select a valid (category|shipping|processing)$/ },
  { id: "folder", re: /^Folder (\d+) of (\d+) · (.*)$/ },
  { id: "tagRemoved", re: /^tags: (\d+) risky or too long tags? removed$/ },
  { id: "server", re: /^(.*) · server (.*) s per folder$/ },
  { id: "presetCombos", re: /^Price preset: (\d+) metals × (\d+) stones = (\d+) options \((.*)\)$/ },
  { id: "sizesOn", re: /^(.*): (\d+) options on \((.*) to (.*)\)$/ },
  { id: "colourOn", re: /^Metal colour: (\d+) options on \((.*)\)$/ },
  { id: "buyerTypes", re: /^Buyer types: (".*")$/ },
  { id: "variations", re: /^(\d+) (variation|variations) · stock (\d+) each · (\d+) units in total$/ },
  { id: "category", re: /^Category: (.*)$/ },
  { id: "verified", re: /^Verified Etsy shop · (.*)$/ },
  { id: "shipBy", re: /^· ship by (.*)$/ },
];
