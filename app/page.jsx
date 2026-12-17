"use client";
import { useEffect, useState, useRef } from "react";
import {
  Layers,
  Settings2,
  FolderUp,
  ChevronLeft,
  ChevronRight,
  Check,
  ArrowUpRight,
  Trash2,
  Images,
  X,
  Sparkles,
  ShieldCheck,
  LogOut,
  BookOpen,
  PenLine,
  Eye,
  Plus,
  Store,
  LoaderCircle,
} from "lucide-react";
const labels = {
  review: "Needs review",
  approved: "Approved",
  published: "Published",
  publishing: "Publishing",
  check: "Check Etsy",
  simulated: "Simulated",
};
const photo = (k) => "/api/photo?key=" + k;
async function api(action, body) {
  let r = await fetch(
    "/api/" + action,
    body
      ? {
          method: "POST",
          headers: { "x-folio": "1" },
          body: body instanceof FormData ? body : JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  let data = await r.json();
  if (!r.ok) throw new Error(data.error || "Request failed");
  return data;
}
function Modal({ children, close, title }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="Close" className="icon" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Logo() {
  return (
    <strong className="logo">
      <Layers /> Folio
    </strong>
  );
}
export default function Page() {
  const [data, set] = useState(null),
    [id, select] = useState(""),
    [busy, wait] = useState(""),
    [err, error] = useState(""),
    [modal, show] = useState(""),
    [idx, slide] = useState(0),
    [filter, filterBy] = useState("All"),
    [editing, edit] = useState(false);
  const picker = useRef();
  async function refresh() {
    try {
      set(await api("list"));
    } catch (ex) {
      if (ex.message === "Sign in required") set({ locked: true });
      else error(ex.message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  async function run(task, msg = "Saving…") {
    if (busy) return;
    wait(msg);
    error("");
    try {
      await task();
    } catch (ex) {
      error(ex.message);
      if (ex.message === "Sign in required") set({ locked: true });
    } finally {
      wait("");
    }
  }
  function reset(next = "") {
    select(next);
    edit(false);
    slide(0);
    show("");
    error("");
  }
  const all = data?.items || [],
    items = all.filter((x) => filter === "All" || labels[x.status] === filter);
  const row = items.find((x) => x.id === id) || items[0];
  async function importFiles(files, samples = false) {
    show("");
    filterBy("All");
    let groups = new Map(),
      errors = [],
      first = "";
    if (samples) {
      for (let i of [2, 1, 0]) {
        const { title, description, tags, ...product } = await (
          await fetch("/demo/" + i + ".json")
        ).json();
        let images = await Promise.all(
          [0, 1, 2].map(
            async (n) =>
              new File(
                [await (await fetch("/demo/" + i + n + ".jpg")).blob()],
                n + ".jpg",
              ),
          ),
        );
        groups.set(product.name, {
          product,
          images,
          copy: { title, description, tags },
        });
      }
    } else {
      for (let f of files) {
        let path = f.webkitRelativePath.split("/").slice(0, -1).join("/");
        if (!groups.has(path)) groups.set(path, { images: [] });
        let g = groups.get(path);
        if (f.name === "product.json") g.info = f;
        else if (/\.(jpe?g|webp|png)$/i.test(f.name)) g.images.push(f);
      }
    }
    let count = 0;
    for (let [folder, g] of groups) {
      if (!g.info && !g.images.length) continue;
      wait("Preparing folder " + ++count + " of " + groups.size + "…");
      try {
        if (!g.product && !g.info) throw Error("Missing product.json");
        if (g.info?.size > 16000) throw Error("Metadata too large");
        let form = new FormData();
        if (samples) form.append("sample", "yes");
        form.append(
          "product",
          JSON.stringify(g.product || JSON.parse(await g.info.text())),
        );
        g.images
          .sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true }),
          )
          .forEach((f) => form.append("images", f));
        let item = await api("upload", form);
        if (g.copy)
          await api("edit", {
            id: item.id,
            rev: item.rev,
            input: { ...item, ...g.copy },
          });
        first = item.id;
      } catch (ex) {
        errors.push(folder + " — " + ex.message);
      }
    }
    await refresh();
    reset(first);
    error(errors.join(" • ") || (!first ? "No product folders found." : ""));
  }
  function act(action, input) {
    run(
      async () => {
        show("");
        await api(action, {
          id: row.id,
          rev: row.rev,
          input,
          confirm: action === "publish",
        });
        await refresh();
        reset(row.id);
      },
      action === "publish" ? "Processing approved listing…" : "Saving…",
    );
  }
  if (!data) return <main>{err || "Opening studio…"}</main>;
  if (data.locked)
    return (
      <main className="signin">
        <Logo />
        <h1>Welcome back</h1>
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            let password = ev.target.password.value;
            run(async () => {
              await api("login", { password });
              reset();
              await refresh();
            });
          }}
        >
          <label>
            Studio password
            <input name="password" type="password" required />
          </label>
          <button className="primary">
            Sign in <ArrowUpRight />
          </button>
        </form>
        {err}
      </main>
    );
  const locked = row && !["review", "approved"].includes(row.status);
  const format = (x) => x.shop.currency + " " + Number(x.price).toFixed(2);
  const modalProps = { close: () => show("") };
  return (
    <>
      <header>
        <nav>
          <Logo />
          <span className="divider" />
          Listing studio
          <div className="grow" />
          <span className="mode">
            <i />
            {data.live ? "Live mode" : "Demo mode"}
          </span>
          <button
            className="icon"
            aria-label="Settings"
            onClick={() => show("settings")}
          >
            <Settings2 />
          </button>
          {data.gated && (
            <button
              className="icon"
              aria-label="Logout"
              onClick={() =>
                run(async () => {
                  await api("logout", {});
                  location.reload();
                })
              }
            >
              <LogOut />
            </button>
          )}
        </nav>
      </header>
      <main>
        <div className="row heading">
          <div>
            <h1>Listing workspace</h1>
            <p>Review your products before they go live on Etsy.</p>
          </div>
          <div className="actions">
            <button onClick={() => show("guide")}>
              <BookOpen />
              Folder guide
            </button>
            <button className="primary" onClick={() => show("upload")}>
              <FolderUp />
              Import folders
            </button>
          </div>
        </div>
        <input
          hidden
          ref={picker}
          type="file"
          multiple
          webkitdirectory=""
          onChange={(ev) => {
            let f = Array.from(ev.target.files);
            ev.target.value = "";
            if (f.length) run(() => importFiles(f), "Reading folders…");
          }}
        />
        {err && (
          <div className="error" role="alert">
            {err}
            <button className="icon" onClick={() => error("")}>
              <X />
            </button>
          </div>
        )}
        {busy && (
          <div className="busy">
            <LoaderCircle />
            {busy}
          </div>
        )}
        <fieldset disabled={!!busy}>
          {!all.length ? (
            <section className="welcome">
              <div className="collage">
                {[1, 2, 0].map((i) => (
                  <img key={i} src={"/demo/" + i + "0.jpg"} alt="" />
                ))}
              </div>
              <h2>From photos to shop-ready listings</h2>
              <p>
                Choose a folder with product details and photos, or explore
                three sample prints.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  onClick={() => picker.current.click()}
                >
                  <Plus />
                  Choose folder
                </button>
                <button
                  onClick={() =>
                    run(() => importFiles([], true), "Loading samples…")
                  }
                >
                  Try sample batch <ArrowUpRight />
                </button>
              </div>
              <small>
                <ShieldCheck />
                Nothing goes live without your approval.
              </small>
            </section>
          ) : (
            <div className="layout">
              <aside>
                <div className="row">
                  <b>
                    Product queue <em>{all.length}</em>
                  </b>
                  <select
                    aria-label="Filter products"
                    value={filter}
                    onChange={(e) => {
                      filterBy(e.target.value);
                      reset();
                    }}
                  >
                    {["All", ...new Set(all.map((x) => labels[x.status]))].map(
                      (v) => (
                        <option key={v}>{v}</option>
                      ),
                    )}
                  </select>
                </div>
                <div className="queue">
                  {items.map((x) => (
                    <button
                      className={"item " + (row?.id === x.id ? "selected" : "")}
                      key={x.id}
                      onClick={() => reset(x.id)}
                    >
                      <img alt="" src={photo(x.keys[0])} />
                      <div>
                        <b>{x.name}</b>
                        <p>{format(x)}</p>
                        <small className={x.status}>
                          <i />
                          {labels[x.status]}
                        </small>
                      </div>
                    </button>
                  ))}
                </div>
                <button className="add" onClick={() => show("upload")}>
                  <Plus />
                  Add products
                </button>
                <div className="note">
                  <ShieldCheck />
                  <div>
                    <b>Approval required</b>
                    <p>Edits reset approval. Publishing is a separate step.</p>
                  </div>
                </div>
              </aside>
              {row && (
                <section className="panel" key={row.id + row.rev}>
                  <div className="row bar">
                    <div className="actions">
                      <button
                        className={!editing ? "tab active" : "tab"}
                        onClick={() => edit(false)}
                      >
                        <Eye />
                        Preview
                      </button>
                      {!locked && (
                        <button
                          className={editing ? "tab active" : "tab"}
                          onClick={() => edit(true)}
                        >
                          <PenLine />
                          Edit details
                        </button>
                      )}
                    </div>
                    <small className={"pill " + row.status}>
                      <i />
                      {labels[row.status]}
                    </small>
                  </div>
                  {row.warning && <div className="error">{row.warning}</div>}
                  <div className="detail">
                    <div>
                      <div className="hero">
                        <img
                          src={photo(row.keys[idx] || row.keys[0])}
                          alt={row.name}
                        />
                        {row.keys.length > 1 && (
                          <>
                            {[-1, 1].map((n) => (
                              <button
                                key={n}
                                aria-label={
                                  n < 0 ? "Previous image" : "Next image"
                                }
                                className={"arrow " + (n < 0 ? "prev" : "next")}
                                onClick={() =>
                                  slide(
                                    (idx + n + row.keys.length) %
                                      row.keys.length,
                                  )
                                }
                              >
                                {n < 0 ? <ChevronLeft /> : <ChevronRight />}
                              </button>
                            ))}
                          </>
                        )}
                        <span>
                          <Images />
                          {idx + 1} / {row.keys.length}
                        </span>
                      </div>
                      <div className="thumbs">
                        {row.keys.map((k, i) => (
                          <button
                            key={i}
                            aria-label={"Photo " + (i + 1)}
                            className={idx === i ? "current" : ""}
                            onClick={() => slide(i)}
                          >
                            <img src={photo(k)} alt="" />
                          </button>
                        ))}
                      </div>
                      <small>
                        {row.sandbox
                          ? "Demo only • Cannot publish to Etsy"
                          : "Etsy shop #" + row.shop.id}
                      </small>
                    </div>
                    {editing ? (
                      <form
                        id="edit"
                        onSubmit={(ev) => {
                          ev.preventDefault();
                          let v = Object.fromEntries(new FormData(ev.target));
                          for (let key of ["price", "quantity", "taxonomy_id"])
                            v[key] = Number(v[key]);
                          v.tags = v.tags
                            .split(",")
                            .map((t) => t.trim())
                            .filter(Boolean);
                          act("edit", v);
                        }}
                      >
                        <label>
                          Title
                          <input
                            required
                            name="title"
                            maxLength={140}
                            defaultValue={row.title}
                          />
                        </label>
                        <label>
                          Description
                          <textarea
                            name="description"
                            required
                            rows={5}
                            defaultValue={row.description}
                          />
                        </label>
                        <div className="actions">
                          {["price", "quantity", "taxonomy_id"].map((k) => (
                            <label key={k}>
                              {k === "taxonomy_id" ? "Category ID" : k}
                              <input
                                required
                                type="number"
                                min={
                                  k === "price"
                                    ? ".01"
                                    : k === "quantity"
                                      ? 1
                                      : 0
                                }
                                step={k === "price" ? ".01" : 1}
                                name={k}
                                defaultValue={row[k]}
                              />
                            </label>
                          ))}
                        </div>
                        <label>
                          Tags • comma separated, up to 13
                          <textarea
                            name="tags"
                            rows={3}
                            defaultValue={row.tags.join(", ")}
                          />
                        </label>
                        <label>
                          Made by
                          <select name="who_made" defaultValue={row.who_made}>
                            {["i_did", "someone_else", "collective"].map(
                              (x) => (
                                <option key={x}>{x}</option>
                              ),
                            )}
                          </select>
                        </label>
                        <label>
                          When made
                          <input
                            name="when_made"
                            required
                            defaultValue={row.when_made}
                          />
                        </label>
                      </form>
                    ) : (
                      <article>
                        <small>
                          <Store />
                          {row.shop.name}
                          {row.ai && (
                            <>
                              <Sparkles />
                              AI assisted
                            </>
                          )}
                        </small>
                        <h2>{row.title}</h2>
                        <div className="price">
                          {format(row)}{" "}
                          <small>
                            <i />
                            {row.quantity} in stock
                          </small>
                        </div>
                        <hr />
                        <b>Description</b>
                        <p className="copy">{row.description}</p>
                        <b>
                          Search tags <em>{row.tags.length}/13</em>
                        </b>
                        <div className="tags">
                          {row.tags.map((t) => (
                            <span key={t}>{t}</span>
                          ))}
                          {!row.tags.length && <small>No tags added</small>}
                        </div>
                        <details>
                          <summary>Production & category</summary>
                          <p>
                            {row.who_made} · {row.when_made} · Category ID{" "}
                            {row.taxonomy_id || "unset"}
                          </p>
                          <p>{row.facts}</p>
                        </details>
                      </article>
                    )}
                  </div>
                  <footer className="row">
                    {(!locked || row.status === "simulated") && (
                      <button
                        className="icon"
                        aria-label="Remove"
                        onClick={() => show("remove")}
                      >
                        <Trash2 />
                      </button>
                    )}
                    <div className="grow" />
                    {editing ? (
                      <>
                        <button onClick={() => edit(false)}>Cancel</button>
                        <button className="primary" form="edit">
                          Save & preview
                        </button>
                      </>
                    ) : row.status === "review" ? (
                      <button
                        className="primary"
                        onClick={() => act("approve")}
                      >
                        <Check />
                        Approve listing
                      </button>
                    ) : row.status === "approved" ? (
                      <button
                        className="primary"
                        onClick={() => show("publish")}
                      >
                        {row.sandbox ? "Simulate publish" : "Publish on Etsy"}
                        <ArrowUpRight />
                      </button>
                    ) : row.status === "published" ? (
                      <a
                        target="_blank"
                        rel="noreferrer"
                        href={"https://www.etsy.com/listing/" + row.etsyId}
                      >
                        View on Etsy ↗
                      </a>
                    ) : (
                      <small>
                        {row.status === "simulated"
                          ? "Simulation complete • No charge"
                          : "Verify in Shop Manager " + (row.etsyId || "")}
                      </small>
                    )}
                  </footer>
                </section>
              )}
            </div>
          )}
        </fieldset>
      </main>
      {modal === "upload" && (
        <Modal title="Import products" {...modalProps}>
          <p>
            Select one product folder or a parent folder containing several
            products. Each needs product.json and 1–10 photos.
          </p>
          <p>
            {data.ai
              ? "The first photo and supplied facts will be sent to Gemini."
              : "Gemini is off. Listings will use your supplied text."}
          </p>
          <button
            className="primary wide"
            onClick={() => picker.current.click()}
          >
            <FolderUp />
            Choose folder
          </button>
          <button className="wide" onClick={() => show("guide")}>
            View folder format
          </button>
        </Modal>
      )}
      {modal === "guide" && (
        <Modal title="Folder guide" {...modalProps}>
          <p>
            Group each product in its own folder. The lowest numbered photo
            becomes the cover.
          </p>
          <pre>
            {
              "Products/\n  Blue Vase/\n    01.jpg\n    02.jpg\n    product.json"
            }
          </pre>
          <p>
            JPG, PNG or WebP · 8 MB per photo · under 32 MB per folder. Select
            the extracted folder.
          </p>
          <a href="/product.json" download>
            Download product.json template ↓
          </a>
          <p>
            Replace the example details and set the Etsy category ID. Keep demo
            true for testing. Set it to false only for real products.
          </p>
        </Modal>
      )}
      {modal === "settings" && (
        <Modal title="Studio settings" {...modalProps}>
          <p>
            {data.shop.name} · {data.shop.currency} ·{" "}
            {data.live ? "Live" : "Demo"}
          </p>
          <p>
            Gemini {data.ai ? "configured" : "off"} · Etsy{" "}
            {data.connected
              ? "connected"
              : data.configured
                ? "ready to connect"
                : "not configured"}
          </p>
          <p>
            Configure private keys, shipping, processing and shop defaults in
            .env.local. Restart the server to apply changes.
          </p>
          {data.configured && (
            <button
              className="primary"
              onClick={() =>
                run(async () => location.assign((await api("connect", {})).url))
              }
            >
              Connect Etsy
            </button>
          )}
        </Modal>
      )}
      {modal === "remove" && (
        <Modal title="Remove from studio?" {...modalProps}>
          <p>
            This removes the local record for {row.name} and its unshared
            photos.
          </p>
          <button className="primary" onClick={() => act("remove")}>
            Remove
          </button>
        </Modal>
      )}
      {modal === "publish" && (
        <Modal
          title={row.sandbox ? "Simulate publishing?" : "Publish this listing?"}
          {...modalProps}
        >
          <p>
            {row.title} · {format(row)} · {row.quantity} units
          </p>
          <p>
            {row.sandbox
              ? "This is a local simulation. Nothing will be sent to Etsy."
              : "Shop #" +
                row.shop.id +
                " · Category #" +
                row.taxonomy_id +
                " · Shipping #" +
                row.shop.shipping +
                " · Processing #" +
                row.shop.processing +
                ". This will make the listing public. Standard Etsy listing fee $0.20 USD, plus any applicable tax."}
          </p>
          <button className="primary" onClick={() => act("publish")}>
            {row.sandbox ? "Confirm simulation" : "Confirm & publish"}
          </button>
        </Modal>
      )}
    </>
  );
}
