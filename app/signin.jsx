import { LangSwitch } from "./lang";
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
    <label className="mfield">
      <Icon className="mfieldIcon" size={18} aria-hidden="true" />
      <input {...rest} className={((rest.className || "") + " noKit").trim()} type={secret && show ? "text" : type} placeholder=" " />
      <span>{label}</span>
      {secret && (
        <button type="button" className="mfieldEye" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} tabIndex={-1}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      )}
    </label>
  );
}
function GemScene() {
  return (
    <svg className="gemScene" viewBox="0 0 520 520" role="img" aria-label="A ring and loose gemstones floating">
      <defs>
        <linearGradient id="gGold" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#f6e0a4" /><stop offset=".5" stopColor="#d5a64b" /><stop offset="1" stopColor="#8f6420" /></linearGradient>
        <linearGradient id="gV1" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#c4b0ff" /></linearGradient>
        <linearGradient id="gV2" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stopColor="#7f5fd9" /><stop offset="1" stopColor="#e6dcff" /></linearGradient>
        <linearGradient id="gV3" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f4efff" /><stop offset="1" stopColor="#6444c2" /></linearGradient>
        <linearGradient id="gRose" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#ffe3ee" /><stop offset="1" stopColor="#e0709a" /></linearGradient>
        <linearGradient id="gMint" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#e6fff4" /><stop offset="1" stopColor="#3fb58a" /></linearGradient>
        <linearGradient id="gSweep" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".8" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <clipPath id="bandClip"><path d="M150 330c0-82 52-130 110-130s110 48 110 130c0 66-50 118-110 118s-110-52-110-118zm42 0c0 42 30 78 68 78s68-36 68-78c0-48-30-84-68-84s-68 36-68 84z" fillRule="evenodd" clipRule="evenodd" /></clipPath>
      </defs>
      <circle className="orbit o1" cx="260" cy="270" r="215" fill="none" stroke="#fff" strokeOpacity=".22" strokeDasharray="2 10" strokeLinecap="round" />
      <circle className="orbit o2" cx="260" cy="270" r="170" fill="none" stroke="#e8d49a" strokeOpacity=".28" strokeDasharray="1 14" strokeLinecap="round" />
      <g className="floatA">
        <path d="M150 330c0-82 52-130 110-130s110 48 110 130c0 66-50 118-110 118s-110-52-110-118zm42 0c0 42 30 78 68 78s68-36 68-78c0-48-30-84-68-84s-68 36-68 84z" fill="url(#gGold)" fillRule="evenodd" />
        <g clipPath="url(#bandClip)"><rect className="sweep" x="-120" y="190" width="90" height="280" fill="url(#gSweep)" transform="skewX(-18)" /></g>
        <path d="M222 214l20-30h38l20 30z" fill="url(#gGold)" />
        <polygon points="178,128 220,78 300,78 342,128" fill="url(#gV1)" />
        <polygon points="178,128 260,128 220,78" fill="url(#gV2)" opacity=".75" />
        <polygon points="342,128 260,128 300,78" fill="url(#gV3)" opacity=".8" />
        <polygon points="178,128 342,128 260,222" fill="url(#gV3)" />
        <polygon points="178,128 260,128 220,168" fill="#fff" opacity=".4" />
        <polygon points="342,128 260,128 300,168" fill="#4b2fa0" opacity=".35" />
        <polygon points="220,168 260,128 300,168 260,222" fill="url(#gV1)" opacity=".7" />
        <path d="M178 128L220 78H300L342 128L260 222Z M178 128H342 M220 78L260 128L300 78" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="1.5" strokeLinejoin="round" />
      </g>
      <g className="floatB">
        <polygon points="62,208 86,184 130,184 154,208 154,246 130,270 86,270 62,246" fill="url(#gMint)" />
        <polygon points="86,184 130,184 118,208 98,208" fill="#fff" opacity=".5" />
        <polygon points="62,208 98,208 98,246 62,246" fill="#1f7a58" opacity=".3" />
        <path d="M86 184L62 208V246L86 270H130L154 246V208L130 184Z M98 208H118V246H98Z" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.3" strokeLinejoin="round" />
      </g>
      <g className="floatC">
        <path d="M410 360c-26 0-46 22-40 50 4 20 26 44 40 62 14-18 36-42 40-62 6-28-14-50-40-50z" fill="url(#gRose)" />
        <path d="M410 360c-12 0-18 22-14 50 2 20 8 40 14 62M410 360c12 0 18 22 14 50-2 20-8 40-14 62M392 392h36" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.3" />
      </g>
      <g className="floatD">
        <polygon points="420,110 446,128 436,160 404,160 394,128" fill="url(#gV2)" />
        <polygon points="420,110 446,128 394,128" fill="#fff" opacity=".5" />
        <path d="M420 110L446 128L436 160H404L394 128Z M394 128H446 M420 110V160" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.2" />
      </g>
      <g fill="#fff">
        <path className="tw t1" d="M436 232l5 14 14 5-14 5-5 14-5-14-14-5 14-5z" />
        <path className="tw t2" d="M110 340l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" />
        <path className="tw t3" d="M310 40l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" />
        <path className="tw t4" d="M70 120l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
        <path className="tw t5" d="M470 300l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
      </g>
    </svg>
  );
}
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
        <div className="authTop">{children}</div>
        <svg className="accessEdge" viewBox="0 0 100 1000" preserveAspectRatio="none" aria-hidden="true">
          <path className="edgeBack" d="M100 0V1000H62C18 900 96 790 58 680C20 570 92 470 52 360C14 250 78 150 40 0Z" />
          <path className="edgeFront" d="M100 0V1000H34C-6 880 84 770 46 650C8 530 80 430 42 310C6 190 62 100 28 0Z" />
        </svg>
        <GemScene />
        <div className="accessCopy">
          <h2>Photos in. Etsy listings out.</h2>
          <p>Write, check and publish jewellery listings in minutes.</p>
        </div>
      </div>
      <div className="signin sellerLogin">
        <div style={{display:"flex",justifyContent:"flex-end"}}><LangSwitch /></div>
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
                <div className="setupChecklist tw:grid! tw:gap-2!">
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
              <div className="setupActions tw:grid! tw:gap-1.5!">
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
            <div className="authDots" aria-hidden="true"><i className={!step ? "now" : "done"} /><i className={step ? "now" : ""} /></div>
            <h1>{heading}</h1>
            <p role="status">
              {step
                ? step.qr
                  ? "Scan this QR code with Google Authenticator or another authenticator app. Keep the entry for future sign-ins."
                  : "Enter a fresh six-digit code from your authenticator app."
                : kind === "login"
                  ? "Sign in to manage your shop."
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
                  className="otp"
                />
              ) : (
                <>
                  <Field icon={Mail} label="Email address" type="email" name="email" required maxLength={254} autoComplete="off" />
                  {kind === "reset" && (
                    <Field icon={KeyRound} label="Recovery key" type="password" name="recoveryKey" required maxLength={64} autoComplete="off" />
                  )}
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
            <p className="authTrust"><ShieldCheck size={14} /> Two-step sign-in · Encrypted · Your data stays yours</p>
          </>
        )}
      </div>
    </main>
  );
}
