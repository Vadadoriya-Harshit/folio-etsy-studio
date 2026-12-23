"use client";
export default function Help() {
  const steps = [
    ["Connect your Etsy shop", "Open the shop name at the top right and follow the steps. Do this once."],
    ["Add photos", "Make one folder per product with 1 to 10 of your own photos. Put the weight in the folder name, like Rose Ring 6-7gm. Choose the folders on the Products tab."],
    ["Check the text", "The app writes the title, description and tags. Read each one and fix anything that is not true for your product."],
    ["Fix issues", "Open the Needs review tab. Each product says in one line what is missing."],
    ["Send to Etsy", "Select the approved products and choose Save as Etsy draft. Look at them in Etsy Shop Manager, then publish there."],
  ];
  const rules = [
    "Use only your own photos.",
    "Say who made the item. If someone else makes it, add them as a production partner in Etsy.",
    "Never write a brand, a celebrity or a film in the title or tags.",
    "Do not write handmade, natural, certified or genuine unless it is fully true.",
    "Call lab grown stones lab grown, and moissanite and CZ by their own names. Never just diamond.",
    "If AI helped with the text or the pictures, say so where Etsy asks.",
    "Start with 5 to 10 products, not hundreds.",
  ];
  return (
    <section className="helpPage">
      <h1>How it works</h1>
      <ol className="helpSteps">
        {steps.map(([t, d]) => (
          <li key={t}>
            <b>{t}</b>
            <span>{d}</span>
          </li>
        ))}
      </ol>
      <h2>Rules that keep your shop safe</h2>
      <ul className="helpRules">
        {rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p className="helpNote">
        Etsy changes its rules from time to time. Read the Etsy Seller Policy and Creativity Standards yourself, as this
        page is only a reminder.
      </p>
    </section>
  );
}
