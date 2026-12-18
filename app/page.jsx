"use client";
import SignIn from "./signin";
import { createPreviewSession } from "../lib/preview";
import {
  Dashboard,
  Steps,
  ActivityLog,
  identity,
  destination,
} from "./dashboard";
import { Defaults } from "./defaults";
import { Jewellery, Summary } from "./jewellery";
import { Gem } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import {
  Layers,
  Activity,
  CircleCheck,
  TriangleAlert,
  LayoutDashboard,
  RefreshCw,
  Search,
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
let sellerId = "",
  shopId = "",
  preview = null;
const photo = (k) => (preview ? preview.photo(k) : "/api/photo?key=" + k);
function enterPreview(initial) {
  preview = createPreviewSession(initial);
  return preview.list();
}
async function api(action, body, job) {
  if (preview) return preview.call(action, body);
  let r = await fetch(
    "/api/" + action,
    body
      ? {
          method: "POST",
          headers: {
            "x-folio": "1",
            "x-seller": sellerId,
            "x-shop": shopId,
            ...(job ? { "x-job": job } : {}),
          },
          body: body instanceof FormData ? body : JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const text = await r.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {}
  if (!r.ok) throw new Error(data.error || "Request failed");
  if (action === "list") {
    if (data.preview) return enterPreview(data);
    const nextSeller = data.seller?.id || "";
    if (sellerId && sellerId !== nextSeller) {
      location.reload();
      throw Error("Sign in required");
    }
    sellerId = nextSeller;
    shopId = data.shop?.id || "";
  }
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
  const [invite, setInvite] = useState(""),
    [data, set] = useState(null),
    [id, select] = useState(""),
    [busy, wait] = useState(""),
    [err, error] = useState(""),
    [modal, show] = useState(""),
    [idx, slide] = useState(0),
    [filter, filterBy] = useState("All"),
    [editing, edit] = useState(false);
  const [account, setAccount] = useState(null),
    [profiles, setProfiles] = useState(null),
    [issue, setIssue] = useState(""),
    [checking, check] = useState(false),
    [events, record] = useState([]),
    [toast, tell] = useState(""),
    [query, search] = useState(""),
    [batch, setBatch] = useState(null);
  useEffect(() => {
    if (!data?.seller) return;
    function checkSession() {
      if (!document.hidden)
        api("session", {}).catch((e) => {
          if (e.message === "Sign in required") location.reload();
        });
    }
    const timer = setInterval(checkSession, 60000);
    document.addEventListener("visibilitychange", checkSession);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkSession);
    };
  }, [data?.seller?.id]);
  const picker = useRef(),
    queue = useRef(),
    once = useRef(false),
    timer = useRef();
  function notice(text, bad = false) {
    record((old) =>
      [{ text, bad, time: new Date().toLocaleTimeString() }, ...old].slice(
        0,
        60,
      ),
    );
    clearTimeout(timer.current);
    tell(bad ? "" : text);
    if (bad) error(text);
    else timer.current = setTimeout(() => tell(""), 3600);
  }
  function connect() {
    show("");
    run(
      async () => location.assign((await api("connect", {})).url),
      "Opening Etsy…",
    );
  }
  async function verify() {
    check(true);
    setAccount(null);
    setIssue("");
    try {
      const { account: a, shop, options } = await api("verify", {});
      setProfiles(options);
      set((d) => ({ ...d, shop }));
      if (
        !shop.shipping ||
        !shop.processing ||
        Object.keys(options.errors).length ||
        Object.keys(options).some(
          (k) => shop[k] && !options[k].some((x) => x.id === shop[k]),
        )
      )
        show("settings");
      setAccount(a);
      notice("Verified Etsy shop · " + a.name);
    } catch (ex) {
      setIssue(ex.message);
      notice(ex.message, true);
    } finally {
      check(false);
    }
  }
  async function track(action, body) {
    const job = crypto.randomUUID();
    let active = true,
      inFlight = false;
    const interval = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const s = await api("progress?job=" + job);
        if (active && s.message) wait(s.message);
      } catch {
      } finally {
        inFlight = false;
      }
    }, 650);
    try {
      return await api(action, body, job);
    } finally {
      active = false;
      clearInterval(interval);
    }
  }
  function choose(key, next = "") {
    filterBy(key);
    search("");
    reset(next);
    requestAnimationFrame(() =>
      queue.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  async function refresh() {
    try {
      const result = await api("list");
      set(result);
      if (!result.connected) setAccount(null);
      return result;
    } catch (ex) {
      if (ex.message === "Sign in required") {
        reset();
        setAccount(null);
        record([]);
        set({ locked: true });
      } else throw ex;
    }
  }
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const incoming = new URLSearchParams(location.hash.slice(1)).get("invite");
    if (incoming) {
      history.replaceState(null, "", "/");
      setInvite(incoming);
      set({ locked: true });
      return;
    }
    const oauth = new URLSearchParams(location.search).get("oauth");
    if (oauth) history.replaceState(null, "", location.pathname);
    refresh()
      .then((d) => {
        if (oauth === "busy")
          notice(
            "Another Etsy operation is running. Connect again when it finishes.",
            true,
          );
        else if (oauth === "failed")
          notice(
            "Etsy login failed. Check that this account owns a shop and reconnect.",
            true,
          );
        else if (d?.connected) verify();
      })
      .catch((ex) => notice(ex.message, true));
  }, []);
  async function run(task, msg = "Saving…") {
    if (busy) return;
    wait(msg);
    error("");
    try {
      await task();
    } catch (ex) {
      if (ex.message.startsWith("Etsy") || ex.message.startsWith("Reconnect")) {
        setAccount(null);
        setIssue(ex.message);
      }
      notice(ex.message, true);
      if (ex.message === "Sign in required") {
        reset();
        setAccount(null);
        record([]);
        set({ locked: true });
      }
    } finally {
      setBatch(null);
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
    items = all.filter(
      (x) =>
        (filter === "All" || labels[x.status] === filter) &&
        [x.name, x.title, ...x.tags]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  const row = items.find((x) => x.id === id) || items[0];
  async function importFiles(files, samples = false) {
    show("");
    filterBy("All");
    search("");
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
    for (const [key, g] of groups)
      if (!g.info && !g.images.length) groups.delete(key);
    for (let [folder, g] of groups) {
      if (!g.info && !g.images.length) continue;
      setBatch({ current: ++count, total: groups.size, folder });
      wait("Uploading product photos…");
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
        let item = await track("upload", form);
        if (g.copy)
          await api("edit", {
            id: item.id,
            rev: item.rev,
            input: { ...item, ...g.copy },
          });
        first = item.id;
        notice(
          item.name +
            " · " +
            (item.warning || (item.ai ? "AI copy ready" : "Preview ready")),
        );
      } catch (ex) {
        errors.push(folder + " — " + ex.message);
      }
    }
    await refresh();
    reset(first);
    if (first)
      notice(
        count - errors.length + " of " + count + " imported · Ready for review",
      );
    if (errors.length || !first)
      notice(errors.join(" • ") || "No product folders found.", true);
  }
  function act(action, input) {
    run(
      async () => {
        show("");
        const result = await track(action, {
          id: row.id,
          rev: row.rev,
          input: action === "publish" ? account : input,
          confirm: action === "publish",
        });
        await refresh();
        filterBy("All");
        search("");
        reset(row.id);
        if (result.status === "check") notice(result.warning, true);
        else
          notice(
            row.name +
              " · " +
              {
                approve: "Approved, awaiting confirmation",
                variants: "Options updated · Review again",
                edit: "Saved for review",
                remove: "Removed from studio",
                publish: row.sandbox
                  ? "Demo complete · No fee"
                  : "Published to " + result.destination?.name,
              }[action],
          );
      },
      {
        approve: "Recording approval…",
        remove: "Removing product…",
        variants: "Updating combinations…",
        edit: "Saving changes…",
        publish: row.sandbox ? "Simulating…" : "Checking Etsy destination…",
      }[action],
    );
  }
  if (!data)
    return err ? (
      <main className="signin sellerLogin">
        <Logo />
        <small>
          <TriangleAlert />
          Studio status
        </small>
        <h1>Studio unavailable</h1>
        <p className="error">{err}</p>
        <button
          className="primary wide"
          onClick={() => {
            error("");
            refresh().catch((ex) => notice(ex.message, true));
          }}
        >
          <RefreshCw />
          Retry connection
        </button>
        <button
          className="wide"
          onClick={() => {
            error("");
            set(
              enterPreview({
                callback: location.origin + "/api/callback",
              }),
            );
          }}
        >
          Open demo preview
          <ArrowUpRight />
        </button>
      </main>
    ) : (
      <main className="signin sellerLogin">
        <Logo />
        <p>Opening studio…</p>
      </main>
    );
  if (data.locked)
    return (
      <SignIn api={api} invite={invite}>
        <Logo />
      </SignIn>
    );
  const blocked =
    row &&
    !row.sandbox &&
    (!data.live ||
      !account?.active ||
      account.id !== row.shop.id ||
      account.currency !== row.shop.currency ||
      !row.taxonomy_id ||
      !row.shop.shipping ||
      !row.shop.processing ||
      JSON.stringify(row.shop) !== JSON.stringify(data.shop));
  const locked = row && !["review", "approved"].includes(row.status);
  const format = (x) => x.shop.currency + " " + Number(x.price).toFixed(2);
  const modalProps = { close: () => show("") };
  return (
    <>
      <header inert={!!busy}>
        <nav>
          <Logo />
          <span className="divider" />
          <button
            className="navpage"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <LayoutDashboard />
            Dashboard
          </button>
          <button className="navpage" onClick={() => choose("All")}>
            Listings
          </button>
          <div className="grow" />
          <button className="navAccount" onClick={() => show("settings")}>
            <Store />
            <span>
              {checking ? "Verifying…" : identity(data, account)}
              {account && <small>#{account.id}</small>}
            </span>
          </button>
          <span className={data.live ? "mode live" : "mode"}>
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
          <button
            className="icon"
            aria-label="Session activity"
            onClick={() => show("activity")}
          >
            <Activity />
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
        <small style={{ marginTop: 14 }}>
          The term 'Etsy' is a trademark of Etsy, Inc. This application uses the
          Etsy API but is not endorsed or certified by Etsy, Inc.
        </small>
        <div className="row heading" inert={!!busy}>
          <div>
            <h1>Jewellery studio</h1>
            <p>See what sells and prepare your next listing.</p>
          </div>
          <div className="actions">
            <button onClick={() => show("guide")}>
              <BookOpen />
              Folder guide
            </button>
            <button
              className="primary"
              onClick={() =>
                show(
                  data.live &&
                    (!account || !data.shop.shipping || !data.shop.processing)
                    ? "settings"
                    : "newJewel",
                )
              }
            >
              <Gem />
              New jewellery
            </button>
            <button onClick={() => show("upload")}>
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
        {toast && !busy && !err && (
          <div className="toast" role="status">
            <CircleCheck />
            {toast}
            <button aria-label="Dismiss" onClick={() => tell("")}>
              <X />
            </button>
          </div>
        )}
        {err && (
          <div className="error" role="alert">
            <TriangleAlert />
            {err}
            <button className="icon" onClick={() => error("")}>
              <X />
            </button>
          </div>
        )}
        {busy && (
          <div className="working" role="status">
            <div>
              <LoaderCircle />
              <b>{busy}</b>
            </div>
            {batch && (
              <p>
                Folder {batch.current} / {batch.total} · {batch.folder}
              </p>
            )}
            <progress
              max={batch?.total || 1}
              value={batch ? batch.current - 1 : undefined}
            />
          </div>
        )}
        <fieldset disabled={!!busy}>
          <Dashboard
            api={api}
            data={data}
            account={account}
            checking={checking}
            issue={issue}
            filter={filter}
            choose={choose}
            connect={
              !data.preview &&
              !data.connected &&
              data.configured &&
              data.callback.startsWith("https://")
                ? connect
                : null
            }
            onOpen={show}
          />
          <div ref={queue} className="workspaceTitle">
            <h2>Listing workspace</h2>
            <small>
              {items.length} of {all.length} products
            </small>
          </div>
          {!all.length ? (
            <section className="welcome">
              <h2>Create your first piece</h2>
              <p>
                Add photos, select options and check the preview before
                publishing.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  onClick={() =>
                    show(
                      data.live &&
                        (!account ||
                          !data.shop.shipping ||
                          !data.shop.processing)
                        ? "settings"
                        : "newJewel",
                    )
                  }
                >
                  <Gem /> New jewellery
                </button>
                {!data.connected && !data.live && (
                  <button
                    onClick={() =>
                      run(() => importFiles([], true), "Loading samples…")
                    }
                  >
                    Try sample batch <ArrowUpRight />
                  </button>
                )}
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
                    {["All", ...Object.values(labels)].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </div>
                <div className="search">
                  <Search />
                  <input
                    placeholder="Search products or tags"
                    aria-label="Search listings"
                    value={query}
                    onChange={(e) => {
                      search(e.target.value);
                      reset();
                    }}
                  />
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
              {!row && (
                <section className="empty">
                  <Search />
                  <h2>No matching listings</h2>
                  <button onClick={() => choose("All")}>Clear filters</button>
                </section>
              )}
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
                  <Steps row={row} />
                  {row.variants && (
                    <div style={{ padding: "0 16px" }}>
                      <Summary
                        value={row.variants}
                        currency={row.shop.currency}
                      />
                    </div>
                  )}
                  {!locked && !editing && (
                    <div style={{ padding: "0 16px" }}>
                      <button className="wide" onClick={() => show("options")}>
                        <Gem />
                        {row.variants
                          ? "Edit size & colour"
                          : "Add jewellery options"}
                      </button>
                    </div>
                  )}
                  {blocked && row.status === "approved" && (
                    <div className="error">
                      Publishing paused. Verify the seller, currency, shop
                      defaults and category ID.
                      <button onClick={() => show("settings")}>Settings</button>
                    </div>
                  )}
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
                                readOnly={!!row.variants && k !== "taxonomy_id"}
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
                          {destination(row, account)}
                          {row.ai && (
                            <>
                              <Sparkles />
                              AI assisted
                            </>
                          )}
                        </small>
                        <h2>{row.title}</h2>
                        <div className="price">
                          {row.variants ? "From " : ""}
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
                        disabled={!!blocked}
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
      {modal === "options" && row && (
        <Modal title="Jewellery options" {...modalProps}>
          <Jewellery
            templatesFromShop={data.preview ? undefined : data.templates}
            saveRemote={async (list) => {
              await api("templates", { list });
              set((d) => ({ ...d, templates: list }));
            }}
            item={row}
            shop={row.shop}
            submit={(value) => act("variants", value)}
          />
        </Modal>
      )}
      {modal === "newJewel" && (
        <Modal title="New jewellery" {...modalProps}>
          <Jewellery
            templatesFromShop={data.preview ? undefined : data.templates}
            saveRemote={async (list) => {
              await api("templates", { list });
              set((d) => ({ ...d, templates: list }));
            }}
            categories={!data.preview && data.configured ? api : null}
            shop={data.shop}
            live={data.live}
            ai={data.ai}
            submit={(form) =>
              run(async () => {
                show("");
                const item = await track("upload", form);
                await refresh();
                filterBy("All");
                search("");
                reset(item.id);
                notice(
                  item.name +
                    " · Review " +
                    (item.variants?.rows.length || 1) +
                    " combinations",
                );
                requestAnimationFrame(() =>
                  queue.current?.scrollIntoView({ behavior: "smooth" }),
                );
              }, "Preparing jewellery preview…")
            }
          />
        </Modal>
      )}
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
      {modal === "activity" && (
        <Modal title="Activity" {...modalProps}>
          <ActivityLog
            data={data}
            events={events}
            choose={choose}
            labels={labels}
          />
        </Modal>
      )}
      {modal === "settings" && (
        <Modal title="Etsy account" {...modalProps}>
          <div className="profile">
            <Store />
            <div>
              <b>{checking ? "Checking Etsy…" : identity(data, account)}</b>
              <small>
                {account
                  ? "Verified shop #" + account.id
                  : "Connect to find your shop automatically"}
              </small>
            </div>
          </div>
          {account && (
            <>
              <p>
                Signed in as{" "}
                <a
                  href={"https://www.etsy.com/people/" + account.member}
                  target="_blank"
                  rel="noreferrer"
                >
                  Etsy member #{account.member}
                </a>
              </p>
              <a
                target="_blank"
                rel="noreferrer"
                href={
                  "https://www.etsy.com/shop/" +
                  encodeURIComponent(account.name)
                }
              >
                Open {account.name} ↗
              </a>
              {account.icon && (
                <img alt="Shop logo" className="shopIcon" src={account.icon} />
              )}
              <p>{account.title}</p>
              <p>Verified {new Date(account.checked).toLocaleString()}</p>
              {!account.active && (
                <div className="error">Shop closed or on vacation.</div>
              )}
              {account.currency !== data.shop.currency && (
                <div className="error">
                  Refresh shop settings to use {account.currency}.
                </div>
              )}
            </>
          )}
          {data.seller && (
            <p>
              Signed in as <b>{data.seller.email}</b>
            </p>
          )}
          {account && profiles && (
            <Defaults
              key={account.checked}
              shop={data.shop}
              options={profiles}
              refresh={verify}
              save={async (input) => {
                const result = await api("defaults", input);
                setProfiles(result.options);
                await refresh();
                reset();
                notice("Saved listing defaults for " + result.account.name);
              }}
            />
          )}
          {issue && <p className="error">{issue}</p>}
          {data.preview ? (
            <>
              <p>
                Interactive demo · Photos stay in this tab. Etsy sign-in and
                publishing are available in the installed studio.
              </p>
              {data.config && (
                <details>
                  <summary>Server configuration</summary>
                  <div className="log">
                    {Object.entries({
                      Database: data.config.mongodb
                        ? "Configured"
                        : "Missing MONGODB_URI",
                      "App key": data.config.appKey
                        ? "Configured"
                        : "Missing 64-hex APP_KEY",
                      Origin: data.config.origin
                        ? "Valid"
                        : "Invalid APP_ORIGIN",
                      "Etsy API": data.config.etsy
                        ? "Configured"
                        : "Missing API credentials",
                      Gemini: data.config.gemini ? "Configured" : "Off",
                      Cloudinary: data.config.cloudinary
                        ? "Configured"
                        : "Optional (MongoDB)",
                    }).map(([k, v]) => (
                      <div className="line" key={k}>
                        {k}
                        <strong>{v}</strong>
                      </div>
                    ))}
                  </div>
                  <p>
                    Set MONGODB_URI and APP_KEY in .env or .env.local and
                    restart the server to enable seller accounts and persistent
                    storage.
                  </p>
                </details>
              )}
            </>
          ) : (
            <details>
              <summary>Shop configuration</summary>
              <div className="log">
                {Object.entries({
                  "Studio login": data.seller ? "Seller" : "Local demo",
                  "Etsy API": data.configured
                    ? "Configured"
                    : "Missing API credentials",
                  Currency: data.shop.currency,
                  "Shipping profile": data.shop.shipping || "Missing",
                  "Processing profile": data.shop.processing || "Missing",
                  "Return policy": data.shop.returns || "Unset",
                  Gemini: data.ai ? "Configured" : "Off",
                }).map(([k, v]) => (
                  <div className="line" key={k}>
                    {k}
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <p>
                Set app credentials in .env.local. Shop details come from Etsy.
                Register this HTTPS callback on Etsy and restart the studio.
              </p>
              <code>{data.callback}</code>
              {!data.callback.startsWith("https://") && (
                <p>Set APP_ORIGIN to your HTTPS address before connecting.</p>
              )}
            </details>
          )}
          {data.connected && (
            <button
              className="wide"
              disabled={checking}
              onClick={() => {
                show("");
                run(verify, "Checking Etsy account…");
              }}
            >
              <RefreshCw />
              Verify again
            </button>
          )}
          {!data.preview &&
            data.configured &&
            !data.callback.startsWith("https://") && (
              <p className="error">
                Connect requires an HTTPS address. See Shop configuration for
                the callback URL.
              </p>
            )}
          {!data.preview && data.configured && (
            <button
              className="primary wide"
              disabled={checking || !data.callback.startsWith("https://")}
              onClick={connect}
            >
              {data.connected ? "Reconnect Etsy" : "Connect Etsy"}
            </button>
          )}
          {data.connected && (
            <button
              className="wide"
              disabled={checking}
              onClick={() => show("disconnect")}
            >
              Disconnect from studio
            </button>
          )}
        </Modal>
      )}
      {modal === "disconnect" && (
        <Modal title="Disconnect Etsy?" {...modalProps}>
          <p>
            Remove the saved login for shop #{data.shop.id} from this studio.
            Published products stay on Etsy.
          </p>
          <button
            className="primary"
            onClick={() => {
              show("");
              run(async () => {
                await api("disconnect", {});
                setAccount(null);
                setIssue("");
                await refresh();
                notice("Etsy disconnected");
              }, "Disconnecting…");
            }}
          >
            Disconnect
          </button>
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
            <b>{destination(row, account)}</b>
            <br />
            {!row.sandbox && (
              <>
                Seller #{account?.member}
                <br />
              </>
            )}
            {row.title} · {row.variants ? "From " : ""}
            {format(row)} · {row.quantity} units
          </p>
          <p>
            {row.variants && (
              <span>
                {row.variants.rows.length} options ·{" "}
                {row.variants.rows.filter((r) => r.stock === 0).length}{" "}
                unavailable.{" "}
              </span>
            )}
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
          <button
            className="primary"
            disabled={!!blocked || !!busy}
            onClick={() => act("publish")}
          >
            {row.sandbox ? "Confirm simulation" : "Confirm & publish"}
          </button>
        </Modal>
      )}
    </>
  );
}
