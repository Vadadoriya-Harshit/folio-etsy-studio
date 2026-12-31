"use client";
import { LangPanel } from "./lang";
import { RowsSkeleton } from "./skeleton";
import { useFull } from "./full";
import { useEffect, useRef, useState, useMemo } from "react";
import {
  ArrowUpDown,
  ArrowRight,
  Check,
  FileArchive,
  FolderUp,
  Images,
  Layers,
  SlidersHorizontal,
  Sparkles,
  Search,
  X,
  Eye,
  Download,
  Upload,
  Copy,
  Trash2,
  Store,
  RefreshCw,
  Ellipsis,
} from "lucide-react";
import Papa from "papaparse";
import {
  defaults,
  empty,
  columns,
  presets,
  review,
  editable,
  renderDescription,
  split,
  settings,
} from "../lib/batch";
import QueueProgress from "./queue-progress";
import compact from "./queue-progress.module.css";
import { collect, dropped, photoPreparer } from "../lib/folders";
import { bands, metals, stones, lowest } from "../lib/pricing.js";
import CategorySelect from "./category-select";
import { compactVideo } from "../lib/video-import";
import PhotoActions from "./photo-actions";
import Menu from "./menu";
import ListEditor from "./editor";
import { seo } from "../lib/seo.js";
import RowTime, { useTimers, setTimers } from "./rowtime";
import Switch from "./switch";
import { createLanes } from "../lib/lanes.js";
import Working from "./loader";
import { analyse, ringSizes, metalColors, pickCategory } from "../lib/analyse.js";
import "./bulk.css";
import "./theme.css";
import "./premium.css";
const labels = {
  type: "Product type",
  category: "Etsy category",
  shipping: "Shipping profile",
  processing: "Processing time",
  template: "Description template",
  facts: "Confirmed product facts",
  maker: "Who made it?",
  made: "When made?",
  sku: "SKU",
  alt: "Alt text · one line per photo",
  tags: "Tags · comma separated",
  colors: "Colors",
  sizes: "Sizes",
  sizeLabel: "Variation label",
  personalization: "Personalization",
  attributes: "Attributes",
  quantity: "Stock per option",
};
const grid = [
  "name",
  "title",
  "category",
  "price",
  "quantity",
  "sku",
  "colors",
  "sizes",
];
const masterKeys = Object.keys(defaults);
// the few settings a seller touches; the rest sit under Advanced
const mainKeys = ["chart", "category", "price", "quantity", "sizes", "colors", "personalization", "materials", "facts", "maker", "made", "shipping", "processing"].filter((k) => masterKeys.includes(k));
const advancedKeys = masterKeys.filter((k) => !mainKeys.includes(k));
const hints = {
  colors: "Gold, Silver",
  sizes: "6, 7, 8",
  attributes: "Style: Minimalist",
  personalization: "Enter your engraving",
  template: "{description}",
  category: "Category ID",
  facts: "Only details you can verify",
  materials: "Filled for you. Type only to change it",
  price: "0.00",
};
const choices = {
  type: [
    ["Physical", "Physical"],
    ["Digital", "Digital PDF"],
  ],
  maker: [
    ["i_did", "I did"],
    ["collective", "My shop"],
    ["someone_else", "Someone else"],
  ],
  made: [
    ["made_to_order", "Made to order"],
    ["2020_2026", "2020–2026"],
    ["2010_2019", "2010–2019"],
  ],
};
const working = (r) =>
  ["waiting", "writing", "queued", "checking", "publishing"].includes(r.state);
// row colour: blue = working, green = ready, amber = needs review, red = failed, grey = published
const tone = (r) =>
  working(r) ? "work" : r.state === "failed" ? "bad" : r.state === "published" ? "done" : r.state === "draft" && r.result?.group !== "Ready" ? "review" : "ready";
const photo = (k) => "/api/photo?key=" + k;
const batchName = () =>
  new Date().toISOString().slice(0, 16).replace("T", " ") +
  " · " +
  crypto.randomUUID().slice(0, 4);
