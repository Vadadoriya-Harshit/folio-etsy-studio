import { useState } from "react";
import { ShieldCheck, ArrowUpRight } from "lucide-react";
export default function SignIn({ api, invite, children }) {
  const [step, setStep] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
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
      } else
        setStep(await api("login", { ...fields, invite: invite || undefined }));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="signin sellerLogin">
      {children}
      <small>
        <ShieldCheck />
        Seller access · Step {step ? 2 : 1} of 2
      </small>
      <h1>
        {step
          ? step.qr
            ? "Set up verification"
            : "Verify your sign-in"
          : invite
            ? "Set up your account"
            : "Sign in to Folio"}
      </h1>
      <p>
        {step
          ? step.qr
            ? "Scan with Google Authenticator, Microsoft Authenticator or another TOTP app. Save this account in the app for future sign-ins."
            : "Enter the current code from your authenticator app."
          : invite
            ? "Use your invited email and create a unique studio password."
            : "Use your studio email and password. Connect Etsy separately after sign-in."}
      </p>
      {step?.qr && (
        <>
          <img src={step.qr} alt="Authenticator setup QR code" />
          <details>
            <summary>Set up manually</summary>
            <code>{step.secret}</code>
            <p>Keep this key private. Choose time-based verification.</p>
          </details>
        </>
      )}
      <form onSubmit={submit} key={step ? "otp" : "credentials"}>
        {step ? (
          <label>
            Six-digit code
            <input
              name="code"
              required
              pattern="[0-9]{6}"
              maxLength={6}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
            />
          </label>
        ) : (
          <>
            <label>
              Email
              <input
                name="email"
                required
                type="email"
                autoComplete="username"
              />
            </label>
            <label>
              {invite ? "Create password · 12+ characters" : "Studio password"}
              <input
                type="password"
                name="password"
                minLength={12}
                maxLength={128}
                autoComplete={invite ? "new-password" : "current-password"}
                required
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
          {busy ? "Checking…" : step ? "Verify and sign in" : "Continue"}
          <ArrowUpRight />
        </button>
        {step && (
          <button
            type="button"
            className="wide"
            disabled={busy}
            onClick={() => {
              setStep(null);
              fail("");
            }}
          >
            Start again
          </button>
        )}
      </form>
      <p>
        {invite
          ? "Your invitation is private and expires after 24 hours."
          : "New seller or lost your phone? Contact your studio administrator for a private setup link."}
      </p>
    </main>
  );
}
