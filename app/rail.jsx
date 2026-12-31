"use client";
import { stages } from "../lib/stages.js";

// Five facets, one per step. A finished step is a filled stone, the step to do next is outlined, a step
// that is waiting is dim. In the list it is only the stones; in the editor each stone has its name.
const WORDS = { ok: "done", next: "next", todo: "to do", check: "check needed", busy: "in progress", bad: "failed" };

export default function Rail({ row, mini, pick }) {
  const list = stages(row);
  // the first step that is not done is the one to look at
  const first = list.find((x) => !["ok"].includes(x.state))?.id;
  return (
    <ol className={"rail" + (mini ? " mini" : "")} aria-label="Progress">
      {list.map((x) => {
        const Tag = pick && !mini && ["photos", "text", "setup"].includes(x.id) ? "button" : "span";
        return (
          <li key={x.id} data-s={x.state} data-first={x.id === first}>
            <Tag
              className="railStep"
              title={x.label + ": " + WORDS[x.state]}
              aria-label={x.label + ": " + WORDS[x.state]}
              {...(Tag === "button" ? { type: "button", onClick: () => pick(x.id) } : {})}
            >
              <i className="facet" aria-hidden="true" />
              {!mini && <span className="railName">{x.label}</span>}
            </Tag>
          </li>
        );
      })}
    </ol>
  );
}
