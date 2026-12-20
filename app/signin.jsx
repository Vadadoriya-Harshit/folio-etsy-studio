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
        <div className="accessBrand">
          {children}
          <span>Jewellery studio</span>
        </div>
        <div className="accessMark" aria-hidden="true">
          <Gem strokeWidth={0.8} size={90} />
        </div>
        <div>
          <h2>
            From first photo
            <br />
            to Etsy listing.
          </h2>
          <p>
            Organise variations, review every detail and publish to your own
            shop.
          </p>
        </div>
      </div>
      <div className="signin sellerLogin">
        {!locked ? (
          <>
            <small>
              <ShieldCheck />
              Studio access
            </small>
            <h1>
              {missing
                ? "Setup required"
                : issue
                  ? "Studio unavailable"
                  : "Opening studio…"}
            </h1>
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
