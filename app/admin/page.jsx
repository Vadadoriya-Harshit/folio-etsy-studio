"use client";
import { useEffect, useState } from "react";
import { ShieldCheck, LogOut, RefreshCw, X } from "lucide-react";
import { ownerCall } from "../owner-client";
import s from "./owner.module.css";

const labels = {
  email: "Change email", approve: "Approve recovery", reject: "Reject request",
  revoke: "Revoke link", sessions: "Sign out everywhere", rotate: "Change admin password",
};
const advice = {
  email: "Verify the new address independently. This changes the studio login only and ends all sessions and recovery links.",
  approve: "Verify the seller independently. Their email alone is not proof. You will receive a private link valid for 15 minutes.",
  reject: "Dismiss this request. The current login will keep working.",
  revoke: "Cancel the active setup link, including any unfinished setup.",
  sessions: "End all studio sessions and cancel open recovery links. Etsy stays connected.",
  rotate: "Choose a new admin password different from your studio password.",
};

function Password({name, label, fresh}) {
  return <label>{label}<input className="noKit" type="password" name={name} required minLength={fresh ? 16 : 12} maxLength={128}
    autoComplete={fresh ? "new-password" : "current-password"} /></label>;
}
function NewPassword() {
  return <>
    <Password name="next" label="New admin password · 16+ characters" fresh />
    <Password name="confirm" label="Confirm admin password" fresh />
  </>;
}
function Code() {
  return <label>Studio Authenticator code<input className="noKit" name="code" required pattern="[0-9]{6}" placeholder="Fresh 6-digit code"
    inputMode="numeric" autoComplete="one-time-code" maxLength={6}/></label>;
}

