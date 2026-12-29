"use client";

import { useActionState } from "react";
import { Lock } from "lucide-react";
import { loginWithPin } from "@/lib/actions";

export function PinLoginForm() {
  const [state, action, pending] = useActionState(loginWithPin, {});

  return (
    <form action={action} className="mt-6 space-y-4">
      <div>
        <label htmlFor="pin" className="block text-xs font-medium text-[var(--ink-muted)]">
          Masukkan 6 digit PIN
        </label>
        <input
          id="pin"
          name="pin"
          type="password"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="one-time-code"
          autoFocus
          required
          placeholder="••••••"
          className="tabular mt-1.5 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 text-center text-2xl font-semibold tracking-[0.5em] text-[var(--ink)] placeholder:tracking-[0.35em] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent)]"
        />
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
