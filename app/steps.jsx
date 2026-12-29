"use client";
import { Check } from "lucide-react";

// What is happening right now, in plain words. Built with Tailwind utilities (tw: prefix).
// steps: list of texts, active: the index running now (earlier ones show a tick, later ones wait).
export function StepList({ steps, active }) {
  return (
    <ol className="tw:m-0 tw:flex tw:w-full tw:list-none tw:flex-col tw:gap-2 tw:p-0 tw:text-left" aria-label="Progress">
      {steps.map((text, i) => {
        const done = i < active,
          now = i === active;
        return (
          <li
            key={text}
            aria-current={now ? "step" : undefined}
            className={
              "tw:flex tw:items-center tw:gap-3 tw:rounded-xl tw:px-3 tw:py-2 tw:text-sm tw:transition-all tw:duration-300 " +
              (now
                ? "tw:bg-violet-500/10 tw:font-semibold"
                : done
                  ? "tw:opacity-70"
                  : "tw:opacity-40")
            }
          >
            <span
              className={
                "tw:grid tw:size-6 tw:shrink-0 tw:place-items-center tw:rounded-full tw:border-2 tw:transition-colors tw:duration-300 " +
                (done
                  ? "tw:border-emerald-500 tw:bg-emerald-500 tw:text-white"
                  : now
                    ? "tw:border-violet-500"
                    : "tw:border-current/30")
              }
            >
              {done ? <Check size={14} strokeWidth={3} /> : now ? <i className="stepDot" aria-hidden="true" /> : null}
            </span>
            <span>
              {text}
              {now && <span className="stepDots" aria-hidden="true" />}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// Several things run at the same time (for example preparing photos and uploading them): one slim bar for each.
export function StageBars({ stages }) {
  return (
    <div className="tw:flex tw:w-full tw:flex-col tw:gap-2.5">
      {stages.map(([label, n, of]) => {
        const pct = of ? Math.min(100, Math.round((n / of) * 100)) : 0;
        return (
          <div key={label} className="tw:text-left">
            <div className="tw:mb-1 tw:flex tw:justify-between tw:text-xs tw:font-medium">
              <span>{label}</span>
              <span className="tw:tabular-nums tw:opacity-70">
                {`${n} of ${of}`}
              </span>
            </div>
            <div className="tw:h-2 tw:overflow-hidden tw:rounded-full tw:bg-violet-500/15" role="progressbar" aria-valuemin={0} aria-valuemax={of} aria-valuenow={n} aria-label={label}>
              <div
                className="stageFill tw:h-full tw:rounded-full tw:bg-gradient-to-r tw:from-violet-500 tw:to-amber-400 tw:transition-[width] tw:duration-500"
                style={{ width: pct + "%" }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
