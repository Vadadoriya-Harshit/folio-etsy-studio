"use client";
import { PhotoGrid } from "./photo-actions";
import dynamic from "next/dynamic";
const ApplicationLogs = dynamic(() => import("./application-logs"));
import ThemeMenu from "./theme-menu";
import { LangSwitch } from "./lang";
import EtsySetup from "./etsy-setup";
import Bulk from "./bulk";
import Orders from "./orders";
import GeminiQuota from "./gemini-quota";
import PhotoReview from "./photo-review";
import Namer from "./namer";
import SpinMaker from "./spin-maker";
import { Video } from "lucide-react";
import Insights from "./insights";
import Trends from "./trends";
import Help from "./help";
import CategorySelect from "./category-select";
import SignIn from "./signin";
import Working from "./loader";
import LogoutDialog from "./logout";
import { DashSkeleton } from "./skeleton";
import { createPreviewSession } from "../lib/preview";

import {
  Dashboard,
  Steps,
  ActivityLog,
  identity,
  destination,
  connectionGuide,
} from "./dashboard";
import { Defaults } from "./defaults";
import { Jewellery, Summary } from "./jewellery";
import { Gem } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import {
  Activity,
  ScrollText,
  CircleCheck,
  TriangleAlert,
  LayoutDashboard, PanelLeft,
  Boxes,
  Flame,
  ClipboardList,
  LifeBuoy,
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
  Copy,
  Wand2,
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
async function api(action, body, job, signal, uploadTrace) {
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
            ...(action === "bulk-upload" && uploadTrace ? { "x-upload-trace": uploadTrace } : {}),
            ...(job ? { "x-job": job } : {}),
          },
          body: body instanceof FormData ? body : JSON.stringify(body),
          ...(signal ? { signal } : {}),
        }
      : { cache: "no-store" },
  );
  const text = await r.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {}
  if (!r.ok) throw Object.assign(new Error(data.error || "Request failed (HTTP "+r.status+")"),{status:r.status});
  if (action === "list") {
    if (data.preview) return enterPreview(data);
    if (!data.seller?.id || !data.shop) throw Error("Sign in required");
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
function Verification({ shop = false }) {
  return (
    <div role="status" className={shop ? "folioCheck shopCheck" : "folioCheck"}>
      <span className="checkJewel" aria-hidden="true">
        <img src="/veyra.svg" alt="" width="65%" />
      </span>
      <div>
        <small><ShieldCheck size={14} /> Veyra Studio</small>
        <strong>{shop ? "Verifying your Etsy shop" : "Checking your session"}</strong>
        <span className="checkTrack" aria-hidden="true" />
      </div>
    </div>
  );
}

function Logo() {
  return (
    <strong className="logo">
      <img src="/veyra.svg" alt="" width="42" height="42" />
      Veyra <span>Studio</span>
    </strong>
  );
}
// The connected Etsy shop's logo and name. Before a shop is connected, a plain initial stands in.
function ShopBrand({ data, account, checking }) {
  const name = account?.name || (data.shop?.id && data.shop.name) || (data.preview ? "Studio demo" : "Your Etsy shop");
  return (
    <div className="brand tw:flex! tw:min-w-0! tw:items-center! tw:gap-3!">
      {account?.icon ? (
        <img className="brandLogo" alt="" src={account.icon} />
      ) : (
        <span className="brandLogo brandInitial" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
      )}
      <span className={"brandText" + (checking ? " checking" : "")}>
        <b>{checking ? "Checking shop…" : name}</b>
        <small>Veyra Studio</small>
      </span>
    </div>
  );
}
export default function Page() {
  const [view,setView]=useState("products");
  const [signOut, setSignOut] = useState(false);
  const landed=useRef(false);
  const [mini,setMini]=useState(false);
  useEffect(()=>{
    let saved=null; try{saved=localStorage.getItem("folio-side");}catch{}
    const q=window.matchMedia("(max-width: 1279px), (max-height: 700px)");
    const apply=()=>setMini(saved?saved==="mini":q.matches);
    apply(); q.addEventListener("change",apply);
    return ()=>q.removeEventListener("change",apply);
  },[]);
  useEffect(()=>{ document.body.dataset.side=mini?"mini":"open"; },[mini]);
  const toggleSide=()=>setMini((m)=>{ try{localStorage.setItem("folio-side",m?"open":"mini");}catch{} return !m; });
  const single=view==="single";
  const setSingle=(b)=>setView(b?"single":"products");
  const [invite, setInvite] = useState(""),
    [startup, setStartup] = useState(null),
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
    [batch, setBatch] = useState(null),
    [copied, setCopied] = useState(false);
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
  async function verify(again = true) {
    check(true);
    setAccount(null);
    setIssue("");
    try {
      // a new device or a busy Etsy can fail the first read; one quiet retry fixes most of those
      const { account: a, shop, options } = await api("verify", {}).catch(async (ex) => {
        if (!again || /^Sign in|^Reconnect/.test(ex.message)) throw ex;
        await new Promise((ok) => setTimeout(ok, 2500));
        return api("verify", {});
      });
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
      if (!landed.current && result.shop?.id && !result.preview) {
        landed.current = true;
        setView("insights");
      }
      if (!result.applicationLogs) setView((v) => v === "logs" ? "products" : v);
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
    const oauth = new URLSearchParams(location.search).get("oauth");
    if (oauth) history.replaceState(null, "", location.pathname);
    api("startup")
      .then((status) => {
        setStartup(status);
        if (status.missing) return;
        if (incoming) {
          history.replaceState(null, "", "/");
          setInvite(incoming);
          set({ locked: true });
          return;
        }
        return refresh();
      })
      .then((d) => {
        if (oauth === "busy")
          notice(
            "Another Etsy operation is running. Connect again when it finishes.",
            true,
          );
        else if ((oauth === "failed" || oauth === "mismatch") && d?.seller) {
          setIssue(
            oauth === "mismatch"
              ? "That Etsy account owns a different shop. Your saved connection was kept."
              : "Etsy setup did not finish. Check your credentials, callback and shop ownership, then try again.",
          );
          show("settings");
        } else if (d?.connected) verify();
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
  if (!data && !startup?.missing && !err)
    return (
      <div className="studioOpening">
        <DashSkeleton />
        <Verification />
      </div>
    );
  if (!data || data.locked)
    return (
      <SignIn
        api={api}
        startup={startup}
        issue={err}
        locked={data?.locked}
        invite={invite}
        onPreview={(cfg) => {
          error("");
          set(
            enterPreview({
              callback: location.origin + "/api/callback",
              config: cfg || startup?.config || null,
            }),
          );
        }}
      >
        <Logo />
      </SignIn>
    );
  const canConnect =
    !data.preview &&
    !data.connected &&
    data.configured &&
    data.callback.startsWith("https://");
  const guide = connectionGuide(
    data,
    account,
    checking,
    issue,
    canConnect ? connect : null,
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
  function changeSinglePhoto(op,key,file) {
    run(async()=>{
      const form = new FormData();
      form.set("id",row.id);
      form.set("rev",String(row.rev));
      form.set("op",op);
      if (key) form.set("key",key);
      if (file) form.set("image",file);
      const result = await api("single-photo",form);
      await refresh();
      select(row.id);
      if(filter!=="All") filterBy("All");
      slide(op==="add" ? row.keys.length : Math.min(row.keys.indexOf(key),result.keys.length-1));
      notice("Photos saved · review before approval");
    },"Saving photos…");
  }
  const photoControls = row && <PhotoGrid
    name={row.name} disabled={!!busy} current={idx} select={slide}
    pics={row.keys.map(key=>({key,src:photo(key)+(preview?"":"&thumb=1")}))}
    change={!locked && !row.etsyId ? changeSinglePhoto : null}/>;

  const format = (x) => x.shop.currency + " " + Number(x.price).toFixed(2);
  const modalProps = { close: () => show("") };
  return (
    <>
      <GeminiQuota account={data.seller?.id} key={data.seller?.id || "preview"} api={api} preview={data.preview}/>
      <header className="sidebar" inert={!!busy}>
        <div className="sideTop tw:mb-2! tw:border-b! tw:border-(--line)! tw:px-1! tw:pb-4! tw:pt-0.5!">
          <ShopBrand data={data} account={account} checking={checking} />
        </div>
        <div className="sideNav tw:grid! tw:gap-[3px]!" role="navigation" aria-label="Main">
          {!data.preview && (
            <>
              {[["products", "Products", Boxes], ...(data.shop.id ? [["insights", "Dashboard", LayoutDashboard], ["trending", "Trends", Flame], ["orders", "Orders", ClipboardList]] : []), ["spin", "3D 360° video maker", Video], ["namer", "Folder namer", Wand2], ["photoReview", "Photo review", Images], ...(data.applicationLogs ? [["logs", "Application logs", ScrollText]] : []), ["help", "Help", LifeBuoy]].map(([k, t, Icon]) => (
                <button key={k} className="sideItem" aria-label={t} title={t} aria-current={view === k || (k === "products" && single) ? "page" : undefined} onClick={() => setView(k)}>
                  <Icon size={18} />
                  <span>{t}</span>
                </button>
              ))}
            </>
          )}
        </div>
        <div className="sideBottom tw:mt-auto! tw:grid! tw:gap-[3px]! tw:border-t! tw:border-(--line)! tw:pt-2.5!">
          <button
            className="sideItem"
            aria-label="Settings"
            onClick={() => show("settings")}
          >
            <Settings2 size={18} /><span>Settings</span>
          </button>
          {data.preview ? (
            <button
              className="navpage"
              onClick={() => location.reload()}
            >
              Sign in
            </button>
          ) : (
            data.gated && (
              <button
                className="sideItem"
                aria-label="Logout"
                onClick={() => setSignOut(true)}
              >
                <LogOut size={18} /><span>Sign out</span>
              </button>
            )
          )}
        </div>
      </header>
      <div className="appbar" inert={!!busy}>
        <button className="sideToggle" onClick={toggleSide} aria-label={mini?"Show menu":"Hide menu"} title={mini?"Show menu":"Hide menu"}><PanelLeft size={19} /></button>
        <h2 className="appTitle">{single ? "Single listing" : ({ products: "Products", insights: "Dashboard", trending: "Trends", orders: "Orders", spin: "360° video", namer: "Folder namer", photoReview: "Photo review", logs: "Application logs", help: "Help" }[view] || "Studio")}</h2>
        <div className="grow" />
        {!data.preview&&<button className="navlink listingSwitch" aria-label={single ? "Back to Products" : "Single listing"} onClick={()=>setView(single?"products":"single")}>
          {single ? <Boxes size={17} /> : <Gem size={17} />}
          <span>{single ? "Back to Products" : "Single listing"}</span></button>}
          <button className="navAccount" aria-label={checking ? "Verifying Etsy shop" : account ? "Shop connected" : data.connected ? "Verify shop" : "Connect Etsy"} onClick={() => show("settings")}>
            <Store />
            <span>
              {checking ? "Verifying…" : account ? "Shop connected" : data.connected ? "Verify shop" : "Connect Etsy"}
            </span>
          </button>
          <LangSwitch />
          <ThemeMenu />
          <span
            className={data.live ? "mode live" : "mode"}
            title={
              data.preview
                ? "Demo preview mode in this browser tab"
                : data.live
                  ? "Live Etsy publishing enabled"
                  : "Test mode: nothing is sent to Etsy"
            }
          >
            <i />
            {data.preview
              ? "Demo preview"
              : data.live
                ? "Live"
                : "Test mode"}
          </span>
      </div>
      {checking && !data.preview && <Verification shop />}
      <main>
        {!data.preview && !data.shop.id && view==="insights" && <section><DashSkeleton /></section>}
        {!data.preview && data.shop.id && <div hidden={view!=="insights"}><Insights key={data.shop.id} api={api} visible={view==="insights"} go={setView} /></div>}
        {!data.preview && data.shop.id && <div hidden={view!=="trending"}><Trends key={data.shop.id} api={api} visible={view==="trending"} /></div>}
        {!data.preview && <SpinMaker key={data.seller.id} visible={view==="spin"} />}
        {!data.preview && <div hidden={view!=="photoReview"}><PhotoReview key={data.seller.id} api={api} /></div>}
        {!data.preview && <div hidden={view!=="namer"}><Namer api={api} visible={view==="namer"} /></div>}
        {!data.preview && data.shop.id && <div hidden={view!=="orders"}><Orders key={data.shop.id} api={api} visible={view==="orders"} /></div>}
        {!data.preview && data.applicationLogs && view === "logs" && (
          <ApplicationLogs key={data.seller.id + ":" + data.shop.id} api={api} serverConsole={data.serverConsole}
            onDisabled={() => { setView("products"); set((s) => s && ({ ...s, applicationLogs: false })); }} />
        )}
        {!data.preview && <div hidden={view!=="help"}><Help /></div>}
        {!data.preview&&<div hidden={view!=="products"}><Bulk key={data.seller.id+":"+data.shop.id} api={api} data={data} account={account} options={profiles} settingsOpen={()=>show("settings")}/></div>}
        <div className="singleIntro" hidden={!single&&!data.preview}>
        <div className="row heading" inert={!!busy}>
          <div>
            <h1>Jewellery studio</h1>
            <p>{all.length ? `${items.length} of ${all.length} ${all.length === 1 ? "product" : "products"} · ${all.filter(x => x.status === "approved").length} approved` : "Prepare and preview a listing before publishing."}</p>
          </div>
          <div className="actions">
            <button aria-label="Folder guide" title="Folder guide" onClick={() => show("guide")}>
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
            <button aria-label="Import folders" title="Import folders" onClick={() => show("upload")}>
              <FolderUp />
              Import folders
            </button>
          </div>
        </div>
        {(data.preview ||
          issue ||
          !data.connected ||
          !account ||
          !account.active ||
          !data.shop.shipping ||
          !data.shop.processing) && (
          <div className={"setupBanner " + guide.tone + (!issue && !data.connected && guide.cta && !data.preview ? " setupPrompt" : "")} role="status">
            <div>
              <strong>{guide.badge}</strong>
              <span>{guide.next}</span>
            </div>
            <div className="actions">
              {guide.cta && (
                <button
                  type="button"
                  onClick={() =>
                    guide.action === "connect" && canConnect
                      ? connect()
                      : show("settings")
                  }
                >
                  {guide.cta}
                  <ArrowUpRight />
                </button>
              )}
              {data.preview && (
                <button type="button" onClick={() => location.reload()}>
                  Sign in / Setup
                </button>
              )}
            </div>
          </div>
        )}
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
        </div>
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
        {signOut && <LogoutDialog api={api} onClose={() => setSignOut(false)} />}
        {busy && <Working message={busy} batch={batch} />}
        <fieldset className="singleWorkspace" hidden={!single&&!data.preview} disabled={!!busy}>
          <details className="singleOverview">
            <summary>Shop overview, sales &amp; activity</summary>
            <Dashboard
              api={api}
              data={data}
              account={account}
              checking={checking}
              issue={issue}
              filter={filter}
              choose={choose}
              connect={canConnect ? connect : null}
              onOpen={show}
            />
          </details>
          {all.some(x => x.warning || x.status === "check" || x.status === "publishing") && (
            <button className="attention" onClick={() => show("activity")}>
              <TriangleAlert /> Check listing activity
            </button>
          )}
          <div ref={queue} className="singleContent">
          {!all.length ? (
            <section className="welcome tw:mx-auto tw:grid tw:max-w-xl tw:justify-items-center tw:gap-2 tw:px-6 tw:py-8 tw:text-center">
              <Gem className="welcomeGem" aria-hidden="true" />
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
              <aside className={all.length === 1 && !query && filter === "All" ? "onlyListing" : undefined}>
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
                <div className="queue tw:grid! tw:max-h-[55vh]! tw:gap-[7px]! tw:overflow-auto!">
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
                <section className="empty tw:grid tw:content-center tw:justify-items-center tw:gap-2 tw:p-8 tw:text-center">
                  <Search />
                  <h2>No matching listings</h2>
                  <button onClick={() => choose("All")}>Clear filters</button>
                </section>
              )}
              {row && (
                <section className="panel" key={row.id}>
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
                      {photoControls}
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
                              {k === "taxonomy_id" ? "Etsy category" : k}
                              {k === "taxonomy_id" && profiles?.category?.length ? (
                                <CategorySelect
                                  required
                                  name={k}
                                  list={profiles.category}
                                  value={row[k]}
                                  defaultValue={String(row[k] || "")}
                                />
                              ) : (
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
                              )}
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
                        <div className="tags tw:mt-3! tw:flex! tw:flex-wrap! tw:gap-1.5!">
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
          </div>
        </fieldset>
        <footer className="studioFoot">
          <small>
            The term &apos;Etsy&apos; is a trademark of Etsy, Inc. This
            application uses the Etsy API but is not endorsed or certified by
            Etsy, Inc.
          </small>
        </footer>
      </main>
      {modal === "options" && row && (
        <Modal title="Jewellery options" {...modalProps}>
          <Jewellery
            templatesFromShop={data.preview ? undefined : data.templates}
            saveRemote={async (list) => {
              await api("templates", { list });
              set((d) => ({ ...d, templates: list }));
            }}
            item={row} photoControls={photoControls}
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
          <div className="accountModal tw:mt-3.5! tw:grid! tw:gap-3.5!">
            <div className="setupStepper">
              {[
                ["Studio", !data.preview && !!data.seller],
                [
                  "Etsy API",
                  !data.preview &&
                    data.configured &&
                    data.callback.startsWith("https://"),
                ],
                ["Shop link", !!account && account.active],
                ["Defaults", !!(data.shop.shipping && data.shop.processing)],
              ].map(([label, done], i) => (
                <div key={label} className={done ? "done" : ""}>
                  <b>{done ? <Check /> : i + 1}</b>
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <div className="profile shopProfileCard">
              {account?.icon ? (
                <img alt="Shop logo" className="shopIcon" src={account.icon} />
              ) : (
                <Store />
              )}
              <div>
                <div className="row">
                  <b>{checking ? "Checking Etsy…" : identity(data, account)}</b>
                  <span className={guide.tone}>{guide.cardStatus}</span>
                </div>
                <small>
                  {account
                    ? "Verified shop #" +
                      account.id +
                      " · " +
                      account.currency +
                      " · Checked " +
                      new Date(account.checked).toLocaleTimeString()
                    : data.connected
                      ? "Connected shop needs ownership verification"
                      : "Connect your Etsy shop to sync analytics and save defaults"}
                </small>
              </div>
            </div>

            {account && (
              <div className="shopLinksBar tw:flex! tw:flex-wrap! tw:gap-3!">
                <a
                  href={"https://www.etsy.com/people/" + account.member}
                  target="_blank"
                  rel="noreferrer"
                >
                  Etsy member #{account.member}
                </a>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://www.etsy.com/shop/" +
                    encodeURIComponent(account.name)
                  }
                >
                  Open {account.name} on Etsy ↗
                </a>
              </div>
            )}

            {account && !account.active && (
              <div className="error">
                Shop closed or on vacation. Reopen in Etsy Shop Manager before
                publishing.
              </div>
            )}
            {account && account.currency !== data.shop.currency && (
              <div className="error">
                Refresh shop settings below to switch defaults to{" "}
                {account.currency}.
              </div>
            )}

            <div className="studioAccountStrip tw:flex! tw:flex-wrap! tw:items-center! tw:justify-between! tw:gap-3!">
              <div>
                <small>Studio sign-in</small>
                <b>
                  {data.preview
                    ? "Demo preview (no database)"
                    : data.seller?.email}
                </b>
              </div>
              <div>
                <small>Publishing</small>
                <b>{data.live ? "Live (fees apply)" : "Safe demo"}</b>
              </div>
            </div>

            {issue && <p className="error">{issue}</p>}
            {!data.preview && (
              <EtsySetup key={data.seller.id} data={data} api={api} />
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

            <details
              className="setupDetails"
              open={!!data.preview}
            >
              <summary>Connection setup & diagnostics</summary>
              <div className={"nextStep " + guide.tone}>
                <p>{guide.next}</p>
              </div>
              <div className="log">
                {Object.entries({
                  ...(data.applicationLogs && !data.preview ? { "Veyra user ID": data.seller.id } : {}),
                  "Studio account": data.preview
                    ? "Demo preview"
                    : data.seller?.email || "Signed in",
                  ...(data.config
                    ? {
                        Database: data.config.mongodb
                          ? "Configured"
                          : "Missing MONGODB_URI",
                        "App key": data.config.appKey
                          ? "Configured"
                          : "Missing 64-hex APP_KEY",
                        Origin: data.config.origin
                          ? data.config.https
                            ? "HTTPS ready"
                            : "HTTP only (needs HTTPS for Etsy)"
                          : "Invalid APP_ORIGIN",
                      }
                    : {}),
                  "Etsy API": data.configured || data.config?.etsy
                    ? "Configured"
                    : "Ready for setup",
                  Currency: data.shop.currency,
                  "Shipping profile": data.shop.shipping
                    ? "#" + data.shop.shipping
                    : "Missing",
                  "Processing profile": data.shop.processing
                    ? "#" + data.shop.processing
                    : "Missing",
                  "Return policy": data.shop.returns
                    ? "#" + data.shop.returns
                    : "Unset (optional)",
                  Gemini: data.ai || data.config?.gemini ? "Configured" : "Off",
                  "Media storage":
                    data.config?.cloudinary === "configured" ||
                    data.config?.cloudinary === true
                      ? "Cloudinary"
                      : data.config?.cloudinary === "incomplete"
                        ? "Cloudinary incomplete (set all 3 or clear)"
                        : "MongoDB",
                }).map(([k, v]) => (
                  <div className="line" key={k}>
                    {k}
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <p>
                Register this exact callback URL in your Etsy developer app,
                and ensure <code>APP_ORIGIN</code> uses <code>https://</code>:
              </p>
              <div className="copyBox tw:flex! tw:gap-2!">
                <code>{data.callback}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(data.callback);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              {!data.callback.startsWith("https://") && (
                <p className="error">
                  Etsy OAuth requires HTTPS. Set APP_ORIGIN to your HTTPS
                  domain (or Render URL) and restart.
                </p>
              )}
            </details>

            <div className="accountActions tw:grid! tw:gap-1.5!">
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
                  onClick={() => {
                    show("");
                    run(verify, "Checking Etsy account…");
                  }}
                >
                  <RefreshCw />
                  Verify again
                </button>
              )}
              {data.connected && (
                <button
                  className="wide dangerBtn"
                  disabled={checking}
                  onClick={() => show("disconnect")}
                >
                  Disconnect from studio
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
      {modal === "disconnect" && (
        <Modal title="Disconnect Etsy?" {...modalProps}>
          <p>
            Remove the saved login for shop #{data.shop.id} from this studio.
            {data.savedApp && " The saved app credentials will also be deleted."}{" "}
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
          <div className="publishSummary">
            <div className="line">
              Destination
              <strong>{destination(row, account)}</strong>
            </div>
            {!row.sandbox && (
              <div className="line">
                Seller ID
                <strong>#{account?.member}</strong>
              </div>
            )}
            <div className="line">
              Listing
              <strong>{row.title}</strong>
            </div>
            <div className="line">
              Price & stock
              <strong>
                {row.variants ? "From " : ""}
                {format(row)} · {row.quantity} units
              </strong>
            </div>
            {!row.sandbox && (
              <>
                <div className="line">
                  Category
                  <strong>#{row.taxonomy_id}</strong>
                </div>
                <div className="line">
                  Shipping & processing
                  <strong>
                    #{row.shop.shipping} / #{row.shop.processing}
                  </strong>
                </div>
              </>
            )}
          </div>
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
              : "This will make the listing public on Etsy. Standard Etsy listing fee $0.20 USD, plus any applicable tax."}
          </p>
          <button
            className="primary wide"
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
