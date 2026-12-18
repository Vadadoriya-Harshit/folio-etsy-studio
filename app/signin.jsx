import { useState } from "react";
import { ShieldCheck, ArrowRight, Gem, MailCheck } from "lucide-react";

export default function SignIn({
  api,
  invite,
  children,
  startup,
  issue,
  locked,
}) {
  const [mode, change] = useState("login"),
    [email, setEmail] = useState(""),
    [sent, setSent] = useState(false),
    [step, setStep] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const kind = invite ? "invite" : mode;
  const request = kind === "signup" || kind === "reset";
  function go(next) {
    change(next);
    setSent(false);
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
      } else if (request && !sent) {
        await api("email-code", { email, kind });
        setSent(true);
      } else {
        setStep(
          await api("login", {
            ...fields,
            email,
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
    : sent
      ? "Check your email"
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
                  Your studio owner needs to configure these server settings
                  before sellers can sign in.
                </p>
                {missing.map((name) => (
                  <code key={name}>{name}</code>
                ))}
                <p>
                  On Render, update Environment and redeploy. Keep credentials
                  private.
                </p>
              </>
            )}
            {issue && <p role="alert">{issue}</p>}
            {(issue || missing) && (
              <button
                className="primary wide"
                onClick={() => location.reload()}
              >
                Retry connection
              </button>
            )}
          </>
        ) : (
          <>
            {!step && !sent && !invite && mode !== "reset" && (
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
            <small>
              {sent && !step ? <MailCheck /> : <ShieldCheck />}
              {step
                ? "Authenticator verification"
                : sent
                  ? "Email verification"
                  : "Secure seller access"}
            </small>
            <h1>{heading}</h1>
            <p role="status">
              {step
                ? step.qr
                  ? "Scan this QR code with Google Authenticator or another authenticator app. Keep the entry for future sign-ins."
                  : "Enter a fresh six-digit code from your authenticator app."
                : sent
                  ? "Enter the eight-digit code sent to " +
                    email +
                    ". It expires in 10 minutes."
                  : kind === "login"
                    ? "Sign in to Folio. You’ll connect Etsy inside your workspace."
                    : kind === "invite"
                      ? "Enter your invited email and choose a password."
                      : !startup?.email
                        ? "Email verification is unavailable. Ask your studio owner to enable email delivery."
                        : kind === "signup"
                          ? "Verify your email, create a password and set up your authenticator."
                          : "You’ll need access to your email and your existing authenticator."}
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
            {(!request || startup?.email) && (
              <form
                key={step ? "otp" : sent ? "confirm" : kind}
                onSubmit={submit}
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
                    {!sent ? (
                      <label>
                        Email address
                        <input
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          type="email"
                          name="email"
                          required
                          maxLength={254}
                          autoComplete="username"
                          placeholder="you@yourshop.com"
                        />
                      </label>
                    ) : (
                      <label>
                        Email code
                        <input
                          name="emailCode"
                          required
                          pattern="[0-9]{8}"
                          inputMode="numeric"
                          maxLength={8}
                          autoComplete="one-time-code"
                          autoFocus
                        />
                      </label>
                    )}
                    {(!request || sent) && (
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
                            kind === "login"
                              ? "current-password"
                              : "new-password"
                          }
                        />
                      </label>
                    )}
                  </>
                )}
                {error && (
                  <div className="error" role="alert">
                    {error}
                  </div>
                )}
                <button className="primary wide" disabled={busy}>
                  {busy
                    ? request && !sent
                      ? "Sending code…"
                      : "Verifying…"
                    : step
                      ? kind === "reset"
                        ? "Reset and sign in"
                        : "Verify and sign in"
                      : request && !sent
                        ? "Send email code"
                        : "Continue"}
                  <ArrowRight />
                </button>
              </form>
            )}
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
                onClick={() =>
                  invite
                    ? location.replace("/")
                    : go(sent && !step ? kind : "login")
                }
              >
                {sent && !step ? "Request a new code" : "Back to sign in"}
              </button>
            )}
            {(step || kind === "reset") && (
              <p>
                Lost your authenticator? Contact the studio owner for identity
                verification.
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
