"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, LogOut } from "lucide-react";
import { logout, updateSettings } from "@/lib/actions";
import type { Settings } from "@/lib/types";

export function SettingsClient({ settings }: { settings: Settings }) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData) => {
    setSaved(false);
    setError(null);
    startTransition(async () => {
      try {
        await updateSettings(formData);
        setSaved(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan pengaturan.");
      }
    });
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Pengaturan</h1>
        <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
          Identitas pasangan, tanggal hari H, dan preferensi default perhitungan.
        </p>
      </div>

      {saved ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[var(--ok-ink)]/15 bg-[var(--ok-bg)] px-4 py-3 text-sm font-medium text-[var(--ok-ink)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Pengaturan berhasil disimpan.</span>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      <form
        action={handleSubmit}
        onChange={() => saved && setSaved(false)}
        suppressHydrationWarning
        className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <label className="block text-xs font-medium text-[var(--ink-muted)]">
          Nama Pasangan (judul header)
          <input
            name="couple_name"
            required
            defaultValue={settings.couple_name}
            suppressHydrationWarning
            className="field-input mt-1"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Pasangan A
            <input
              name="partner_a_name"
              required
              defaultValue={settings.partner_a_name}
              suppressHydrationWarning
              className="field-input mt-1"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Pasangan B
            <input
              name="partner_b_name"
              required
              defaultValue={settings.partner_b_name}
              suppressHydrationWarning
              className="field-input mt-1"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Tanggal Pernikahan
            <input
              name="wedding_date"
              type="date"
              required
              defaultValue={settings.wedding_date}
              suppressHydrationWarning
              className="field-input mt-1"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Lokasi
            <input
              name="location"
              required
              defaultValue={settings.location}
              suppressHydrationWarning
              className="field-input mt-1"
            />
          </label>
        </div>

        <input type="hidden" name="adat_option" value={settings.adat_option || "paket"} />

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={isPending}
            className="rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {isPending ? "Menyimpan…" : "Simpan Pengaturan"}
          </button>
        </div>
      </form>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-sm font-semibold">Kunci Sesi</h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Keluar dari perangkat ini; perlu memasukkan 6 digit PIN lagi.
          </p>
        </div>
        <form action={logout} suppressHydrationWarning>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm font-medium text-[var(--danger-ink)] transition-colors hover:bg-[var(--danger-bg)]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Keluar
          </button>
        </form>
      </section>
    </div>
  );
}
