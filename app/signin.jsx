import { ownerCall } from "./owner-client";
import s from "./signin.module.css";
import { useState } from "react";
import {
  ShieldCheck,
  ArrowRight,
  Gem,
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Mail,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  Smartphone,
} from "lucide-react";

function Field({ icon: Icon, label, type = "text", ...rest }) {
  const [show, setShow] = useState(false);
  const secret = type === "password";
  return (
    <div className={s.field}>
      <label htmlFor={rest.name}>{label}</label>
      <div className={s.control}>
        <Icon size={18} aria-hidden="true" />
        <input className="noKit" placeholder={rest.name === "email" ? "you@example.com" : rest.name === "code" ? "000000" : undefined} {...rest} id={rest.name} type={secret && show ? "text" : type} />
        {secret && (
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </div>
  );
}

// Shown while the app checks the session. Replaces plain text with a branded loader.
export function StudioLoader({ text = "Opening your studio" }) {
  return (
    <div className="studioLoader" role="status" aria-live="polite">
      <span className="loaderGem" aria-hidden="true"><Gem strokeWidth={1.4} /></span>
      <b>{text}</b>
      <span className="loaderBar" aria-hidden="true"><i /></span>
    </div>
  );
}

export default function SignIn({
  api,
  invite,
  children,
  startup,
  issue,
  locked,
  onPreview,
}) {
  const [mode, change] = useState("login"),
    [step, setStep] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [sent, setSent] = useState(false);
  const kind = invite ? "invite" : mode;
  const request = kind === "signup" || kind === "reset";
  function go(next) {
    setSent(false);
    change(next);

    setStep(null);
    fail("");
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    wait(true);
    fail("");
    try {
      if (kind === "help") {
        await ownerCall("request", { email: fields.email });
        setSent(true);
      } else if (step) {
        await api("otp", fields);
        location.replace("/");
      } else {
        setStep(
          await api("login", {
            ...fields,
            invite: invite || undefined,
            kind: request ? kind : undefined,
          }),
        );
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const missing = startup?.missing;
  const heading = step
    ? step.qr
      ? "Set up your authenticator"
      : "Verify your identity"
    : {
        login: "Welcome back",
        signup: "Create your account",
        reset: "Reset your password",
        invite: "Set up studio access",
        help: "Request account recovery",
      }[kind];
  return (
    <main className={s.screen}>
      <section className={s.glass} aria-label="Veyra Studio">
        <section className={s.card}>
          <div className={s.brand}>{children}</div>
          {!locked ? (
            <>
              {!missing && !issue ? (
                <StudioLoader />
              ) : (
                <>
                  <small>
                    <ShieldCheck />
                    Studio access
                  </small>
                  <h1>{missing ? "Setup required" : "Studio unavailable"}</h1>
                </>
              )}
              {missing && (
                <>
                  <p>
                    Configure these server environment variables to enable seller
                    accounts, database storage, and Etsy shop sync.
                  </p>
                  <div className="setupChecklist">
                    {[
                      ["MONGODB_URI", !missing.includes("MONGODB_URI"), "Database connection"],
                      ["APP_KEY", !missing.includes("APP_KEY"), "64-hex encryption key"],
                      ["APP_ORIGIN", !missing.includes("APP_ORIGIN"), "Exact https:// origin"],
                    ].map(([name, ok, hint]) => (
                      <div className="setupRow" key={name}>
                        {ok ? <CheckCircle2 className="okIcon" /> : <AlertCircle className="warnIcon" />}
                        <div>
                          <b>{name}</b>
                          <small>{hint}</small>
                        </div>
                        <span className={ok ? "good" : "soft"}>
                          {ok ? "Configured" : "Missing"}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p>
                    On Render or in <code>.env.local</code>, add the missing keys
                    and restart. You can still explore the interactive studio UI
                    in demo preview right now.
                  </p>
                </>
              )}
              {issue && (
                <div className="error" role="alert">
                  {issue}
                </div>
              )}
              {(issue || missing) && (
                <div className="setupActions">
                  <button
                    className={s.primary}
                    onClick={() => location.reload()}
                  >
                    <RefreshCw />
                    Retry connection
                  </button>
                  {onPreview && (
                    <button
                      className="wide"
                      onClick={() => onPreview(startup?.config)}
                    >
                      Open demo preview
                      <ArrowUpRight />
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {!step && !invite && (
                <div className={s.tabs}>
                  {["login", "signup", "reset"].map((x) => (
                    <button
                      key={x}
                      disabled={busy}
                      aria-pressed={mode === x || (mode === "help" && x === "reset")}
                      onClick={() => go(x)}
                    >
                      {x === "login" ? "Sign in" : x === "signup" ? "Create account" : "Recovery"}
                    </button>
                  ))}
                </div>
              )}
              <h1>{heading}</h1>
              <p role="status">
                {step
                  ? step.qr
                    ? "Scan this QR code with Google Authenticator or another authenticator app. Keep the entry for future sign-ins."
                    : "Enter a fresh six-digit code from your authenticator app."
                  : kind === "login"
                    ? "Sign in to your listing studio."
                    : kind === "signup"
                      ? "Choose a password, then scan a QR code in your authenticator app. Your email is only your sign-in ID."
                      : kind === "help"
                      ? sent ? "If the account is eligible, the studio owner can now review your request. Contact them privately to verify your identity."
                        : "Enter your studio email. The owner must verify your identity before issuing a private setup link."
                    : kind === "invite"
                        ? "Enter your studio email and choose a password."
                        : "Use your saved recovery key and your authenticator app to set a new password."}
              </p>
              {step?.qr && (
                <>
                  <img src={step.qr} alt="Authenticator setup QR code" />
                  <details>
                    <summary>Set up manually</summary>
                    <code>{step.secret}</code>
                  </details>
                </>
              )}
              {step?.recoveryKey && (
                <div className="recoveryNote">
                  <b>Save your {kind === "reset" ? "new " : ""}recovery key</b>
                  <code>{step.recoveryKey}</code>
                  <p>
                    Keep this in a password manager. You’ll need it with your
                    authenticator to reset your password. It’s shown only here.
                  </p>
                </div>
              )}
              <form
                key={step ? "otp" : kind}
                autoComplete="off"
                onSubmit={submit}
                onReset={() => fail("")}
              >
                {step ? (
                  <Field
                    icon={Smartphone}
                    label="6-digit code"
                    name="code"
                    required
                    pattern="[0-9]{6}"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    autoFocus
                    className="otp noKit"
                  />
                ) : (
                  <>
                    <Field icon={Mail} label="Email address" type="email" name="email" required maxLength={254} autoComplete="off" />
                    {kind === "reset" && (
                      <Field icon={KeyRound} label="Recovery key" type="password" name="recoveryKey" required maxLength={64} autoComplete="off" />
                    )}
                    {kind !== "help" && (
                    <Field
                      icon={Lock}
                      label={kind === "login" ? "Password" : "New password, 12+ characters"}
                      type="password"
                      name="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete={kind === "login" ? "off" : "new-password"}
                    />
                    )}
                  </>
                )}
                {error && (
                  <div className="error" role="alert">
                    {error}
                  </div>
                )}
                <button className={s.primary} disabled={busy || sent}>
                  {busy
                    ? "Verifying…"
                    : kind === "help" ? sent ? "Request submitted" : "Send recovery request"
                    : step
                      ? kind === "reset"
                        ? "Reset and sign in"
                        : "Verify and sign in"
                      : kind === "signup"
                        ? "Set up authenticator"
                        : "Continue"}
                  <ArrowRight />
                </button>
                <div className={s.links}>
                  {!step && <button type="reset" disabled={busy}>Clear fields</button>}
                  {kind === "login" && !step ? (
                    <button type="button" disabled={busy} onClick={() => go("reset")}>
                      Forgot password?
                    </button>
                  ) : (
                    <button type="button" disabled={busy}
                      onClick={() => (invite ? location.replace("/") : go("login"))}>
                      Back to sign in
                    </button>
                  )}
                </div>
              </form>
              {!invite && (step || kind === "reset") && (
                <div className={s.links}>
                  <button type="button" disabled={busy} onClick={() => go("help")}>
                    Lost your recovery key or authenticator?
                  </button>
                </div>
              )}
              <p className={s.trust}><ShieldCheck size={14} /> Protected by two-step verification</p>
            </>
          )}
        </section>
        <div className={s.hero}>
          <div className={s.eyebrow}>Jewellery listing studio</div>
          <h2>Your jewellery,<br /><span>ready for Etsy.</span></h2>
          <div className={s.art}>
            <img src="/veyra-ring.svg" alt="" fetchPriority="high" />
          </div>
        </div>
      </section>
    </main>
  );
}
