import { useState, useEffect, useRef } from "react";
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
      <div className="jscroll tw:mt-2.5! tw:max-h-62! tw:overflow-auto!">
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

function Photos({ files, setFiles }) {
  const [urls, set] = useState([]);
  useEffect(() => {
    const list = files.map((f) => URL.createObjectURL(f));
    set(list);
    return () => list.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  return (
    <div className="covers tw:flex! tw:flex-wrap! tw:gap-1.5!">
      {files.map((file, i) => (
        <div key={i}>
          <button
            aria-label={"Make cover " + file.name}
            onClick={() => setFiles([file, ...files.filter((_, j) => j !== i)])}
          >
            <img alt="" src={urls[i]} />
            {i ? "Set cover" : "Cover"}
          </button>
          <button
            aria-label={"Remove " + file.name}
            onClick={() => setFiles(files.filter((_, j) => j !== i))}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
export function Jewellery({
  item,
  shop,
  submit,
  live,
  ai,
  categories,
  templatesFromShop,
  saveRemote,
}) {
  const [step, go] = useState(0),
    [choices, options] = useState([]),
    [loading, loadingState] = useState(""),
    root = useRef();
  useEffect(() => {
    if (!categories) return;
    loadingState("Loading Etsy categories…");
    categories("categories", {})
      .then((r) => {
        options(r.options);
        loadingState(r.options.length ? "" : "No jewellery categories found.");
      })
      .catch(() =>
        loadingState(
          "Could not load categories. Use the shop default or enter a category below.",
        ),
      );
  }, [categories]);
  function move(n) {
    message("");
    successMsg("");
    go(n);
    root.current.closest("dialog").scrollTop = 0;
  }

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
    [templates, setTemplates] = useState(() => templatesFromShop || saved()),
    [template, setTemplate] = useState(""),
    [alert, message] = useState(""),
    [success, successMsg] = useState(""),
    [prefix] = useState(() => crypto.randomUUID().slice(0, 8).toUpperCase()),
    [files, setFiles] = useState([]),
    [extras, extra] = useState({}),
    [name, nameIt] = useState(""),
    [facts, describe] = useState(""),
    [maker, madeBy] = useState("i_did"),
    [when, madeWhen] = useState("made_to_order"),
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
    if (kind !== t.kind) setCategory("");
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
  function rebuild(advance = false) {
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
      if (advance === true) move(2);
      message("");
      successMsg("Check each price and stock before saving.");
    } catch (e) {
      fail(e.message);
    }
  }
  async function saveTemplate() {
    try {
      checkAxes();
      if (!template.trim()) throw Error("Give your template a name.");
      const list = [
        { title: template.trim(), kind, label, sizes, colours, extras },
        ...templates.filter((t) => t.title !== template.trim()),
      ];
      if (templatesFromShop) await saveRemote(list);
      else localStorage.setItem(templateKey, JSON.stringify(list));
      setTemplates(list);
      message("");
      successMsg(
        "Template saved. Stock and SKUs are always entered or generated per product.",
      );
    } catch (e) {
      fail(e.message);
    }
  }
  function next() {
    try {
      if (step === 0) {
        if (
          !files.length ||
          files.length > 10 ||
          files.some((f) => f.size > 8388608) ||
          files.reduce((n, f) => n + f.size, 0) > 31 * 1024 * 1024
        )
          throw Error("Add 1–10 photos up to 8 MB each and 31 MB total.");
        if (!maker || !when.trim())
          throw Error("Choose who made this piece and when.");
        if (live && !category && !shop.category)
          throw Error("Choose a category for this piece.");
        move(1);
      } else if (axes.length && !rows.length) rebuild(true);
      else if (
        !axes.length &&
        (!(Number(price) > 0) ||
          !Number.isInteger(+count) ||
          +count < 1 ||
          +count > 999)
      )
        throw Error("Enter a positive price and 1–999 units.");
      else move(2);
    } catch (e) {
      fail(e.message);
    }
  }
  function chips(list, value, set) {
    const chosen = values(value);
    return (
      <div className="chips tw:flex! tw:flex-wrap! tw:gap-1.5!">
        {list.map((x) => (
          <button
            key={x}
            aria-pressed={chosen.includes(x)}
            onClick={() =>
              change(set)({
                target: {
                  value: (chosen.includes(x)
                    ? chosen.filter((y) => y !== x)
                    : [...chosen, x]
                  ).join(", "),
                },
              })
            }
          >
            {x}
          </button>
        ))}
      </div>
    );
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
      if (live && !category && !shop.category)
        throw Error("Choose an Etsy category in Photos & details.");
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
    <div className="jewel" ref={root}>
      {!item && (
        <div className="stepsNew">
          {["Photos & details", "Options & price", "Check stock"].map(
            (v, i) => (
              <button
                key={i}
                disabled={i > step}
                aria-current={step === i ? "step" : undefined}
                onClick={() => move(i)}
              >
                {i + 1} · {v}
              </button>
            ),
          )}
        </div>
      )}
      <p>
        {item
          ? "Changing options resets approval."
          : "Create one listing with selectable options. " +
            (live
              ? "Live mode · Approval required."
              : "Demo mode · No charges.")}
      </p>
      {(item || step === 0) && (
        <>
          <div className="jpair tw:grid! tw:grid-cols-2! tw:items-center! tw:gap-3!">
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
                  onChange={(e) => {
                    setFiles([...files, ...e.target.files]);
                    e.target.value = "";
                  }}
                />
              </label>
              <Photos files={files} setFiles={setFiles} />{" "}
              <small>
                {ai
                  ? "Gemini receives your cover photo and supplied details."
                  : "AI off · Your text becomes the listing copy."}
              </small>
              <div className="jpair tw:grid! tw:grid-cols-2! tw:items-center! tw:gap-3!">
                <label>
                  Product name
                  <input
                    placeholder={kind}
                    maxLength={120}
                    value={name}
                    onChange={(e) => nameIt(e.target.value)}
                  />
                </label>
                <div>
                  {choices.length > 0 && (
                    <label>
                      Etsy category
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        <option value="">
                          {choices.find((x) => x.id === shop.category)?.label ||
                            "Choose category"}
                        </option>
                        {choices.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {loading && <small>{loading}</small>}
                  <details>
                    <summary>Advanced category</summary>
                    <label>
                      Etsy category ID
                      <input
                        type="number"
                        placeholder="Shop default"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      />
                    </label>
                  </details>
                </div>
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
              <div className="jpair tw:grid! tw:grid-cols-2! tw:items-center! tw:gap-3!">
                <label>
                  Who made it?
                  <select
                    value={maker}
                    onChange={(e) => madeBy(e.target.value)}
                  >
                    <option value="">Choose maker</option>
                    <option value="i_did">I did</option>
                    <option value="collective">My team</option>
                    <option value="someone_else">Someone else</option>
                  </select>
                </label>
                <label>
                  When was it made?
                  <select
                    value={when}
                    onChange={(e) => madeWhen(e.target.value)}
                  >
                    <option value="">Choose timing</option>
                    <option value="made_to_order">Made to order</option>
                    <option value="2020_2026">2020–2026</option>
                    <option value="2010_2019">2010–2019</option>
                    <option value="2007_2009">2007–2009</option>
                    <option value="2000_2006">2000–2006</option>
                    <option value="1990s">1990s</option>
                  </select>
                </label>
              </div>
            </>
          )}
        </>
      )}
      {(item || step === 1) && (
        <>
          <div className="jpanel">
            <div className="row">
              <b>Size & colour</b>
              <button
                onClick={() => {
                  const [s, c] = presets[kind] || [
                    "",
                    "Silver tone, Gold tone",
                  ];
                  load({ kind, label: styles[kind], sizes: s, colours: c });
                }}
              >
                Try example
              </button>
            </div>
            <p>
              No variations? Skip the choices and enter price and stock below.
              Otherwise pick at least two values per option.
            </p>
            <b>{label}</b>
            {chips(
              kind === "Ring"
                ? Array.from({ length: 17 }, (_, i) => String(4 + i / 2))
                : presets[kind]
                  ? values(presets[kind][0])
                  : [],
              sizes,
              setSizes,
            )}
            <b>Finish or metal</b>
            {chips(
              [
                "Silver tone",
                "Gold tone",
                "Rose tone",
                "925 Silver",
                "14K Gold",
                "18K Gold",
              ],
              colours,
              setColours,
            )}
            <small>Only choose materials and purity you can verify.</small>
            <details>
              <summary>Custom sizes & colours</summary>
              <div className="jpair tw:grid! tw:grid-cols-2! tw:items-center! tw:gap-3!">
                <label>
                  Size label & unit
                  <input
                    maxLength={30}
                    value={label}
                    onChange={change(setLabel)}
                  />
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
            </details>
            <details>
              <summary>Extra price per size or finish</summary>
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
            <div className="jpair tw:grid! tw:grid-cols-2! tw:items-center! tw:gap-3!">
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
          <div className="jpair tw:grid! tw:grid-cols-2! tw:items-center! tw:gap-3!">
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
          {item && (
            <button className="wide" onClick={rebuild}>
              <Plus />
              Build combinations
            </button>
          )}
        </>
      )}
      {!item && step === 2 && (
        <div className="jpanel">
          <b>
            {name || kind} · {files.length} photos
          </b>
          <p>
            {axes.length
              ? "Review each option. Switch off unavailable pieces."
              : shop.currency + " " + price + " · " + count + " in stock"}
          </p>
          <Photos files={files} setFiles={setFiles} />
        </div>
      )}
      {(item || step === 2) && !!rows.length && (
        <>
          <p>
            {rows.length} combinations ·{" "}
            {rows.reduce((n, r) => n + Number(r.stock), 0)} units. Enter 0 stock
            to disable a combination.
          </p>
          <div className="jscroll stockGrid">
            <div>
              <b>Options</b>
              <b>Price</b>
              <b>Stock</b>
              <b>On</b>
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
                <button
                  role="switch"
                  aria-label={"Offer " + combos[i].join(" ")}
                  aria-checked={+r.stock > 0}
                  onClick={() =>
                    setRows(
                      rows.map((x, j) =>
                        i !== j
                          ? x
                          : +x.stock > 0
                            ? { ...x, resume: x.stock, stock: 0 }
                            : { ...x, stock: x.resume || +count || 1 },
                      ),
                    )
                  }
                >
                  <span />
                </button>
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
        {!item && step > 0 && (
          <button className="wide" onClick={() => move(step - 1)}>
            Back
          </button>
        )}
        {!item && step < 2 ? (
          <button className="primary wide" onClick={next}>
            {step ? "Check prices & stock" : "Choose options & price"} →
          </button>
        ) : (
          <button className="primary wide" onClick={finish}>
            <Gem />
            {item ? "Save options" : "Generate listing preview"}
          </button>
        )}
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
