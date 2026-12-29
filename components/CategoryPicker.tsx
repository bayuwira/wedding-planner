"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Modal } from "./Modal";

interface CategoryPickerProps {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  allValue?: string;
  allLabel?: string;
  title?: string;
  ariaLabel?: string;
  className?: string;
}

export function CategoryPicker({
  value,
  onChange,
  options,
  allValue = "all",
  allLabel = "Semua kategori",
  title = "Pilih Kategori",
  ariaLabel = "Filter kategori",
  className = "",
}: CategoryPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  const displayLabel = value === allValue ? allLabel : value;

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] sm:w-auto sm:min-w-[190px] sm:max-w-[260px] ${className}`}
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
      </button>

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setQuery("");
        }}
        title={title}
        backdropDismiss="instant"
      >
        <div className="space-y-3">
          {options.length > 5 ? (
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kategori…"
                autoFocus
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] py-2.5 pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
            </div>
          ) : null}

          <div className="max-h-[55dvh] space-y-1 overflow-y-auto pr-0.5">
            {!query.trim() ? (
              <button
                type="button"
                onClick={() => pick(allValue)}
                className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                  value === allValue
                    ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                    : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                }`}
              >
                <span className="truncate">{allLabel}</span>
                {value === allValue ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
              </button>
            ) : null}

            {filtered.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
                Kategori tidak ditemukan.
              </p>
            ) : (
              filtered.map((opt) => {
                const active = value === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => pick(opt)}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                      active
                        ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                        : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {active ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
