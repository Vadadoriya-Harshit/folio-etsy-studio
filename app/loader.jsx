"use client";
import { useEffect, useState } from "react";
import { fmt, useTimers } from "./rowtime";
import { StepList, StageBars } from "./steps";

// Centered "working" card: an animated ring and diamond (drawn here, no outside file), the message,
// the seconds that have passed, and the folder progress when there is one.
export function RingLoader({ size = 110 }) {
  return (
    <svg className="rlSvg" width={size} height={size} viewBox="0 0 96 96" role="img" aria-label="Working">
      <defs>
        <linearGradient id="rlBand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent,#7c3aed)" />
          <stop offset="1" stopColor="var(--gold,#e8b64c)" />
        </linearGradient>
      </defs>
      <circle className="rlTrack" cx="48" cy="64" r="22" fill="none" strokeWidth="6" />
      <circle className="rlBand" cx="48" cy="64" r="22" fill="none" stroke="url(#rlBand)" strokeWidth="6" strokeLinecap="round" />
      <g className="rlGem"><g transform="translate(0 -14)">
        <polygon points="36,26 60,26 66,34 48,52 30,34" fill="none" stroke="url(#rlBand)" strokeWidth="2.5" strokeLinejoin="round" />
        <polygon className="rlFacet f1" points="36,26 48,34 30,34" />
        <polygon className="rlFacet f2" points="36,26 60,26 48,34" />
        <polygon className="rlFacet f3" points="60,26 66,34 48,34" />
        <polygon className="rlFacet f4" points="30,34 48,34 48,52" />
        <polygon className="rlFacet f5" points="66,34 48,34 48,52" />
      </g></g>
      <path className="rlSpark s1" d="M14 22 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
      <path className="rlSpark s2" d="M80 16 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" />
      <path className="rlSpark s3" d="M82 60 l1.4 3.4 3.4 1.4 -3.4 1.4 -1.4 3.4 -1.4 -3.4 -3.4 -1.4 3.4 -1.4z" />
    </svg>
  );
}

// steps + step: a checklist of what is happening. stages: [label, done, total] bars for work that runs side by side.
export default function Working({ message, batch, since, action, steps, step = 0, stages }) {
  const [mounted] = useState(Date.now());
  const t0 = since || mounted;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  const timers = useTimers();
  return (
    <div className="tw:fixed tw:inset-0 tw:z-80 tw:grid tw:place-items-center tw:bg-(--paper)/60 tw:backdrop-blur-sm" role="status" aria-live="polite">
      <div className="tw:flex tw:min-w-65 tw:max-w-[min(420px,88vw)] tw:flex-col tw:items-center tw:gap-2.5 tw:rounded-3xl tw:border tw:border-(--line) tw:bg-(--paper) tw:px-8 tw:pb-5 tw:pt-6 tw:shadow-2xl tw:shadow-violet-500/15 tw:animate-[dialogIn_.22s_ease-out]">
        <RingLoader />
        <b className="tw:text-[15px] tw:font-bold">{message}</b>
        {batch && <p className="tw:m-0 tw:wrap-anywhere tw:text-[12.5px] tw:text-(--muted)">Folder {batch.current} of {batch.total} · {batch.folder}</p>}
        {stages ? <StageBars stages={stages} /> : <progress className="tw:h-1.5 tw:w-full tw:accent-(--green)" max={batch?.total || 1} value={batch ? batch.current - 1 : undefined} />}
        {steps && <StepList steps={steps} active={step} />}
        {timers && <span className="tw:font-mono tw:text-[13px] tw:font-semibold tw:tabular-nums tw:text-(--green)">{fmt(now - t0)}</span>}
        {action && <button type="button" className="tw:mt-1 tw:cursor-pointer tw:rounded-xl tw:border tw:border-(--line) tw:bg-transparent tw:px-4 tw:py-1.5 tw:text-inherit tw:transition-colors tw:duration-150 tw:hover:bg-(--soft)" onClick={action.run}>{action.label}</button>}
      </div>
    </div>
  );
}
