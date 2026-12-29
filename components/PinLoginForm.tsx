"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { loginWithPin } from "@/lib/actions";

export function PinLoginForm() {
  const [state, action, pending] = useActionState(loginWithPin, {});
  const [showPin, setShowPin] = useState(false);

  return (
    <form action={action} className="mt-6 space-y-4" suppressHydrationWarning>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="pin" className="block text-xs font-medium text-[var(--ink-muted)]">
            Masukkan 6 digit PIN
          </label>
          <span className="text-[11px] text-[var(--ink-faint)]">Hanya angka</span>
        </div>
        <div className="relative mt-1.5">
          <input
            id="pin"
            name="pin"
            type={showPin ? "text" : "password"}
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="one-time-code"
            autoFocus
            required
            placeholder="••••••"
            suppressHydrationWarning
            className="tabular block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] py-3 pl-[calc(2.5rem+0.45em)] pr-10 text-center text-2xl font-semibold tracking-[0.45em] text-[var(--ink)] placeholder:tracking-[0.35em] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={() => setShowPin((v) => !v)}
            aria-label={showPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
            className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--ink-faint)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
          >
            {showPin ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {state?.error ? (
        <p role="alert" className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-center text-xs font-medium text-[var(--danger-ink)]">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
      >
        <Lock className="h-4 w-4" aria-hidden="true" />
        {pending ? "Memeriksa…" : "Masuk"}
      </button>
    </form>
  );
}
