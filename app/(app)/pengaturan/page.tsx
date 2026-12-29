import { LogOut } from "lucide-react";
import { logout, updateSettings } from "@/lib/actions";
import { getSettings } from "@/lib/db";

export default async function PengaturanPage() {
  const s = await getSettings();

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Pengaturan</h1>
        <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
          Identitas pasangan, tanggal hari H, dan preferensi default perhitungan.
        </p>
      </div>

      <form action={updateSettings} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <label className="block text-xs font-medium text-[var(--ink-muted)]">
          Nama Pasangan (judul header)
          <input name="couple_name" required defaultValue={s.couple_name} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm text-[var(--ink)]" />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Pasangan A
            <input name="partner_a_name" required defaultValue={s.partner_a_name} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm text-[var(--ink)]" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Pasangan B
            <input name="partner_b_name" required defaultValue={s.partner_b_name} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm text-[var(--ink)]" />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Tanggal Pernikahan
            <input name="wedding_date" type="date" required defaultValue={s.wedding_date} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm text-[var(--ink)]" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Lokasi
            <input name="location" required defaultValue={s.location} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm text-[var(--ink)]" />
          </label>
        </div>

        <label className="block text-xs font-medium text-[var(--ink-muted)]">
          Mode Prosesi Adat Aktif
          <select name="adat_option" defaultValue={s.adat_option} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]">
            <option value="paket">Opsi 1 — Paket Banten Gabungan</option>
            <option value="detail">Opsi 2 — Rincian Per Prosesi</option>
          </select>
        </label>

        <div className="flex justify-end pt-2">
          <button type="submit" className="rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)]">
            Simpan Pengaturan
          </button>
        </div>
      </form>

      <section className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-sm font-semibold">Kunci Sesi</h2>
          <p className="text-xs text-[var(--ink-muted)]">Keluar dari perangkat ini; perlu memasukkan 6 digit PIN lagi.</p>
        </div>
        <form action={logout}>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm font-medium text-[var(--danger-ink)] hover:bg-[var(--danger-bg)]">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Keluar
          </button>
        </form>
      </section>
    </div>
  );
}
