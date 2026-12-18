import { useState } from "react";
import { Gem, Save, Plus, Trash2 } from "lucide-react";
import { styles, variants, combinations } from "../lib/jewellery.js";
const templateKey = "folio.jewellery.templates.v1";
function saved() {
  try {
    return JSON.parse(localStorage.getItem(templateKey) || "[]");
  } catch {
    return [];
  }
}
const presets = {
  Ring: ["5, 6, 7, 8", "Silver tone, Gold tone"],
  Earrings: ["10, 15", "Silver tone, Rose tone"],
  Necklace: ["16, 18, 20", "Silver tone, Gold tone"],
  Bracelet: ["16, 17, 18", "Silver tone, Gold tone"],
};
export function Summary({ value, currency }) {
  const { axes, rows } = value;
  const combinationsList = combinations(axes);
  return (
    <details className="jsummary">
      <summary>
        <Gem /> {value.kind} · {rows.length} combinations
      </summary>
      {axes.map((a) => (
        <p key={a.name}>
          <b>{a.name}</b> · {a.values.join(", ")}
        </p>
      ))}
      <div className="jscroll">
        {rows.map((r, i) => (
          <div key={r.sku}>
            <span>
              {combinationsList[i].join(" / ")}
              <small>{r.sku}</small>
            </span>
            <b>
              {currency} {r.price.toFixed(2)}
            </b>
            <span>{r.stock || "Off"}</span>
          </div>
        ))}
      </div>
    </details>
  );
}
export function Jewellery({ item, shop, submit, live, ai }) {
  const old = item?.variants;
  const colour = old?.axes.find((x) => x.name === "Colour");
  const first = old?.axes.find((x) => x !== colour);
  const [kind, setKind] = useState(old?.kind || "Ring"),
    [label, setLabel] = useState(first?.name || styles[old?.kind || "Ring"]),
    [sizes, setSizes] = useState(first?.values.join(", ") || ""),
    [colours, setColours] = useState(colour?.values.join(", ") || ""),
    [price, setPrice] = useState(item?.price || ""),
    [count, setCount] = useState(""),
    [rows, setRows] = useState(old?.rows || []),
    [templates, setTemplates] = useState(saved),
    [template, setTemplate] = useState(""),
    [alert, message] = useState(""),
    [success, successMsg] = useState(""),
    [prefix] = useState(() => crypto.randomUUID().slice(0, 8).toUpperCase()),
    [files, setFiles] = useState([]),
    [extras, extra] = useState({}),
    [name, nameIt] = useState(""),
    [facts, describe] = useState(""),
    [maker, madeBy] = useState(""),
    [when, madeWhen] = useState(""),
    [category, setCategory] = useState("");
  const values = (t) =>
    t
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  const axes = [
    { name: label.trim(), values: values(sizes) },
    { name: "Colour", values: values(colours) },
  ].filter((x) => x.values.length);
  const combos = rows.length ? combinations(axes) : [];
  const change = (fn) => (e) => {
    fn(e.target.value);
    setRows([]);
    message("");
    successMsg("");
  };
  const fail = (msg) => {
    message(msg);
    successMsg("");
  };
  function load(t) {
    setKind(t.kind);
    setLabel(t.label);
    setSizes(t.sizes);
    setColours(t.colours);
    extra(t.extras || {});
    setRows([]);
    message("");
    successMsg("");
    setTemplate(t.title || "");
  }
  function checkAxes() {
    if (
      !axes.length ||
      axes.some(
        (a) =>
          !a.name ||
          a.values.length < 2 ||
          a.values.length > 30 ||
          a.values.some((v) => v.length > 30) ||
          new Set(a.values.map((v) => v.toLowerCase())).size !==
            a.values.length,
      )
    )
      throw Error(
        "Enter 2–30 distinct choices per option. Leave a fixed attribute blank and put it in the description.",
      );
    if (axes.reduce((n, a) => n * a.values.length, 1) > 200)
      throw Error("Use at most 200 combinations per listing.");
  }
  function rebuild() {
    try {
      checkAxes();
      if (
        !(Number(price) > 0) ||
        !(Number(count) > 0) ||
        !Number.isInteger(Number(count))
      )
        throw Error("Enter a base price and whole stock per combination.");
      const generated = combinations(axes).map((c, i) => ({
        sku: prefix + "-" + String(i + 1).padStart(3, "0"),
        price: Number(
          (
            Number(price) +
            c.reduce(
              (n, value, j) =>
                n + Number(extras[JSON.stringify([axes[j].name, value])] || 0),
              0,
            )
          ).toFixed(2),
        ),
        stock: Number(count),
      }));
      setRows(generated);
      message("");
      successMsg("Check each price and stock before saving.");
    } catch (e) {
      fail(e.message);
    }
  }
  function saveTemplate() {
    try {
      checkAxes();
      if (!template.trim()) throw Error("Give your template a name.");
      const list = [
        { title: template.trim(), kind, label, sizes, colours, extras },
        ...templates.filter((t) => t.title !== template.trim()),
      ];
      localStorage.setItem(templateKey, JSON.stringify(list));
      setTemplates(list);
      message("");
      successMsg(
        "Saved on this browser. Stock and SKUs are always entered or generated per product.",
      );
    } catch (e) {
      fail(e.message);
    }
  }
  function finish() {
    try {
      const single = !item && !axes.length;
      if (
        single &&
        (!(Number(price) > 0) ||
          !Number.isInteger(Number(count)) ||
          Number(count) < 1 ||
          Number(count) > 999)
      )
        throw Error("Enter price and stock of 1–999 units.");
      if (!single && !rows.length) throw Error("Build the combinations first.");
      if (rows.some((r) => r.stock === "" || r.price === ""))
        throw Error("Complete every row. Use stock 0 to disable an option.");
      const parsed = single
        ? { price: Number(price), quantity: Number(count) }
        : variants({
            kind,
            axes,
            rows: rows.map((r) => ({
              ...r,
              stock: Number(r.stock),
              price: Number(r.price),
            })),
          });
      if (item) return submit(parsed.variants);
      if (
        !files.length ||
        files.length > 10 ||
        files.some((f) => f.size > 8388608) ||
        files.reduce((s, f) => s + f.size, 0) > 31 * 1024 * 1024
      )
        throw Error(
          "Choose 1–10 photos, at most 8 MB each and 31 MB combined.",
        );
      if (!maker || !when.trim())
        throw Error("Select who made it and specify when it was made.");
      if (
        category &&
        (!Number.isSafeInteger(Number(category)) || Number(category) < 1)
      )
        throw Error("Enter a valid Etsy category ID.");
      const productName = name.trim() || kind;
      const form = new FormData();
      form.append(
        "product",
        JSON.stringify({
          ...parsed,
          name: productName,
          facts:
            facts.trim() ||
            productName +
              (single ? "" : " · ") +
              axes.map((a) => a.name + " — " + a.values.join(", ")).join(". "),
          who_made: maker,
          when_made: when.trim(),
          ...(category ? { taxonomy_id: Number(category) } : {}),
        }),
      );
      files.forEach((f) => form.append("images", f));
      submit(form);
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <div className="jewel">
      <p>
        {item
          ? "Changing options resets approval."
          : "Create one listing with selectable options. " +
            (live
              ? "Live mode · Approval required."
              : "Demo mode · No charges.")}
      </p>
      <div className="jpair">
        <label>
          Jewellery type
          <select
            value={kind}
            onChange={(e) =>
              load({
                kind: e.target.value,
                label: styles[e.target.value],
                sizes: "",
                colours: "",
              })
            }
          >
            {Object.keys(styles).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Use a template
          <select
            value=""
            onChange={(e) => {
              const t = templates[Number(e.target.value)];
              if (t) load(t);
            }}
          >
            <option disabled value="">
              Choose saved options
            </option>
            {templates.map((t, i) => (
              <option key={i} value={i}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!item && (
        <>
          <label>
            Product photos · first image is the cover
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => setFiles([...e.target.files])}
            />
          </label>
          <small>
            {ai
              ? "Gemini receives your cover photo and supplied details."
              : "AI off · Your text becomes the listing copy."}
          </small>
          <div className="jpair">
            <label>
              Product name
              <input
                placeholder={kind}
                maxLength={120}
                value={name}
                onChange={(e) => nameIt(e.target.value)}
              />
            </label>
            <label>
              Etsy category ID
              <input
                type="number"
                placeholder="Shop default"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
          </div>
          <label>
            Verified product details
            <textarea
              placeholder="Metal, purity, stones, weight and fixed attributes"
              maxLength={2500}
              value={facts}
              onChange={(e) => describe(e.target.value)}
            />
          </label>
          <div className="jpair">
            <label>
              Who made it?
              <select value={maker} onChange={(e) => madeBy(e.target.value)}>
                <option value="">Choose maker</option>
                <option value="i_did">I did</option>
                <option value="collective">My team</option>
                <option value="someone_else">Someone else</option>
              </select>
            </label>
            <label>
              When made · Etsy value
              <input
                placeholder="made_to_order"
                value={when}
                maxLength={50}
                onChange={(e) => madeWhen(e.target.value)}
              />
            </label>
          </div>
        </>
      )}
      <div className="jpanel">
        <div className="row">
          <b>Size & colour</b>
          <button
            onClick={() => {
              const [s, c] = presets[kind] || ["", "Silver tone, Gold tone"];
              load({ kind, label: styles[kind], sizes: s, colours: c });
            }}
          >
            Try example
          </button>
        </div>
        <p>
          Leave both blank for a single item. Separate choices with commas. Colour describes
          appearance, not purity.
        </p>
        <div className="jpair">
          <label>
            Size label & unit
            <input maxLength={30} value={label} onChange={change(setLabel)} />
          </label>
          <label>
            Sizes
            <input
              value={sizes}
              onChange={change(setSizes)}
              placeholder="5, 6, 7"
            />
          </label>
        </div>
        <label>
          Colours
          <input
            value={colours}
            onChange={change(setColours)}
            placeholder="Gold tone, Silver tone"
          />
        </label>
        <details>
          <summary>Price adjustments by option</summary>
          {axes.map((a, i) =>
            a.values.slice(0, 30).map((v, j) => {
              const k = JSON.stringify([a.name, v]);
              return (
                <label className="jadd" key={i + "-" + j}>
                  {a.name} · {v}
                  <input
                    type="number"
                    step=".01"
                    placeholder="+0"
                    value={extras[k] ?? ""}
                    onChange={change((value) =>
                      extra({ ...extras, [k]: value }),
                    )}
                  />
                </label>
              );
            }),
          )}
        </details>
        <div className="jpair">
          <input
            placeholder="Template name"
            aria-label="Template name"
            value={template}
            maxLength={60}
            onChange={(e) => setTemplate(e.target.value)}
          />
          <button onClick={saveTemplate}>
            <Save />
            {templates.some((t) => t.title === template.trim())
              ? "Update template"
              : "Save template"}
          </button>
        </div>
      </div>
      <div className="jpair">
        <label>
          Base price · {shop.currency}
          <input
            type="number"
            min=".01"
            step=".01"
            value={price}
            onChange={change(setPrice)}
          />
        </label>
        <label>
          {axes.length || item ? "Stock per combination" : "Stock"}
          <input
            type="number"
            min="1"
            value={count}
            placeholder="Enter stock"
            onChange={change(setCount)}
          />
        </label>
      </div>
      {(!!axes.length || item) && (
        <button className="wide" onClick={rebuild}>
          <Plus />
          Build combinations
        </button>
      )}
      {!!rows.length && (
        <>
          <p>
            {rows.length} combinations ·{" "}
            {rows.reduce((n, r) => n + Number(r.stock), 0)} units. Enter 0 stock
            to disable a combination.
          </p>
          <div className="jscroll">
            <div>
              <b>Options</b>
              <b>Price</b>
              <b>Stock</b>
            </div>
            {rows.map((r, i) => (
              <div key={i}>
                <span>
                  {combos[i].join(" / ")}
                  <small>{r.sku}</small>
                </span>
                {["price", "stock"].map((key) => (
                  <input
                    aria-label={combos[i].join(" ") + " " + key}
                    key={key}
                    type="number"
                    step={key === "price" ? ".01" : "1"}
                    min={0}
                    value={r[key]}
                    onChange={(e) => {
                      setRows(
                        rows.map((x, j) =>
                          i === j ? { ...x, [key]: e.target.value } : x,
                        ),
                      );
                      message("");
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
      <div className="jbottom">
        {alert && (
          <div className="error" role="status">
            {alert}
          </div>
        )}
        {success && <small role="status">{success}</small>}
        <button className="primary wide" onClick={finish}>
          <Gem />
          {item ? "Save options" : "Generate listing preview"}
        </button>
        {old && (
          <button className="wide" onClick={() => submit(null)}>
            <Trash2 />
            Remove options · Reset stock to 1
          </button>
        )}
      </div>
    </div>
  );
}
