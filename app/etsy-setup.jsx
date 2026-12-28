import { useState, useRef } from "react";
import { Copy, ShieldCheck, ArrowUpRight } from "lucide-react";

export default function EtsySetup({ data, api }) {
  const [editing, edit] = useState(!data.configured);
  const [pending, wait] = useState(false);
  const [message, report] = useState("");
  const [copied, copy] = useState("");
  const key = useRef(null),
    secret = useRef(null);
  const secure =
    data.callback.startsWith("https://") && location.protocol === "https:";
  async function submit(event) {
    event.preventDefault();
    if (pending || !secure) return;
    wait(true);
    report("");
    const request = api("connect", {
      key: key.current.value.trim(),
      secret: secret.current.value.trim(),
    });
    event.currentTarget.reset();
    try {
      const { url } = await request;
      location.assign(url);
    } catch (err) {
      report(err.message);
      wait(false);
    }
  }
  if (!editing)
    return (
      <div className="etsySaved">
        <span>
          <ShieldCheck size={17} />{" "}
          {data.savedApp
            ? "Encrypted app credentials"
            : "Server credentials configured"}
        </span>
        <button type="button" onClick={() => edit(true)}>
          Use new credentials
        </button>
      </div>
    );
  return (
    <form
      className="etsySetup"
      autoComplete="off"
      method="post"
      onSubmit={submit}
    >
      <strong>1. Register your callback</strong>
      {!secure ? (
        <p className="error">
          Open Folio on HTTPS first. Set APP_ORIGIN to the secure studio address
          and restart the server.
        </p>
      ) : (
        <>
          <p>
            Open{" "}
            <a
              href="https://www.etsy.com/developers"
              target="_blank"
              rel="noreferrer"
            >
              Etsy Developer Portal <ArrowUpRight size={14} />
            </a>{" "}
            and save this exact URL in your shop’s app.
          </p>
          <div className="copyBox tw:flex! tw:gap-2!">
            <code>{data.callback}</code>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(data.callback);
                  copy("Copied");
                } catch {
                  copy("Select the URL and copy it manually.");
                }
              }}
            >
              <Copy size={14} /> Copy URL
            </button>
          </div>
          <small role="status">{copied}</small>
          <strong>2. Enter your Etsy app credentials</strong>
          <label>
            Keystring (OAuth client ID)
            <input
              ref={key}
              required
              minLength={8}
              maxLength={128}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              placeholder="Public app keystring only"
            />
          </label>
          <label>
            Shared secret
            <input
              ref={secret}
              required
              minLength={6}
              maxLength={256}
              type="password"
              autoComplete="new-password"
              placeholder="Paste your private shared secret"
            />
          </label>
          <p>
            Only the keystring appears in the Etsy authorization URL. Keep the
            secret in the second field. Folio encrypts it and keeps it only
            after shop verification.
          </p>
          <strong>3. Confirm your shop on Etsy</strong>
          <p>
            Choose Allow access to connect{" "}
            {data.connected ? data.shop.name : "your shop"}. This won’t publish
            any listings.
          </p>
          {message && (
            <p role="alert" className="error">
              {message}
            </p>
          )}
          <button className="primary wide" disabled={pending} type="submit">
            <ShieldCheck />
            {pending ? "Opening Etsy…" : "Continue to Etsy"}
          </button>
        </>
      )}
      {data.configured && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            edit(false);
            report("");
          }}
        >
          Keep current credentials
        </button>
      )}
    </form>
  );
}
