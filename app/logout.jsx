"use client";
import { useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { RingLoader } from "./loader";
import { StepList } from "./steps";

const STEPS = ["Closing your session", "Clearing this device", "Taking you back to sign in"];
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Asks first, then shows what is happening step by step. Nothing is lost: products and settings stay saved on the server.
export default function LogoutDialog({ api, onClose }) {
  const [step, setStep] = useState(-1),
    [err, setErr] = useState("");
  const ask = useRef(null);
  useEffect(() => {
    ask.current?.focus();
    const key = (e) => e.key === "Escape" && step < 0 && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [step, onClose]);
  async function go() {
    setErr("");
    try {
      setStep(0);
      await api("logout", {});
      setStep(1);
      try {
        sessionStorage.clear();
      } catch {}
      await pause(450);
      setStep(2);
      await pause(450);
      location.reload();
    } catch (e) {
      setStep(-1);
      setErr(e.message || "Could not sign out. Try again.");
    }
  }
  return (
    <div
      className="tw:fixed tw:inset-0 tw:z-[80] tw:grid tw:place-items-center tw:bg-slate-950/45 tw:p-4 tw:backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signOutTitle"
      onMouseDown={(e) => e.target === e.currentTarget && step < 0 && onClose()}
    >
      <div
        className="tw:w-full tw:max-w-sm tw:rounded-3xl tw:border tw:border-slate-200 tw:bg-white tw:p-6 tw:text-slate-800 tw:shadow-2xl tw:dark:border-slate-700"
        style={{ animation: "dialogIn .22s ease-out", background: "var(--paper,#fff)", color: "inherit", borderColor: "var(--line,#e5e7eb)" }}
      >
        {step < 0 ? (
          <>
            <div className="tw:mb-4 tw:grid tw:size-12 tw:place-items-center tw:rounded-2xl tw:bg-violet-500/10 tw:text-violet-600">
              <LogOut size={22} />
            </div>
            <h2 id="signOutTitle" className="tw:m-0 tw:text-lg tw:font-bold">
              Sign out of Folio?
            </h2>
            <p className="tw:mb-0 tw:mt-2 tw:text-sm tw:leading-relaxed tw:opacity-75">
              Your products and settings stay saved. Work that is still running on the server, such as AI writing, carries on.
            </p>
            {err && (
              <p role="alert" className="tw:mb-0 tw:mt-3 tw:rounded-xl tw:bg-rose-500/10 tw:px-3 tw:py-2 tw:text-sm tw:text-rose-600">
                {err}
              </p>
            )}
            <div className="tw:mt-6 tw:flex tw:justify-end tw:gap-2">
              <button type="button" ref={ask} onClick={onClose}>
                Stay signed in
              </button>
              <button type="button" className="primary" onClick={go}>
                Sign out
              </button>
            </div>
          </>
        ) : (
          <div className="tw:flex tw:flex-col tw:items-center tw:gap-3 tw:text-center" role="status" aria-live="polite">
            <RingLoader size={96} />
            <h2 id="signOutTitle" className="tw:m-0 tw:text-base tw:font-bold">
              Signing you out
            </h2>
            <StepList steps={STEPS} active={step} />
          </div>
        )}
      </div>
    </div>
  );
}