export default function OwnerPanel() {
  const [data, setData] = useState(null);
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [action, setAction] = useState(null);
  const [link, setLink] = useState(null);
  const [query, setQuery] = useState({ pending: true });
  const [search, setSearch] = useState("");
  function clear() {
    setData(null); setAction(null); setLink(null); setSearch(""); setSetup(false);
    setQuery({ pending: true });
  }
  useEffect(() => {
    if (!data) return;
    const expire = () => { clear(); setMessage("Session ended. Sign in again."); };
    const timer = setTimeout(expire, Math.max(0, Date.parse(data.until) - Date.now()));
    const restore = () => { if (Date.now() >= Date.parse(data.until)) expire(); };
    window.addEventListener("pageshow", restore);
    return () => { clearTimeout(timer); window.removeEventListener("pageshow", restore); };
  }, [data]);

  useEffect(() => {
    // Do not leave private data on screen when the browser restores a cached page.
    const hide = () => clear();
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, []);
  async function run(task) {
    if (busy) return;
    setBusy(true); setMessage("");
    try { await task(); }
    catch (e) {
      if (e.status === 401 && data) clear();
      setMessage(e.message || "Please try again.");
    } finally { setBusy(false); }
  }
  async function refresh(next = query) {
    const result = await ownerCall("list", next);
    setData(result); setQuery(next); setSearch(next.email || "");
  }
  function submit(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      if (fields.next !== fields.confirm) throw Error("The two passwords do not match.");
      delete fields.confirm;
      if (!data) {
        await ownerCall(setup ? "setup" : "login", fields);
        setSetup(false);
        return refresh();
      }
      const { op, row } = action;
      const result = await ownerCall(op, {
        ...fields, id: row?.id, revision: row?.revision, request: row?.request?.id, grantUntil: row?.grantUntil,
      });
      setAction(null);
      if (result.clear) { clear(); setMessage("Email changed. Sign in with the new address."); return; }
      if (result.link) setLink({url:result.link, email:row.email});
      setMessage(op === "rotate" ? "Admin password changed." : "Account updated.");
      await refresh(op === "email" ? { email: fields.email } : query);
    });
  }
  function choose(op, row) {
    setMessage(""); setAction({ op, row });
  }
  return <main className={s.screen} data-notranslate="">
    <section className={data && !action && !link ? s.panel : s.card}>
      <div className={s.line}>
        <strong><img src="/veyra.svg" width="34" alt="" />Veyra Studio</strong>
        {data ? <button disabled={busy} onClick={() => run(async () => {
          await ownerCall("logout"); clear();
        })}><LogOut size={16}/>Sign out</button> : <a href="/">Seller sign in</a>}
      </div>
      {!data ? <>
        <h1>{setup ? "Set up owner access" : "Owner sign in"}</h1>
        <p>{setup ? "Use your existing studio credentials and a fresh Authenticator code. Only the configured owner can enroll once." :
          "Use your separate admin password and your studio Authenticator. Sessions last 15 minutes."}</p>
        <form key={String(setup)} onSubmit={submit}>
          <label>Owner email<input className="noKit" type="email" name="email" required autoComplete="username" maxLength={254}/></label>
          <Password name="password" label={setup ? "Current studio password" : "Admin password"} />
          {setup && <NewPassword/>}
          <Code/>
          <button className={s.primary} disabled={busy}><ShieldCheck size={18}/>{busy ? "Checking…" : setup ? "Create admin password" : "Sign in"}</button>
        </form>
        <button disabled={busy} onClick={() => { setSetup(!setup); setMessage(""); }}>
          {setup ? "Back to owner sign in" : "First time? Set up owner access"}
        </button>
      </> : link ? <>
        <h1>Private recovery link</h1>
        <p>One use within 15 minutes. Share only with the verified seller through a trusted private channel. This link will not be shown again.</p>
        <b>{link.email}</b>
        <code>{link.url}</code>
        <div className={s.line}>
          <button onClick={() => run(async () => { await navigator.clipboard.writeText(link.url); setMessage("Copied. Clear your clipboard after sharing."); })}>Copy link</button>
          <button onClick={() => { setLink(null); setMessage(""); }}>Done</button>
        </div>
      </> : action ? <>
        <h1>{labels[action.op]}</h1>
        <b>{action.row?.email || data.email}</b>
        <p>{advice[action.op]}</p>
        <form onSubmit={submit}>
          {action.op === "email" && <label>New studio email<input className="noKit" type="email" name="email" autoComplete="off" maxLength={254} required/></label>}
          {action.op === "rotate" && <><Password name="password" label="Current admin password"/><NewPassword/></>}
          {["approve","email"].includes(action.op) && <label className={s.check}><input required type="checkbox"/>I independently verified the account owner.</label>}
          <Code/>
          <button className={s.primary} disabled={busy}>{busy ? "Saving…" : labels[action.op]}</button>
        </form>
        <button disabled={busy} onClick={() => { setAction(null); setMessage(""); }}><X size={16}/>Cancel</button>
      </> : <>
        <h1>Seller access</h1>
        <p>{data.email} · Session ends at {new Date(data.until).toLocaleTimeString()}</p>
        <div className={s.line}>
          <button disabled={busy} aria-pressed={!!query.pending} onClick={() => run(() => refresh({pending:true}))}>Recovery requests</button>
          <button disabled={busy} aria-pressed={!query.pending && !query.email} onClick={() => run(() => refresh({}))}>Accounts</button>
          <button disabled={busy} onClick={() => choose("rotate")}>Change admin password</button>
          <button disabled={busy} onClick={() => run(() => refresh())}><RefreshCw size={15}/>Refresh</button>
        </div>
        <form className={s.line} onSubmit={e => { e.preventDefault(); run(() => refresh({email:search.trim()})); }}>
          <input className="noKit" type="email" value={search} onChange={e => setSearch(e.target.value)} required placeholder="Exact seller email" aria-label="Exact seller email"/>
          <button disabled={busy}>Find account</button>
        </form>
        {data.more && <p>First 50 results. Search by full address for another account.</p>}
        {!data.rows.length && <p>{query.pending ? "No pending recovery requests." : "No matching accounts."}</p>}
        {data.rows.map(row => <div key={row.id} className={s.account}>
          <div><b>{row.email}</b><p>{row.owner ? "Owner" : row.disabled ? "Disabled" : row.request ? "Recovery requested · " + new Date(row.request.at).toLocaleString() :
            row.grantUntil ? "Link expires · " + new Date(row.grantUntil).toLocaleTimeString() : "Seller"}</p></div>
          {!row.disabled && <div className={s.line}>
            {[...(row.request ? ["approve","reject"] : []), ...(row.grantUntil ? ["revoke"] : []), "email", ...(!row.owner ? ["sessions"] : [])].map(op =>
              <button key={op} disabled={busy} onClick={() => choose(op, row)}>{labels[op]}</button>)}
          </div>}
        </div>)}
      </>}
      {message && <p className={s.message} role="status">{message}</p>}
    </section>
  </main>;
}