const label = (k) => labels[k] || k[0].toUpperCase() + k.slice(1);
const summary = (r) => (r.state === "draft" ? r.result.group : r.state === "published" && r.asDraft ? "Etsy draft" : r.state);
function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className="bulkDialog" onCancel={close}>
      <div className="bline tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2.5!">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function LocalPhotos({ images }) {
  const [urls, setUrls] = useState([]),
    [index, pick] = useState(0);
  useEffect(() => {
    const links = images.map((f) => URL.createObjectURL(f));
    setUrls(links);
    return () => links.forEach((url) => URL.revokeObjectURL(url));
  }, [images]);
  if (!urls.length) return null;
  return (
    <div>
      <img className="bhero" src={urls[index]} alt="Product preview" />
      <div className="btools tw:flex! tw:flex-wrap! tw:gap-2!">
        {urls.map((url, i) => (
          <button key={url} aria-pressed={index === i} onClick={() => pick(i)}>
            <img width="60" height="60" src={url} alt={"View " + (i + 1)} />
          </button>
        ))}
      </div>
    </div>
  );
}
function LocalPreview({ products, master, currency, close }) {
  const [index, pick] = useState(0);
  const product = products[index];
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let active = true;
    setInfo(null);
    if (product.info)
      product.info
        .text()
        .then(JSON.parse)
        .then((x) => {
          if (active) setInfo({ product, x });
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [product]);
  const x = info?.product === product ? info.x : null;
  const name = product.path.split("/").pop();
  const d = {
    ...master,
    name,
    title: name,
    description: typeof x?.facts === "string" ? x.facts : master.facts,
  };
  const price = master.price || Number(x?.price) || "—";
  return (
    <Dialog title="Preview only" close={close}>
      <p>
        Local files only. Nothing is saved or published. Sample details from
        product.json are for this preview only.
      </p>
      <div className="btools tw:flex! tw:flex-wrap! tw:gap-2!">
        <button disabled={!index} onClick={() => pick(index - 1)}>
          Previous
        </button>
        <strong>
          {`${index + 1} of ${products.length}`}
        </strong>
        <button
          disabled={index === products.length - 1}
          onClick={() => pick(index + 1)}
        >
          Next
        </button>
        <select
          aria-label="Preview product"
          value={index}
          onChange={(e) => pick(+e.target.value)}
        >
          {products.map((p, i) => (
            <option key={p.path} value={i}>
              {p.path}
            </option>
          ))}
        </select>
      </div>
      <div className="bpreview tw:mt-4! tw:grid! tw:grid-cols-1! tw:gap-3.5! tw:md:grid-cols-2!">
        <LocalPhotos key={product.path} images={product.images} />
        <div>
          <h2>{name}</h2>
          <strong>
            {currency} {price}
          </strong>
          {product.error && <p className="bwarning">{product.error}</p>}
          <p style={{ whiteSpace: "pre-wrap" }}>
            {renderDescription(d) ||
              "Add product facts in Default settings to preview a description."}
          </p>
          {master.colors && <p>Colors · {master.colors}</p>}
          {master.sizes && (
            <p>
              {master.sizeLabel} · {master.sizes}
            </p>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function Fields({ d, patch, options, keys = masterKeys, disabled = false }) {
  const [toggles, set] = useState({});
  return (
    <div className="bfields tw:grid! tw:grid-cols-2! tw:gap-3.5!">
      {keys.map((k) => {
        const toggle = ["colors", "sizes", "personalization"].includes(k);
        const list =
          choices[k] ||
          (["shipping", "processing"].includes(k) && options?.[k]?.length
            ? options[k].map((o) => [o.id, o.label])
            : null);
        const multi = [
          "attributes",
          "description",
          "template",
          "facts",
          "alt",
        ].includes(k);
        const props = {
          disabled,
          value: d[k],
          onChange: (e) => patch({ [k]: e.target.value }),
          placeholder: hints[k] || "",
          maxLength:
            { template: 2000, description: 9000, alt: 5500, facts: 2000 }[k] ||
            500,
        };
        if (k === "chart") {
          const list = d.chart && d.chart !== "auto" ? d.chart.split(",") : [];
          const band = Object.keys(bands).find((b) => bands[b][1] === d.chart);
          const put = (chart) =>
            patch({
              chart,
              ...(lowest(chart) ? { price: lowest(chart), sizes: "", colors: "" } : {}),
              // preset off: every ring size and metal starts on
              ...(!chart ? { sizes: d.sizes || ringSizes.join(", "), colors: d.colors || metalColors.join(", ") } : {}),
            });
          return (
            <div key={k} className="bfull tw:col-span-full!">
              <label>
                <span>Price preset (Metal × Stone)</span>
                <select
                  disabled={disabled}
                  value={band || (list.length ? "custom" : d.chart || "")}
                  onChange={(e) => put(bands[e.target.value]?.[1] || e.target.value)}
                >
                  <option value="">Off · single price</option>
                  <option value="auto">Auto from folder name</option>
                  {Object.entries(bands).map(([id, [name]]) => (
                    <option key={id} value={id}>{name}</option>
                  ))}
                  {list.length > 0 && !band && <option value="custom">Edited rates</option>}
                </select>
              </label>
              {list.length > 0 && (
                <div className="bchart">
                  {list.map((v, i) => (
                    <label key={i}>
                      <small>{metals[Math.floor(i / 3)]} · {stones[i % 3]}</small>
                      <input
                        type="number"
                        min="1"
                        disabled={disabled}
                        value={v}
                        onChange={(e) => put(list.map((x, j) => (j === i ? e.target.value : x)).join(","))}
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        }
        if (k === "sizes" || k === "colors") {
          const all = k === "sizes" ? ringSizes : metalColors;
          const on = d[k].split(",").map((x) => x.trim()).filter(Boolean);
          const put = (list) => patch({ [k]: list.join(", ") });
          return (
            <details key={k} className="bfull tw:col-span-full!">
              <summary>
                {k === "sizes" ? "Ring sizes (US)" : "Metal colours"} · {on.length} on
              </summary>
              {d.chart ? (
                <p>
                  A price preset uses both Etsy option slots (Metal and Stone), so buyers type their size in the
                  personalization box. Set the preset to "Off · single price" to offer all {all.length} {k === "sizes" ? "sizes" : "metals"} as options.
                </p>
              ) : (
                <div className="bswitches tw:flex! tw:flex-wrap! tw:gap-2!">
                  <button type="button" disabled={disabled} onClick={() => put(on.length ? [] : all)}>
                    {on.length ? "Turn all off" : "Turn all on"}
                  </button>
                  {[...all, ...on.filter((x) => !all.includes(x))].map((v) => (
                    <label key={v}>
                      <input
                        type="checkbox"
                        role="switch"
                        disabled={disabled}
                        checked={on.includes(v)}
                        onChange={(e) =>
                          put(e.target.checked ? [...on, v] : on.filter((x) => x !== v))
                        }
                      />
                      {v}
                    </label>
                  ))}
                </div>
              )}
            </details>
          );
        }
        return (
          <label key={k} className={multi ? "bfull" : ""}>
            <span>
              {toggle && (
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={!!d[k] || !!toggles[k]}
                  onChange={(e) => {
                    set({ ...toggles, [k]: e.target.checked });
                    if (!e.target.checked) patch({ [k]: "" });
                  }}
                />
              )}
              {label(k)}
            </span>
            {(!toggle || toggles[k] || d[k]) &&
              (k === "category" && options?.category?.length ? (
                <CategorySelect {...props} list={options.category} />
              ) : list ? (
                <select {...props}>
                  <option value="">Select…</option>
                  {list.map(([id, n]) => (
                    <option value={id} key={id}>
                      {n}
                    </option>
                  ))}
                </select>
              ) : multi ? (
                <textarea {...props} rows={k === "description" ? 6 : 2} />
              ) : (
                <input
                  {...props}
                  list={k === "category" ? "categories" : undefined}
                />
              ))}
            {k === "category" && (
              <small>
                {options?.category?.find((o) => o.id === d.category)?.label}
              </small>
            )}
            {k === "template" && (
              <small>
                Use{" "}
                {
                  "{description}, {title}, {name}, {facts}, {materials}, {attributes}"
                }
              </small>
            )}
            {k === "attributes" && (
              <small>
                Style, Pattern, Shape, Occasion, Color or Finish · one per line.
                Add {"{attributes}"} to the template.
              </small>
            )}
          </label>
        );
      })}
    </div>
  );
}
function Editor({ r, options, close, save, approve, initialPhoto, changePhoto, busy, feedback }) {
  const [d, set] = useState(r.d),
    [keys, order] = useState(r.keys),
    [i, pick] = useState(Math.min(initialPhoto, Math.max(0, r.keys.length - 1)));
  const changed =
    JSON.stringify(d) !== JSON.stringify(r.d) || keys.join() !== r.keys.join();
  const result = review({ ...r, d }, options, r.live);
  const canEdit = editable(r) && !!keys.length;
  const suggestions = r.suggestions || {};
  const matches = options?.category
    ?.filter(
      (x) =>
        suggestions.category &&
        x.label
          .toLowerCase()
          .includes(suggestions.category.toLowerCase().split("/").pop().trim()),
    )
    .slice(0, 4);
  return (
    <Dialog title="Listing preview" close={close}>
      <div className="bpreview tw:mt-4! tw:grid! tw:grid-cols-1! tw:gap-3.5! tw:md:grid-cols-2!">
        <div>
          {keys.length > 0 && (
            <>
              <img
                className="bhero"
                src={photo(keys[i])}
                alt={d.alt.split("\n")[i] || d.name}
              />
              <div className="btools tw:flex! tw:flex-wrap! tw:gap-2!">
                {keys.map((k, j) => (
                  <button
                    key={k}
                    aria-pressed={j === i}
                    onClick={() => pick(j)}
                  >
                    <img
                      width="46"
                      height="46"
                      alt={"Image " + (j + 1)}
                      src={photo(k)}
                    />
                  </button>
                ))}
              </div>
              {canEdit && i > 0 && (
                <button
                  onClick={() => {
                    const a = d.alt.split("\n"),
                      move = (v) => [v[i], ...v.filter((_, j) => i !== j)];
                    set({
                      ...d,
                      alt: move(keys.map((_, n) => a[n] || "")).join("\n"),
                    });
                    order(move(keys));
                    pick(0);
                  }}
                >
                  Make cover
                </button>
              )}
            </>
          )}
          <div className="btools">
            <PhotoActions row={r} addOnly disabled={changed || busy} change={changePhoto}/>
            <PhotoActions row={r} index={i} disabled={changed || busy} change={changePhoto}/>
          </div>
          {changed && <small>Save your listing edits before changing photos.</small>}
          {feedback && <p role="alert">{feedback}</p>}
          <h2>{d.title}</h2>
          <strong>
            {r.currency} {d.price || "—"} · {d.quantity} per option
          </strong>
          <p>
            {options?.category?.find((o) => o.id === d.category)?.label ||
              d.category}{" "}
            · {d.sku}
          </p>
          {d.sizes && (
            <p>
              {d.sizeLabel} · {d.sizes}
            </p>
          )}
          {d.colors && <p>Colors · {d.colors}</p>}
          <p style={{ whiteSpace: "pre-wrap" }}>{renderDescription(d)}</p>
          {d.personalization && <p>Personalization · {d.personalization}</p>}
          <p>Materials · {d.materials || "Not provided"}</p>
          <p>{d.tags}</p>
          {r.file && <p>File · {r.file}</p>}
          <h3>Completeness · {result.score}%</h3>
          {[...result.reasons, ...r.warnings].length > 0 && (
            <LangPanel>
              {[...result.reasons, ...r.warnings].map((s, i) => (
                <p className="bwarning" key={i}>
                  {s}
                </p>
              ))}
            </LangPanel>
          )}
          {r.suggestions && (
            <div className="bsuggest tw:rounded-xl! tw:bg-(--soft)! tw:p-2.5! tw:text-(--green)!">
              <b>AI suggestions · confirm before use</b>
              {Object.entries(suggestions).map(([k, v]) =>
                v ? (
                  <p key={k}>
                    {label(k)} · {v}
                    {canEdit && ["materials", "attributes"].includes(k) && (
                      <button
                        onClick={() =>
                          set({
                            ...d,
                            [k]: v,
                            ...(k === "attributes" &&
                            !d.template.includes("{attributes}")
                              ? { template: d.template + "\n{attributes}" }
                              : {}),
                          })
                        }
                      >
                        Use confirmed {k}
                      </button>
                    )}
                  </p>
                ) : null,
              )}
              {matches?.map((o) => (
                <button
                  disabled={!canEdit}
                  key={o.id}
                  onClick={() => set({ ...d, category: o.id })}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          <details>
            <summary>
              Publishing history {r.etsyId && " · #" + r.etsyId}
            </summary>
            {r.history.map((h, i) => (
              <p key={i}>
                {new Date(h.at).toLocaleString()} · {h.state} · {h.message}
              </p>
            ))}
          </details>
        </div>
        <div>
          <Fields
            disabled={!canEdit}
            options={options}
            keys={[
              "name",
              "title",
              "description",
              "tags",
              "alt",
              "sku",
              ...masterKeys,
            ]}
            d={d}
            patch={(patch) => set({ ...d, ...patch })}
          />
        </div>
      </div>
      <div className="btools bbar tw:mt-4! tw:flex! tw:justify-end! tw:gap-2! tw:border-t! tw:border-(--line)! tw:bg-(--paper)! tw:py-4!">
        <button onClick={close}>{changed ? "Discard changes" : "Close"}</button>
        {canEdit && (
          <button
            className="primary"
            disabled={!changed}
            onClick={() => save(d, keys)}
          >
            Save corrections
          </button>
        )}
        {r.state === "draft" && !changed && result.group === "Ready" && (
          <button className="primary" onClick={approve}>
            Review approval
          </button>
        )}
        {r.state === "draft" && !changed && result.soft && (
          <button onClick={approve} title="Only style advice is left. You decide.">
            Approve anyway (my risk)
          </button>
        )}
      </div>
    </Dialog>
  );
}
const groupNames = [
  "All",
  "Ready",
  "Needs review",
  "Failed",
  "Approved",
  "Etsy draft",
  "Published",
];
export default function Bulk({ api, data, account, options, settingsOpen }) {
  const timersOn = useTimers();
  const sheetF = useFull();
  const [rows, setRows] = useState([]),
    [selected, select] = useState([]),
    [batch, setBatch] = useState(""),
    [batches, setBatches] = useState([]),
    [unlinked, missing] = useState([]),
    [master, setMaster] = useState({
      ...empty,
      chart: "auto",
      category: String(data.shop.category || ""),
      shipping: String(data.shop.shipping || ""),
      processing: String(data.shop.processing || ""),
    }),
    [templates, library] = useState([]),
    [form, fill] = useState(master),
    [title, name] = useState(""),
    [modal, show] = useState(""),
    [message, tell] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [upload, progress] = useState(null),
    [lost, setLost] = useState([]),
    [previewOnly, previewMode] = useState(false),
    [localProducts, localPreview] = useState([]),
    [q, query] = useState(""),
    [filter, group] = useState("All"),
    [sort, by] = useState(["name", 1]),
    [loading, load] = useState(true),
    [targets, target] = useState([]),
    [field, column] = useState("price"),
    [value, enter] = useState("");
  const folder = useRef(),
    zip = useRef(),
    csv = useRef(),
    sequence = useRef(0),
    pending = useRef(new Map()),
    dirty = useRef(new Map()),
    saving = useRef(null),
    paused = useRef(false),
    stopper = useRef(null),
    last = useRef(null),
    saved = useRef(new Map());
  const call = (body) => api("bulk", body);
  // Pause stops at once: running uploads are cancelled (the server keeps what it already saved, and
  // resuming skips those folders), nothing waits for a retry or for a slow folder to finish.
  const pause = () => {
    paused.current = true;
    progress((u) => (u ? { ...u, pausing: true } : u));
    stopper.current?.abort();
  };
  const [pledge, setPledge] = useState([false, false, false, false]);
  const [risky, setRisky] = useState(false);
  const [layout, setLayout] = useState("editor");
  const search = useRef();
  // the safety checklist starts unticked every time a send window opens
  useEffect(() => (setPledge([false, false, false, false]), setRisky(false)), [modal]);
  useEffect(() => {
    const keys = (e) => {
      if (e.target.closest("input, textarea, select, dialog")) return;
      if (e.key === "/") {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape") select([]);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  useEffect(() => {
    setMaster((m) => ({
      ...m,
      shipping: m.shipping || String(data.shop.shipping || ""),
      processing: m.processing || String(data.shop.processing || ""),
      category: m.category || String(data.shop.category || ""),
    }));
  }, [data.shop.shipping, data.shop.processing, data.shop.category]);
  const active = rows.filter(working).length;
  const [queueClock, setQueueClock] = useState(null);
  const [toolsOpen, openTools] = useState(false);
  const chosen = rows.filter((r) => selected.includes(r._id));
  const currency = data.shop.currency;
  const checked = useMemo(
    () =>
      rows.map((r) => ({
        ...r,
        currency,
        live: data.live,
        result: review(r, options, data.live),
      })),
    [rows, options, data.live, currency],
  );
  // Gemini named a category for a product whose folder name had none: match it to the shop's Etsy list and save it
  const triedCategory = useRef(new Set());
  useEffect(() => {
    const cats = options?.category || [];
    if (!cats.length) return;
    const todo = checked
      .filter((r) => editable(r) && r.keys.length && !r.d.category && !triedCategory.current.has(r._id))
      .map((r) => ({ r, id: pickCategory(r.suggestions?.category, cats) }))
      .filter((x) => x.id);
    if (!todo.length) return;
    todo.forEach((x) => triedCategory.current.add(x.r._id));
    (async () => {
      try {
        await call({
          op: "edit",
          confirm: true,
          destination: account?.id,
          member: account?.member,
          currency,
          shopName: account?.name,
          changes: todo.slice(0, 40).map(({ r, id }) => ({ id: r._id, rev: r.rev, d: { ...r.d, category: id }, order: r.keys })),
        });
        await refresh();
      } catch {}
    })();
  }, [checked, options]);
  const counts = Object.fromEntries([...groupNames, "Original text"].map((n) => [n, 0]));
  const visible = checked
    .filter((r) => {
      const names = [
        "All",
        ...(r.state === "draft" && r.aiOutcome === "kept" ? ["Original text"] : []),
        ...(!working(r) &&
        !["approved", "published", "simulated"].includes(r.state)
          ? [r.result.group]
          : []),
        ...(r.state === "approved"
          ? ["Approved"]
          : r.state === "published"
            ? [r.asDraft ? "Etsy draft" : "Published"]
            : []),
      ];
      names.forEach((n) => counts[n]++);
      return (
        names.includes(filter) &&
        [r.path, r.d.name, r.d.sku, r.d.title, r.d.tags, r.state]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())
      );
    })
    .sort(
      (a, b) =>
        String(a.d[sort[0]] ?? summary(a)).localeCompare(
          String(b.d[sort[0]] ?? summary(b)),
          "en",
          { numeric: true },
        ) * sort[1],
    );
  async function refresh(which = batch, initial = false) {
    const n = ++sequence.current;
    let v = await call({ op: "list", batch: which, initial });
    if (n !== sequence.current) return;
    if (v.queueClock?.daily && v.batch && v.rows.some(r => r.state === "waiting")) {
      const result = await call({ op: "daily-drafts", batch: v.batch });
      if (n !== sequence.current) return;
      if (result.kept) v = await call({ op: "list", batch: v.batch, initial });
    }
    if (n !== sequence.current) return;
    setQueueClock(v.queueClock ? { ...v.queueClock, received: Date.now() } : null);
    const current = v.batch || which || batchName();
    setBatch(current);
    missing(v.unlinked || []);
    setBatches([...new Set([current, ...v.batches])]);
    setRows(
      v.rows.map((r) => {
        const mine = pending.current.get(r._id);
        if (!mine || mine.rev === r.rev) return mine || r;
        // the server changed this product while I was editing (for example the AI just
        // finished): keep the server's version and lay only my own edits over it
        const merged = { ...r, d: { ...r.d, ...(dirty.current.get(r._id) || {}) }, state: "draft" };
        pending.current.set(r._id, merged);
        return merged;
      }),
    );
    if (v.prefs) {
      setMaster(v.prefs.master);
      library(v.prefs.templates);
    }
  }
  useEffect(() => {
    refresh("", true)
      .catch((e) => fail(e.message))
      .finally(() => load(false));
    return () => clearTimeout(last.current);
  }, []);
  useEffect(() => {
    if (!active || upload || busy || !batch) return;
    // Wait for the last response. Overlapping slow reads used to invalidate
    // one another indefinitely through sequence.current.
    let stopped = false, timer;
    async function poll() {
      try { await refresh(); }
      catch (e) { if (!stopped) fail(e.message); }
      finally { if (!stopped) timer = setTimeout(poll, 2400); }
    }
    timer = setTimeout(poll, 2400);
    return () => { stopped = true; clearTimeout(timer); };
  }, [active, batch, busy, !!upload]);
  async function flush() {
    clearTimeout(last.current);
    if (saving.current) await saving.current;
    if (!pending.current.size) return;
    const tasks = Array.from(pending.current.values());
    saving.current = call({
      op: "edit",
      changes: tasks.map((r) => ({ id: r._id, rev: r.rev, d: r.d })),
    })
      .then((res) => {
        const success = new Set(res.updated);
        for (const r of tasks) {
          if (!success.has(r._id)) continue;
          const next = pending.current.get(r._id);
          saved.current.set(r._id, { before: r.rev, after: r.rev + 1 });
          if (next === r) {
            pending.current.delete(r._id);
            dirty.current.delete(r._id);
          }
          else if (next)
            pending.current.set(r._id, { ...next, rev: r.rev + 1 });
        }
        ++sequence.current;
        setRows((prev) =>
          prev.map((r) =>
            success.has(r._id)
              ? { ...r, rev: r.rev + 1, state: "draft", message: "" }
              : r,
          ),
        );
        if (res.errors.length)
          throw Error(res.errors[0] + " Reload to restore the server version.");
        tell("All changes saved");
      })
      .finally(() => {
        saving.current = null;
      });
    await saving.current;
  }
  function inline(r, k, v) {
    const patch = typeof k === "object" ? k : { [k]: v };
    const next = { ...r, d: { ...r.d, ...patch }, state: "draft" };
    dirty.current.set(r._id, { ...(dirty.current.get(r._id) || {}), ...patch });
    pending.current.set(r._id, next);
    setRows((prev) => prev.map((a) => (a._id === r._id ? next : a)));
    tell("Saving…");
    clearTimeout(last.current);
    last.current = setTimeout(() => flush().catch((e) => fail(e.message)), 700);
  }
  async function run(fn) {
    if (busy) return;
    wait(true);
    fail("");
    tell("");
    try {
      await flush();
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function ask(op, list = chosen) {
    // products already saved as Etsy drafts are published from the draft, never created a second time
    if (op === "publish" && data.live) {
      const picked = checked.filter((r) => list.some((x) => x._id === r._id));
      const drafts = picked.filter((r) => r.state === "published" && r.asDraft && r.etsyId);
      if (drafts.length && !picked.some((r) => r.state === "approved")) {
        target(drafts);
        return show("golive");
      }
    }
    target(
      checked
        .filter((r) => list.some((x) => x._id === r._id))
        .filter((r) =>
          op === "approve"
            ? r.state === "draft" && (r.result.group === "Ready" || r.result.soft)
            : op === "publish" || op === "draft"
              ? r.state === "approved"
              : editable(r) && (op === "delete" || r.keys.length),
        ),
    );
    show(op);
  }
  async function change(op, list, extra = {}) {
    const results = [];
    const size = op === "delete" ? 500 : 40;
    let cleanupFailed = 0;
    for (let i = 0; i < list.length; i += size) {
      const res = await call({
        op,
        confirm: true,
        ...extra,
        destination: account?.id,
        member: account?.member,
        currency,
        shopName: account?.name,
        changes: list.slice(i, i + size).map((r) => ({
          id: r._id,
          rev:
            saved.current.get(r._id)?.before === r.rev
              ? saved.current.get(r._id).after
              : r.rev,
          ...(op === "edit" ? { d: r.d, order: r.keys } : {}),
        })),
      });
      cleanupFailed += res.cleanupFailed || 0;
      results.push(...res.errors);
    }
    show("");
    select([]);
    await refresh();
    if (results.length || cleanupFailed)
      fail([results.length && results.length + " skipped · " + results.slice(0, 3).join(" · "),
        cleanupFailed && cleanupFailed + " cloud photos could not be removed."].filter(Boolean).join(" · "));
    else
      tell(
        list.length +
          " product(s) · " +
          {
            edit: "changes saved",
            delete: "removed",
            approve: "approved",
            rewrite: "queued for AI",
            publish: data.live ? "queued for Etsy" : "simulated locally",
          }[op],
      );
  }
  async function savePrefs(d, templates) {
    await call({ op: "prefs", master: d, templates });
    setMaster(d);
    library(templates);
    tell("Settings saved");
  }
  async function receive(input, again = null) {
    if (upload || busy || loading) return;
    const t0 = Date.now();
    progress({ done: 0, total: 0, t0 });
    paused.current = false;
    const stop = (stopper.current = new AbortController());
    fail("");
    tell("");
    let failures = [],
      lostNow = [],
      done = 0,
      skipped = 0,
      invalid = 0;
    try {
      setLost([]);
      const products = again || (await collect(await input));
      if (paused.current) {
        tell("Paused · reselect the same folders to resume.");
        return;
      }
      if (previewOnly) {
        localPreview(products);
        return;
      }
      progress({ done, total: products.length, t0 });
      const existing = new Set(
        rows.filter((r) => r.keys.length).map((r) => r.path),
      );
      const queue = products.filter((p) => !existing.has(p.path));
      skipped = done = products.length - queue.length;
      if (queue.length) {
        // better to say so now than to import every folder with weak titles and tags
        const ai = await call({ op: "ai" }).catch(() => null);
        if (ai?.daily) {
          fail(
            "Gemini's daily limit is used up, so titles and tags cannot be written right now. Nothing was imported. Please try again later, usually after the daily reset.",
          );
          return;
        }
      }
      const videos = queue.filter(p => p.video);
      const stills = queue.filter(p => !p.video);
      const videoTotal = videos.length;
      let videoDone = 0, savedBytes = 0;
      progress(u => ({...u, videoTotal, done, prepared: skipped}));
      // Pipeline: while some folders upload, the next ones are already being shrunk, so the
      // network and the processor are never both waiting. Each saved folder starts its AI job
      // on the server at once, so the writing is spread over the whole import and not at the end.
      const preparePhotos = photoPreparer(stop.signal);
      async function prepare(p) {
        const body = new FormData();
        body.append("settings", JSON.stringify(analyse(master, p.path, options?.category)));
        body.append("path", p.path);
        body.append("batch", batch);
        const { flags, imgs, imageFlags } = await preparePhotos(p.error ? [] : p.images);
        if (flags.length) { body.append("flags", JSON.stringify(flags)); body.append("imageFlags", JSON.stringify(imageFlags)); }
        const photoBytes = imgs.reduce((n, f) => n + f.size, p.pdf?.size || 0);
        if (!p.error && photoBytes > 31 * 1024 * 1024)
          p.error = "Folder exceeds 31 MB even after shrinking the photos";
        let clip = p.video;
        if (clip && !p.error && optimizeVideo) {
          clip = await compactVideo(clip, stop.signal);
          savedBytes += p.video.size - clip.size;
        }
        if (clip && photoBytes + clip.size > 31 * 1024 * 1024) {
          p.ignored = [...(p.ignored || []), clip.name + " (too large together with the photos)"];
          clip = null;
        }
        if (p.ignored?.length) body.append("ignored", p.ignored.join(", ").slice(0, 300));
        if (p.error) body.append("error", p.error);
        else {
          imgs.forEach((f) => body.append("images", f));
          if (clip) body.append("video", clip);
          if (p.pdf) body.append("pdf", p.pdf);
        }
        return { p, body };
      }
      const ready = [], clips = [];
      let preparing = 0,
        lastRefresh = Date.now(),
        refreshing = false;
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      // Decode only one video at a time, alongside the existing photo pool.
      // Keep at most two clips ahead of the network.
      async function clipFeeder() {
        while (videos.length && !paused.current) {
          if (clips.length >= 2) { await wait(80); continue; }
          const p = videos.shift();
          preparing++;
          try { clips.push(await prepare(p)); }
          catch { clips.push({p,body:null}); }
          finally {
            preparing--;
            if (!stop.signal.aborted) progress(u => u && ({...u, prepared:(u.prepared || 0)+1, savedBytes}));
          }
        }
      }
      async function feeder() {
        while (stills.length && !paused.current) {
          if (ready.length + preparing >= 10) {
            await wait(80);
            continue;
          }
          const p = stills.shift();
          preparing++;
          prepare(p)
            .then((job) => ready.push(job), () => ready.push({ p, body: null }))
            .then(() => {
              if (!stop.signal.aborted) progress((u) => (u ? { ...u, prepared: (u.prepared || 0) + 1 } : u));
            })
            .finally(() => preparing--);
        }
      }
      // Adaptive upload: start with 3 folders at a time and add lanes (up to 6) while the total speed
      // keeps improving. A failed or refused upload takes one away (see lib/lanes.js).
      const lanes = createLanes();
      const sizeOf = (form) => { let n = 0; for (const [, v] of form.entries()) n += v?.size || 0; return n; };
      let active = 0, serverMs = 0, served = 0;
      let videoActive = 0;
      async function worker() {
        for (;;) {
          if (paused.current) return;
          if (active >= lanes.allowed) {
            await wait(50);
            continue;
          }
          // Reserve a lane for photos during mixed imports. A video should
          // never reduce adaptive concurrency for the other folders.
          const job = (!videoActive && clips.shift()) || ready.shift() ||
            (!stills.length && videoActive < 2 && clips.shift());
          if (!job) {
            if (!stills.length && !videos.length && !ready.length && !clips.length && !preparing) return;
            await wait(60);
            continue;
          }
          const { p, body } = job;
          if (p.video) videoActive++;
          active++;
          const began = Date.now();
          let clean = true,
            aborted = false;
          if (!body) (failures.push(p.path + " · could not read the photos"), lostNow.push({ p, why: "could not read the photos" }));
          else
            // 502/503/504 mean the server is restarting or busy: wait longer each time (about a minute in all)
            for (let n = 0; n < 6; n++) {
              try {
                const res = await api("bulk-upload", body, undefined, stop.signal);
                if (res.importMs) (serverMs += res.importMs, served++);
                if (res.resumed) skipped++;
                if (res.state === "failed") invalid++;
                break;
              } catch (e) {
                clean = false;
                if (paused.current) {
                  aborted = true;
                  break;
                }
                if (n === 5 || (e.status && ![502, 503, 504].includes(e.status))) {
                  failures.push(p.path + " · " + e.message);
                  lostNow.push({ p, why: e.message });
                  break;
                } else await wait([1500, 4000, 8000, 15000, 25000][n]);
              }
            }
          active--;
          if (aborted) return;
          if (p.video) { videoActive--; videoDone++; }
          // a video that was slow is no reason to slow the photo folders down
          if (body) lanes.finish({ size: sizeOf(body), ok: clean || !!p.video, now: Date.now(), startedAt: began });
          const completed = ++done;
          progress((u) => ({ ...(u || {}), done: completed, videoDone, savedBytes, total: products.length, path: p.path, t0, avg: served ? Math.round(serverMs / served / 100) / 10 : 0 }));
          // show the saved products behind the dialog while the rest still upload
          if (done < products.length && Date.now() - lastRefresh >= 4000 && !refreshing) {
            refreshing = true;
            lastRefresh = Date.now();
            refresh().catch(() => {}).finally(() => (refreshing = false));
          }
        }
      }
      await Promise.all([feeder(), clipFeeder(), ...Array.from({ length: 6 }, worker)]);
      setLost(lostNow);
      await refresh();
      tell(
        (paused.current
          ? "Paused · reselect the same folders to resume. "
          : "") +
          (done - skipped - invalid - failures.length) +
          " imported · " +
          skipped +
          " already saved · " +
          invalid +
          " invalid · " +
          failures.length +
          " upload failures",
      );
      if (failures.length)
        fail(
          failures.length +
            " uploads failed. Reselect to resume. " +
            failures.slice(0, 2).join("; "),
        );
    } catch (e) {
      fail(e.message);
    } finally {
      progress(null);
    }
  }
  function exportCSV() {
    const source = chosen.length ? chosen : rows;
    const contents = Papa.unparse(
      source.map((r) => ({
        id: r._id,
        rev: r.rev,
        ...r.d,
        status: r.state,
        etsyId: r.etsyId || "",
      })),
      { escapeFormulae: true },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", contents], { type: "text/csv" }),
    );
    a.download = "folio-listings.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  async function importCSV(file) {
    if (file.size > 8 * 1024 * 1024) throw Error("CSV exceeds 8 MB.");
    const parsed = Papa.parse(await file.text(), {
      header: true,
      skipEmptyLines: true,
    });
    if (parsed.errors.length || !parsed.data.length || parsed.data.length > 500)
      throw Error("Choose a valid Folio CSV with up to 500 products.");
    const seen = new Set();
    const edits = parsed.data.map((x) => {
      const row = rows.find(
        (r) => r._id === x.id && String(r.rev) === x.rev && editable(r),
      );
      if (!row || seen.has(x.id))
        throw Error("Check CSV IDs and revisions. Export unlocked rows again.");
      seen.add(x.id);
      const d = { ...row.d };
      for (const k of columns)
        if (typeof x[k] === "string")
          d[k] = x[k].replace(/^'(?=[=+@\-\t\r])/, "");
      if (!settings.safeParse(d).success)
        throw Error("Check field lengths in the CSV.");
      return { ...row, d };
    });
    target(edits);
    show("csv");
  }
  useEffect(() => {
    const leaving = (e) => {
      if (upload || pending.current.size) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leaving);
    return () => window.removeEventListener("beforeunload", leaving);
  }, [!!upload]);
  const [optimizeVideo, setOptimizeVideo] = useState(true);
  const [initialPhoto, setInitialPhoto] = useState(0);
  function openPhoto(id, index = 0) {
    setInitialPhoto(index);
    show(id);
  }
  function changePhoto(r, op, key, file) {
    run(async () => {
      const body = new FormData();
      const lastSave = saved.current.get(r._id);
      const rev = lastSave?.before === r.rev ? lastSave.after : r.rev;
      body.set("id", r._id);
      body.set("rev", String(rev));
      body.set("op", op);
      if (key) body.set("key", key);
      if (file) {
        const { imgs, flags } = await photoPreparer(new AbortController().signal)([file]);
        body.set("image", imgs[0]);
        body.set("flags", JSON.stringify(flags));
      }
      const result = await api("edit-photo", body);
      setInitialPhoto(op === "add" ? r.keys.length : Math.max(0, r.keys.indexOf(key)));
      await refresh();
      tell("Photos saved · check description and alt text");
      if (result.cleanupFailed) fail("Photo changed. The old cloud file still needs cleanup.");
    });
  }
  function confirmPhotos(r) {
    if (!window.confirm("I have checked every photo and have the right to use it. I will disclose any AI use in the description.")) return;
    run(async () => {
      const lastSave = saved.current.get(r._id);
      const rev = lastSave?.before === r.rev ? lastSave.after : r.rev;
      await call({op:"confirm-photos", id:r._id, rev});
      await refresh();
      tell("Photo rights confirmed");
    });
  }
  const current = checked.find((r) => r._id === modal);
  const disabled = busy || loading;
  const statuses = {
    approve: "Approve listings",
    publish: data.live ? "Publish on Etsy" : "Simulate publishing",
    delete: "Remove products",
    draft: "Save as Etsy draft",
    golive: "Send live",
    rewrite: "Rewrite with AI",
    csv: "Import CSV changes",
    edit: "Update selected rows",
    copy: "Copy shared settings",
    apply: "Apply default settings",
  };
  const step =
    upload || !rows.length
      ? 0
      : active && rows.some((r) => ["waiting", "writing"].includes(r.state))
        ? 1
        : counts.Approved ||
            rows.some((r) =>
              ["published", "simulated", "queued", "publishing"].includes(
                r.state,
              ),
            )
          ? 4
          : counts.Ready
            ? 3
            : 2;
  const rowsEditable = chosen.some(editable);
  function sortBy(k) {
    by([k, sort[0] === k ? -sort[1] : 1]);
  }
  return (
    <div className={"bulkApp " + compact.workspace}>
      {upload && (
        <Working
          message={upload.pausing ? "Pausing…" : upload.total ? "Importing " + Math.min(upload.done + 1, upload.total) + " of " + upload.total : "Reading folders…"}
          batch={upload.total ? { current: Math.min(upload.done + 1, upload.total), total: upload.total, folder: (upload.path || "Preparing your images…") } : null}
          since={upload.t0}
          stages={upload.total ? [["Folders prepared", Math.min(upload.prepared || 0, upload.total), upload.total],
            ...(upload.videoTotal ? [["Video folders processed" + (upload.savedBytes ? " · " + (upload.savedBytes / 1048576).toFixed(1) + " MB saved" : ""), upload.videoDone || 0, upload.videoTotal]] : []),
            ["Folders processed", upload.done, upload.total]] : null}
          action={{ label: "Pause", run: pause }}
        />
      )}
      {!upload && busy && <Working message="Working…" />}
      <datalist id="categories">
        {options?.category?.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </datalist>
      {unlinked.length > 0 && (
        <button
          onClick={() => {
            name(unlinked[0]);
            show("move");
          }}
        >
          Bring in unconnected drafts ({unlinked.length} batches)
        </button>
      )}
      {modal === "move" && (
        <Dialog title="Move drafts to this shop" close={() => show("")}>
          <p>
            Move completed drafts to {data.shop.name} · #{data.shop.id}. Prices
            and approvals will be cleared so you can confirm {currency} amounts.
            Finish running jobs first.
          </p>
          <select value={title} onChange={(e) => name(e.target.value)}>
            {unlinked.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await call({
                  op: "adopt",
                  confirm: true,
                  destination: data.shop.id,
                  batch: title,
                });
                await refresh(title);
                select([]);
                show("");
              })
            }
          >
            Confirm move
          </button>
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
      <div className="bsteps">
        {["Add photos", "Write text", "Edit", "Check", "Send to Etsy"].map(
          (s, i) => (
            <span key={s} className={i === step ? "bnow" : ""}>
              <b>{i < step ? <Check /> : "0" + (i + 1)}</b>
              {s}
            </span>
          ),
        )}
      </div>
      {!!localProducts.length && (
        <LocalPreview
          products={localProducts}
          master={master}
          currency={currency}
          close={() => localPreview([])}
        />
      )}
      <div className={compact.dock}
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault();
          if (!upload && !disabled) receive(dropped(e.dataTransfer));
        }}>
        {rows.length || loading || upload ? (
          <QueueProgress key={batch} rows={rows} clock={queueClock} upload={upload} loading={loading}
            disabled={disabled} showOriginal={() => {query(""); group("Original text");}}
            keep={() => {
          const ids = rows.filter(r => r.state === "waiting").map(r => r._id);
          if (!ids.length || !window.confirm("Stop Gemini for " + ids.length + " waiting products and keep their current text? Active jobs will finish. You can rewrite drafts later.")) return;
          run(async () => {
            let kept = 0;
            for (let i = 0; i < ids.length; i += 500)
              kept += (await call({op: "keep-drafts", confirm: true, batch, ids: ids.slice(i, i + 500)})).kept;
            await refresh();
            tell(kept + " drafts kept for manual review");
          });
        }} />
        ) : (
          <div className={compact.empty}><FolderUp />
            <div><strong>{previewOnly ? "Preview folders or a ZIP" : "Drop product folders here"}</strong>
              <small>1 folder per product · 1–10 photos · Add weight to the name, e.g. Ring 6-7gm</small>
            </div>
          </div>
        )}
        <div className={compact.add}>
          {upload ? <button onClick={pause}>Pause</button> : <>
            <button disabled={disabled} className="primary" title="Drop folders here or choose a folder" onClick={() => folder.current.click()}>
              <FolderUp /> Choose folder
            </button>
            <button disabled={disabled} onClick={() => zip.current.click()}><FileArchive /> ZIP</button>
          </>}
          <button onClick={settingsOpen} title={data.connected ? "Shop settings" : "Connect Etsy"} aria-label={data.connected ? "Shop settings" : "Connect Etsy"}>
            <Store />{!data.connected && "Connect Etsy"}
          </button>
        </div>
      </div>
      {lost.length > 0 && !upload && (
        <div className="blost" role="alert">
          <div>
            <b>{lost.length} folder{lost.length > 1 ? "s" : ""} did not upload</b>
            <small>Nothing was lost: the photos are still on your computer. {lost.slice(0, 6).map((x) => x.p.path.split("/").pop()).join(", ")}{lost.length > 6 ? " and " + (lost.length - 6) + " more" : ""}</small>
          </div>
          <button className="primary" disabled={disabled} onClick={() => receive(null, lost.map((x) => x.p))}>Retry these {lost.length}</button>
          <button onClick={() => setLost([])}>Dismiss</button>
        </div>
      )}
      <input
        hidden
        type="file"
        ref={folder}
        webkitdirectory=""
        multiple
        onChange={(e) => {
          receive([...e.target.files]);
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        ref={zip}
        multiple
        accept=".zip"
        onChange={(e) => {
          receive([...e.target.files]);
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        ref={csv}
        accept=".csv"
        onChange={(e) => {
          const f = e.target.files[0];
          if (f) run(() => importCSV(f));
          e.target.value = "";
        }}
      />
      {error && (
        <div className="error" role="alert">
          {error}
          <button onClick={() => fail("")}>
            <X />
          </button>
        </div>
      )}
      <div className={"bsheet" + sheetF.cls}>
        <div className={compact.toolbar}>
          <div className="bview" role="group" aria-label="Layout">
              <button aria-pressed={layout === "editor"} onClick={() => setLayout("editor")}>
                Editor
              </button>
              <button aria-pressed={layout === "table"} onClick={() => setLayout("table")}>
                Table
              </button>
            </div>
          {batches.length > 1 && <select
            aria-label="Batch"
            disabled={disabled || !!upload}
            value={batch}
            onChange={(e) =>
              run(async () => {
                select([]);
                group("All");
                query("");
                await refresh(e.target.value);
              })
            }
          >
            {batches.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>}
          <button
              title="Refresh"
              aria-label="Refresh batch"
              onClick={() => run(() => refresh())}
            >
              <RefreshCw />
            </button>
          <small role="status" title={message || "Auto-save on"}>{busy ? "Working…" : message || "Auto-save on"}</small>
          <label className="bsearch">
              <Search />
              <input
                ref={search}
                placeholder="Search products or SKU ( / )"
                value={q}
                onChange={(e) => query(e.target.value)}
              />
            </label>
          <button
            className="primary"
            disabled={disabled}
            onClick={() => {
              fill(master);
              name("");
              show("master");
            }}
          >
            <SlidersHorizontal /> Default settings
          </button>
          <button onClick={() => openTools(true)} title="Batch tools" aria-label="Batch tools" aria-haspopup="dialog"><Ellipsis /></button>
          {sheetF.btn}
        </div>
        {toolsOpen && (
          <Dialog title="Batch tools" close={() => openTools(false)}>
            <div className={compact.tools}>
              <Switch checked={optimizeVideo} onChange={setOptimizeVideo} title="Compress larger videos in your browser before upload">Optimize videos</Switch>
              <small>Use smaller MP4 files when supported. Turn off to upload originals.</small>
              <Switch checked={timersOn} onChange={setTimers} title="Show how long each product took">Show timers</Switch>
              <div onClick={e => { if (e.target.closest("button")) openTools(false); }}>
              <button onClick={() => csv.current.click()} disabled={disabled}>
              <Upload /> Import CSV
            </button>
            <button disabled={!rows.length || disabled} onClick={exportCSV}>
              <Download /> Export
            </button>
          <button
            disabled={disabled || !!upload}
            onClick={() => {
              name("");
              show("new");
            }}
          >
            + New batch
          </button>
          <button
            disabled={disabled || !!upload || !rows.length}
            onClick={() => {
              if (!window.confirm("Delete unpublished products in this batch? Active jobs and published listings will stay.")) return;
              run(async () => {
                const v = await call({ op: "drop", batch, confirm: true });
                select([]);
                await refresh();
                tell(v.removed + " deleted" + (v.skipped ? " · " + v.skipped + " changed and kept" : ""));
                if (v.cleanupFailed) fail(v.cleanupFailed + " cloud photos could not be removed.");
              });
            }}
          >
            <Trash2 /> Delete upload
          </button>


              </div>
            </div>
          </Dialog>
        )}
        {!selected.length && (
        <div className={compact.filters}>
          <div className="btools bfilters">
            {(filter === "Original text" ? [...groupNames, "Original text"] : groupNames).filter((k) => k === "All" || counts[k] > 0 || k === filter).map((k) => (
              <button
                key={k}
                aria-pressed={filter === k}
                onClick={() => group(k)}
              >
                {k} <b>{counts[k]}</b>
              </button>
            ))}
          </div>
          {visible.some((r) => r.result.group === "Ready" && r.state === "draft") && <button
            className="bselready"
            onClick={() =>
              select(
                visible
                  .filter((r) => r.result.group === "Ready" && r.state === "draft")
                  .map((r) => r._id),
              )
            }
          >
            Select ready drafts
          </button>}
          <small>
            {(selected.length ? selected.length + " selected · " : "") + visible.length + " shown"}
            {(q || filter !== "All") && (
              <button type="button" className="clink" onClick={() => { query(""); group("All"); }}>Clear filters</button>
            )}
          </small>
        </div>
        )}
        {!!selected.length && (
          <div className="btools bselection">
            <button className="bclear" onClick={() => select([])} aria-label="Clear selection" title="Clear selection">
              <X />
            </button>
            <b className="bcount">{selected.length + " selected"}</b>
            {selected.length < visible.length && (
              <button type="button" className="clink" onClick={() => select(visible.map((r) => r._id))}>{"Select all " + visible.length}</button>
            )}
            <span className="bgrow" />
            <Menu label="More" icon={<Ellipsis />} className="fmore" align="left">
            <button
              disabled={!rowsEditable}
              onClick={() => {
                enter("");
                ask("edit");
              }}
            >
              Bulk edit
            </button>
            <button onClick={() => ask("apply")}>Apply default settings</button>
            <button disabled={chosen.length < 2} onClick={() => ask("copy")}>
              <Copy /> Copy settings
            </button>
            <hr />
            <button
              disabled={disabled}
              onClick={() => {
                if (!window.confirm("I confirm these photos are my own, and if AI tools were used I will say so in the description."))
                  return;
                run(async () => {
                  await call({ op: "photoOk", ids: selected });
                  await refresh();
                  tell("Photos confirmed for " + selected.length);
                });
              }}
            >
              Photos are mine
            </button>
            <a className="photoLinks" href="https://lens.google.com/" target="_blank" rel="noopener noreferrer" title="Opens Google Lens. Drop your photo there to see if it is on other websites. Nothing is uploaded from this app.">Search photo on Google</a>
            <a className="photoLinks" href="https://tineye.com/" target="_blank" rel="noopener noreferrer" title="Opens TinEye. Drop your photo there to see if it is on other websites. Nothing is uploaded from this app.">TinEye</a>
            <button
              disabled={disabled || selected.length > 25}
              title="Up to 25 products at a time"
              onClick={() =>
                run(async () => {
                  const v = await call({ op: "market", ids: selected });
                  await refresh();
                  tell("Market tags added to " + v.done + " · review before approving");
                })
              }
            >
              <Search /> Market tags
            </button>
            <button disabled={!data.ai} onClick={() => ask("rewrite")}>
              <Sparkles /> Rewrite
            </button>
            <hr />
            <button onClick={() => ask("delete")}>
              <Trash2 /> Delete selected
            </button>
            {checked.some((r) => ["failed", "simulated", "check"].includes(r.state) && selected.includes(r._id)) && (
              <button
                title="Move failed, test-run or interrupted products back to draft"
                onClick={() =>
                  run(async () => {
                    const pick = checked.filter((r) => selected.includes(r._id) && ["failed", "simulated", "check"].includes(r.state));
                    const risky = pick.some((r) => r.state === "check" || r.etsyId);
                    if (risky && !window.confirm("Some of these were interrupted while sending. Open Etsy Shop Manager and make sure they are NOT there yet. Continue?")) return;
                    const res = await call({ op: "reset", ids: pick.map((r) => r._id), checked: risky });
                    select([]);
                    await refresh();
                    tell(res.reset + " product(s) are back in draft");
                  })
                }
              >
                Back to draft
              </button>
            )}
            {checked.some((r) => r.state === "published" && r.asDraft && r.etsyId && selected.includes(r._id)) && (
              <button
                title="Delete the draft from Etsy and remove it here"
                onClick={() =>
                  run(async () => {
                    const pick = checked.filter((r) => selected.includes(r._id) && r.state === "published" && r.asDraft && r.etsyId);
                    if (!window.confirm("Delete " + pick.length + " draft(s) from Etsy? This cannot be undone. Live listings are never deleted.")) return;
                    let done = 0;
                    const bad = [];
                    for (const r of pick) {
                      try {
                        await api("manage", { op: "delete", id: String(r.etsyId), confirm: true });
                        done++;
                      } catch (e) {
                        bad.push(r.d.name + " · " + e.message);
                      }
                    }
                    select([]);
                    await refresh();
                    if (bad.length) fail(bad.length + " not deleted · " + bad.slice(0, 2).join(" · "));
                    else tell(done + " Etsy draft(s) deleted");
                  })
                }
              >
                Delete Etsy draft
              </button>
            )}
            {checked.some((r) => ["published", "simulated", "check", "failed"].includes(r.state) && selected.includes(r._id)) && (
              <button
                title="Remove only the record in this app. Nothing changes on Etsy."
                onClick={() =>
                  run(async () => {
                    const pick = checked.filter((r) => selected.includes(r._id) && ["published", "simulated", "check", "failed"].includes(r.state));
                    if (!window.confirm("Remove " + pick.length + " record(s) from this app? Nothing is deleted on Etsy.")) return;
                    const res = await call({ op: "forget", ids: pick.map((r) => r._id) });
                    select([]);
                    await refresh();
                    tell(res.removed + " record(s) removed from this app");
                    if (res.cleanupFailed) fail(res.cleanupFailed + " cloud photos could not be removed.");
                  })
                }
              >
                Remove record
              </button>
            )}
            </Menu>
            {checked.some((r) => selected.includes(r._id) && !(r.state === "published" && !r.asDraft)) && (
              <>
            <button className="primary" onClick={() => ask("approve")}>
              <Check /> Approve
            </button>
            {data.live ? (
              <Menu label="Send to Etsy" icon={<ArrowRight />} className="bsend" align="right">
                <button onClick={() => ask("draft")}>
                  Save as Etsy draft
                </button>
                <small className="fmenuNote">Safest first step: check it in Etsy Shop Manager, then publish there.</small>
                <hr />
                <button onClick={() => ask("publish")}>
                  Send live
                </button>
              </Menu>
            ) : (
              <button className="primary" onClick={() => ask("publish")}>
                Test run (not sent) <ArrowRight />
              </button>
            )}
              </>
            )}
          </div>
        )}
        {layout === "editor" && (
          <ListEditor
            rows={visible}
            selected={selected}
            select={select}
            inline={inline}
            editable={editable}
            busy={busy}
            show={openPhoto}
            changePhoto={changePhoto} confirmPhotos={confirmPhotos}
            working={working}
            summary={summary}
            options={options}
            ask={ask}
            ai={data.ai}
            Fields={Fields}
          />
        )}
        <div className="bscroll" hidden={layout === "editor"}>
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    aria-label="Select all visible"
                    type="checkbox"
                    checked={
                      !!visible.length &&
                      visible.every((r) => selected.includes(r._id))
                    }
                    onChange={(e) =>
                      select(e.target.checked ? visible.map((r) => r._id) : [])
                    }
                  />
                </th>
                <th>Preview</th>
                {["status", ...grid].map((k) => (
                  <th key={k}>
                    <button onClick={() => sortBy(k)}>
                      {label(k)}
                      <ArrowUpDown />
                    </button>
                  </th>
                ))}
                <th>Description</th>
                <th>SEO</th>
                <th>Etsy ID</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r, i) => (
                <tr key={r._id} data-on={selected.includes(r._id)} data-tone={tone(r)}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Select " + r.d.name}
                      checked={selected.includes(r._id)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, r._id]
                            : selected.filter((id) => id !== r._id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="bthumb"
                      aria-label={"Preview " + r.d.name}
                      onClick={() => openPhoto(r._id)}
                    >
                      {r.keys.length ? (
                        <img
                          loading="lazy"
                          src={photo(r.keys[0]) + "&thumb=1"}
                          alt=""
                        />
                      ) : (
                        <Images />
                      )}
                      <Eye />
                    </button>
                  </td>
                  <td>
                    <button
                      className={
                        "btag " + (r.result.group === "Ready" ? "ok" : "warn")
                      }
                      onClick={() => openPhoto(r._id)}
                    >
                      {summary(r)}
                    </button>
                    <RowTime r={r} />
                    <small>
                      {working(r) || (r.state === "failed" && r.message)
                        ? r.message
                        : r.result.reasons[0] || r.message || r.warnings[0]}
                    </small>
                  </td>
                  {grid.map((k, j) => (
                    <td key={k}>
                      {k === "category" && options?.category?.length ? (
                        <CategorySelect
                          data-cell={i + "-" + j}
                          aria-label={label(k) + " " + (i + 1)}
                          list={options.category}
                          value={r.d[k]}
                          disabled={!editable(r) || !r.keys.length || busy}
                          onChange={(e) => inline(r, k, e.target.value)}
                        />
                      ) : (
                      <input
                        data-cell={i + "-" + j}
                        aria-label={label(k) + " " + (i + 1)}
                        list={k === "category" ? "categories" : undefined}
                        disabled={!editable(r) || !r.keys.length || busy}
                        value={r.d[k]}
                        placeholder={k === "category" ? "Category ID" : "—"}
                        title={r.d[k]}
                        maxLength={500}
                        onChange={(e) => inline(r, k, e.target.value)}
                        onKeyDown={(e) => {
                          const dir = {
                            Enter: [1, 0],
                            ArrowDown: [1, 0],
                            ArrowUp: [-1, 0],
                            ArrowLeft: [0, -1],
                            ArrowRight: [0, 1],
                          }[e.key];
                          if (!dir || (dir[1] && !e.ctrlKey)) return;
                          e.preventDefault();
                          document
                            .querySelector(
                              '[data-cell="' +
                                (i + dir[0]) +
                                "-" +
                                (j + dir[1]) +
                                '"]',
                            )
                            ?.focus();
                        }}
                      />
                      )}
                    </td>
                  ))}
                  <td>
                    {renderDescription(r.d).length >= 50 ? "Written" : "Weak"}
                  </td>
                  <td>
                    {split(r.d.tags).length} tags · {seo({ ...r.d, description: renderDescription(r.d) }, r.keys.length).score}/100
                  </td>
                  <td>{r.etsyId || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && !rows.length && (
          <RowsSkeleton rows={4} />
        )}
        {!visible.length && !(loading && !rows.length) && (
          <div className="bempty tw:px-4.5! tw:py-10! tw:text-center! tw:text-(--muted)!">
            <Layers />
            <h3>
              {loading
                ? "Opening batch…"
                : rows.length
                  ? "No matching products"
                  : "Your first batch starts here"}
            </h3>
            <p>
              {rows.length
                ? "Change the search or filter."
                : "Set a price and common details once. Then choose the parent folder containing all your products."}
            </p>
          </div>
        )}
      </div>
      {modal === "new" && (
        <Dialog title="New batch" close={() => show("")}>
          <input
            placeholder="Batch name"
            maxLength={90}
            value={title}
            onChange={(e) => name(e.target.value)}
          />
          <button
            className="primary"
            disabled={!title.trim() || batches.includes(title.trim())}
            onClick={() =>
              run(async () => {
                select([]);
                group("All");
                query("");
                await refresh(title.trim());
                show("");
              })
            }
          >
            Create batch
          </button>
        </Dialog>
      )}
      {modal === "master" && (
        <Dialog title="Default settings" close={() => show("")}>
          <div className="btools tw:flex! tw:flex-wrap! tw:gap-2!">
            <select
              aria-label="Template library"
              value=""
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                fill(
                  v.startsWith("custom:")
                    ? templates[+v.slice(7)].d
                    : {
                        ...empty,
                        shipping: master.shipping,
                        processing: master.processing,
                        ...presets[v],
                      },
                );
              }}
            >
              <option value="">Template library</option>
              {Object.keys(presets).map((k) => (
                <option key={k}>{k}</option>
              ))}
              {templates.map((t, i) => (
                <option key={i} value={"custom:" + i}>
                  {t.label}
                </option>
              ))}
            </select>
            <input
              placeholder="Save as template…"
              value={title}
              maxLength={90}
              onChange={(e) => name(e.target.value)}
            />
            <button
              disabled={!title.trim() || busy}
              onClick={() =>
                run(async () => {
                  await savePrefs(master, [
                    ...templates.filter((t) => t.label !== title.trim()),
                    { label: title.trim(), d: form },
                  ]);
                  name("");
                })
              }
            >
              Save template
            </button>
          </div>
          <p>
            These apply to every new upload. To change products you already
            uploaded, select them and use More, then Apply default settings.
            Enter only details you can confirm.
          </p>
          <Fields
            d={form}
            patch={(p) => fill({ ...form, ...p })}
            options={options}
            keys={mainKeys}
          />
          <details className="edetails">
            <summary>Advanced</summary>
            <Fields
              d={form}
              patch={(p) => fill({ ...form, ...p })}
              options={options}
              keys={advancedKeys}
            />
          </details>
          <div className="bbar btools tw:mt-4! tw:flex! tw:justify-end! tw:gap-2! tw:border-t! tw:border-(--line)! tw:bg-(--paper)! tw:py-4!">
            <small>{error || message}</small>
            <button
              disabled={busy}
              className="primary"
              onClick={() =>
                run(async () => {
                  await savePrefs(form, templates);
                  show("");
                })
              }
            >
              Save settings
            </button>
          </div>
        </Dialog>
      )}
      {current && (
        <Editor
          key={current._id + ":" + current.keys.join() + (working(current) ? "job" : "ready")}
          changePhoto={changePhoto} initialPhoto={initialPhoto} busy={busy} feedback={error}
          r={current}
          options={options}
          close={() => show("")}
          approve={() => ask("approve", [current])}
          save={(d, keys) =>
            run(() => change("edit", [{ ...current, d, keys }]))
          }
        />
      )}
      {statuses[modal] && (
        <Dialog title={statuses[modal]} close={() => show("")}>
          <p>
            {targets.length} eligible out of{" "}
            {modal === "csv"
              ? targets.length
              : selected.length || targets.length}{" "}
            · {data.shop.name} · {currency}
          </p>
          {modal === "edit" && (
            <div className="btools tw:flex! tw:flex-wrap! tw:gap-2!">
              <select value={field} onChange={(e) => column(e.target.value)}>
                {columns.map((k) => (
                  <option key={k} value={k}>
                    {label(k)}
                  </option>
                ))}
              </select>
              <Fields
                d={{ ...empty, [field]: value }}
                keys={[field]}
                options={options}
                patch={(p) => enter(p[field])}
              />
            </div>
          )}
          {modal === "copy" && (
            <p>
              Copy shared settings from {targets[0]?.d.name} to the remaining
              products. Individual copy, images and SKUs stay unchanged.
            </p>
          )}
          {modal === "apply" && (
            <p>
              Replace common settings with the current master, including price,
              variations and stock.
            </p>
          )}
          {modal === "rewrite" && (
            <p>
              Replace titles, descriptions, alt text and tags. Review all AI
              suggestions for accuracy.
            </p>
          )}
          {modal === "approve" && (
            <p>
              I have reviewed these details, including AI-generated copy,
              photos, prices and stock. Approval alone will not publish.
            </p>
          )}
          {modal === "approve" && targets.some((r) => r.result.group !== "Ready") && (
            <div className="pledge">
              <b>{targets.filter((r) => r.result.group !== "Ready").length} product(s) still have review notes:</b>
              <ul>
                {targets.filter((r) => r.result.group !== "Ready").slice(0, 6).map((r) => (
                  <li key={r._id}>{r.d.name}: {r.result.reasons.join("; ")}</li>
                ))}
              </ul>
              <small>These are advice only. Anything Etsy would reject, or that breaks its rules, stays blocked.</small>
              <label>
                <input type="checkbox" checked={risky} onChange={(e) => setRisky(e.target.checked)} />
                I have read these notes and I send these products to Etsy at my own risk.
              </label>
            </div>
          )}
          {modal === "publish" && (
            <p>
              {data.live
                ? "This activates listings on Etsy. Etsy fees apply. Verify shop #" +
                  account?.id +
                  " and all prices before confirming."
                : "This is a local simulation. No listings will be sent to Etsy."}
            </p>
          )}
          {modal === "golive" && (
            <p>
              This publishes {targets.length} existing Etsy draft{targets.length > 1 ? "s" : ""} in shop #{account?.id}. No
              new listing is created. Etsy charges its listing fee when a draft goes live. Check prices and photos in Shop
              Manager first if you edited them there.
            </p>
          )}
          {modal === "draft" && (
            <p>
              This creates drafts in Etsy shop #{account?.id}. They are not live and no
              listing fee is charged now. Check and publish them in Shop Manager.
            </p>
          )}
          {data.live && ["draft", "publish", "golive"].includes(modal) && (
            <div className="pledge">
              <b>Before you send, please confirm:</b>
              {[
                "The photos are my own, or I have the right to use them.",
                "I made these items, or the people who make them are added as production partners in my Etsy shop.",
                "I read every title and description myself. If AI helped with the text or the pictures, I have said so where Etsy asks.",
                "Each listing has at least one unedited photo of the actual item against a real background, and any edited or AI picture shows the item the buyer will receive.",
              ].map((t, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    checked={pledge[i]}
                    onChange={(e) => setPledge(pledge.map((v, j) => (j === i ? e.target.checked : v)))}
                  />
                  {t}
                </label>
              ))}
            </div>
          )}
          {modal === "delete" && (
            <p>Remove the selected drafts and their photos permanently?</p>
          )}
          <div className="bconfirm tw:max-h-[40vh]! tw:overflow-auto! tw:py-3!">
            {targets.map((r) => (
              <div className="bline tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-2.5!" key={r._id}>
                <span>
                  {r.d.title} · {r.d.sku}
                </span>
                <b>
                  {currency} {r.d.price}
                </b>
              </div>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="btools bbar tw:mt-4! tw:flex! tw:justify-end! tw:gap-2! tw:border-t! tw:border-(--line)! tw:bg-(--paper)! tw:py-4!">
            <button onClick={() => show("")}>Cancel</button>
            <button
              className="primary"
              disabled={
                !targets.length ||
                busy ||
                (modal === "copy" && targets.length < 2) ||
                (data.live &&
                  ["publish", "approve", "draft", "golive"].includes(modal) &&
                  !account) ||
                (data.live && ["draft", "publish", "golive"].includes(modal) && !pledge.every(Boolean)) ||
                (modal === "approve" && targets.some((r) => r.result.group !== "Ready") && !risky)
              }
              onClick={() =>
                run(async () => {
                  if (modal === "csv") return change("edit", targets);
                  if (["apply", "copy", "edit"].includes(modal)) {
                    const source = modal === "apply" ? master : targets[0].d;
                    const patch =
                      modal === "edit"
                        ? { [field]: value }
                        : Object.fromEntries(
                            masterKeys.map((k) => [k, source[k]]),
                          );
                    return change(
                      "edit",
                      targets
                        .slice(modal === "copy" ? 1 : 0)
                        .map((r) => ({ ...r, d: { ...r.d, ...patch } })),
                    );
                  }
                  if (modal === "golive") {
                    const res = await call({ op: "golive", confirm: true, ids: targets.map((r) => r._id), destination: account?.id });
                    show("");
                    select([]);
                    await refresh();
                    if (res.errors.length) fail(res.errors.length + " not published · " + res.errors.slice(0, 3).join(" · "));
                    else tell(res.updated.length + " listing(s) are live on Etsy");
                    return;
                  }
                  if (modal === "draft")
                    return change("publish", targets, { draft: true });
                  if (modal === "approve") return change("approve", targets, { accept: targets.some((r) => r.result.group !== "Ready") });
                  return change(modal, targets);
                })
              }
            >
              {busy ? "Saving…" : "Confirm · " + statuses[modal]}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
