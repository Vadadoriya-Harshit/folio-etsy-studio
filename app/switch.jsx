"use client";

// A small on/off switch (role="switch"), used instead of a checkbox for settings that apply immediately.
export default function Switch({ checked, onChange, children, title }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={title}
      onClick={() => onChange(!checked)}
      className="tw:inline-flex! tw:items-center! tw:gap-2! tw:border-0! tw:bg-transparent! tw:p-0! tw:text-[13px]! tw:font-semibold! tw:text-(--muted)! tw:shadow-none! tw:hover:text-(--ink)! tw:hover:bg-transparent! tw:hover:translate-y-0! tw:min-h-0!"
      style={{ minHeight: 0 }}
    >
      <span
        aria-hidden="true"
        className={"tw:relative tw:inline-block tw:h-5 tw:w-9 tw:shrink-0 tw:rounded-full tw:transition-colors tw:duration-200 " + (checked ? "tw:bg-(--green)" : "tw:bg-(--line)")}
      >
        <span
          className={"tw:absolute tw:top-0.5 tw:left-0.5 tw:size-4 tw:rounded-full tw:bg-white tw:shadow tw:transition-transform tw:duration-200 " + (checked ? "tw:translate-x-4" : "")}
        />
      </span>
      <span className={checked ? "tw:text-(--ink)" : ""}>{children}</span>
    </button>
  );
}
