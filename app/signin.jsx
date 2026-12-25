import { useState } from "react";
import {
  ShieldCheck,
  ArrowRight,
  Gem,
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

function RingArt() {
  return (
    <svg className="ringArt" viewBox="0 0 400 400" role="img" aria-label="A solitaire ring with a faceted stone">
      <defs>
        <linearGradient id="gold" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#f6e0a4" /><stop offset=".45" stopColor="#d5a64b" /><stop offset="1" stopColor="#8f6420" /></linearGradient>
        <linearGradient id="gemA" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#c9b8ff" /></linearGradient>
        <linearGradient id="gemB" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stopColor="#8f6fe0" /><stop offset="1" stopColor="#e9e0ff" /></linearGradient>
        <linearGradient id="gemC" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f4efff" /><stop offset="1" stopColor="#6f4fc9" /></linearGradient>
        <radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="200" cy="170" r="150" fill="url(#halo)" />
      <g className="ringFloat">
        <path d="M110 250c0-62 40-98 90-98s90 36 90 98c0 52-40 92-90 92s-90-40-90-92zm34 0c0 34 24 62 56 62s56-28 56-62c0-38-24-66-56-66s-56 28-56 66z" fill="url(#gold)" fillRule="evenodd" />
        <path d="M122 232c8-44 40-70 78-70" fill="none" stroke="#fff6d8" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />
        <path d="M168 168l16-26h32l16 26z" fill="url(#gold)" />
        <polygon points="136,104 168,66 232,66 264,104" fill="url(#gemA)" />
        <polygon points="136,104 200,104 168,66" fill="url(#gemB)" opacity=".75" />
        <polygon points="264,104 200,104 232,66" fill="url(#gemC)" opacity=".8" />
        <polygon points="136,104 264,104 200,176" fill="url(#gemC)" />
        <polygon points="136,104 200,104 168,138" fill="#fff" opacity=".4" />
        <polygon points="264,104 200,104 232,138" fill="#5b3fb0" opacity=".35" />
        <polygon points="168,138 200,104 232,138 200,176" fill="url(#gemA)" opacity=".7" />
        <path d="M136 104L168 66H232L264 104L200 176Z M136 104H264 M168 66L200 104L232 66" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.4" strokeLinejoin="round" />
      </g>
      <g className="spark" fill="#fff">
        <path className="s1" d="M300 70l5 15 15 5-15 5-5 15-5-15-15-5 15-5z" />
        <path className="s2" d="M92 130l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" />
        <path className="s3" d="M322 190l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
      </g>
    </svg>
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
  const kind = invite ? "invite" : mode;
  const request = kind === "signup" || kind === "reset";
  function go(next) {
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
      if (step) {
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
        invite: "Accept your invitation",
      }[kind];
  return (
    <main className="accessShell">
      <div className="accessArt">
        <div className="accessGlow g1" aria-hidden="true" />
        <div className="accessGlow g2" aria-hidden="true" />
        <div className="accessBrand">
          {children}
          <span>Jewellery studio</span>
        </div>
        <RingArt />
        <div className="accessCopy">
          <h2>Photos in. Etsy listings out.</h2>
          <p>Write, check and publish jewellery listings in minutes, with every Etsy rule checked first.</p>
          <ul>
            <li>13 tags and a clean title, written for you</li>
            <li>Risky wording caught before Etsy sees it</li>
            <li>Saved as a draft first, live only when you say so</li>
          </ul>
        </div>
      </div>
      <div className="signin sellerLogin">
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
                  className="primary wide"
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
            {!step && !invite && mode !== "reset" && (
              <div className="accessTabs">
                {["login", "signup"].map((x) => (
                  <button
                    key={x}
                    disabled={busy}
                    aria-pressed={mode === x}
                    onClick={() => go(x)}
                  >
                    {x === "login" ? "Sign in" : "Create account"}
                  </button>
                ))}
              </div>
            )}
            <div className="authProgress">
              <span className={!step ? "now" : "done"}>1 · Credentials</span>
              <span className={step ? "now" : ""}>2 · Authenticator</span>
            </div>
            <small>
              <ShieldCheck />
              {step ? "Authenticator verification" : "Secure seller access"}
            </small>
            <h1>{heading}</h1>
            <p role="status">
              {step
                ? step.qr
                  ? "Scan this QR code with Google Authenticator or another authenticator app. Keep the entry for future sign-ins."
                  : "Enter a fresh six-digit code from your authenticator app."
                : kind === "login"
                  ? "Sign in to Folio. You’ll connect Etsy inside your workspace."
                  : kind === "signup"
                    ? "Choose a password, then scan a QR code in your authenticator app. Your email is only your sign-in ID."
                    : kind === "invite"
                      ? "Enter your invited email and choose a password."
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
                <label>
                  Authenticator code
                  <input
                    name="code"
                    required
                    pattern="[0-9]{6}"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    autoFocus
                  />
                </label>
              ) : (
                <>
                  <label>
                    Email address
                    <input
                      type="email"
                      name="email"
                      required
                      maxLength={254}
                      autoComplete="off"
                    />
                  </label>
                  {kind === "reset" && (
                    <label>
                      Recovery key
                      <input
                        name="recoveryKey"
                        type="password"
                        required
                        maxLength={64}
                        autoComplete="off"
                      />
                    </label>
                  )}
                  <label>
                    {kind === "login"
                      ? "Studio password"
                      : "New password · 12+ characters"}
                    <input
                      type="password"
                      name="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete={
                        kind === "login" ? "off" : "new-password"
                      }
                    />
                  </label>
                </>
              )}
              {error && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              <button className="primary wide" disabled={busy}>
                {busy
                  ? "Verifying…"
                  : step
                    ? kind === "reset"
                      ? "Reset and sign in"
                      : "Verify and sign in"
                    : kind === "signup"
                      ? "Set up authenticator"
                      : "Continue"}
                <ArrowRight />
              </button>
              {!step && (
                <button type="reset" className="accessLink" disabled={busy}>
                  Clear fields
                </button>
              )}
            </form>
            {kind === "login" && !step ? (
              <button
                className="accessLink"
                disabled={busy}
                onClick={() => go("reset")}
              >
                Forgot password?
              </button>
            ) : (
              <button
                className="accessLink"
                disabled={busy}
                onClick={() => (invite ? location.replace("/") : go("login"))}
              >
                Back to sign in
              </button>
            )}
            {(step || kind === "reset") && (
              <p>
                Lost your authenticator or recovery key? Contact the studio
                owner for identity verification.
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
