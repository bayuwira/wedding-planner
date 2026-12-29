"use client";

import type { ReactNode } from "react";

export function ModeToggle({
  label,
  checked,
  onChange,
  icon,
  activeDot = false,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  icon?: ReactNode;
  activeDot?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
        checked
          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
          : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
      }`}
    >
      {icon}
      <span>{label}</span>
      {activeDot && !checked ? (
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-label="Filter aktif" />
      ) : null}
      <span
        className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
          checked ? "justify-end bg-[var(--accent)]" : "justify-start bg-[var(--border-strong)]"
        }`}
      >
        <span className="h-3 w-3 rounded-full bg-white" />
      </span>
    </button>
  );
}
