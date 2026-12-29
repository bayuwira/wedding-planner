"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { deleteSavingSource, saveSavingSource, updateSavingGoal, upsertSavingEntry } from "@/lib/actions";
import { buildSavingSchedule } from "@/lib/calc";
import { formatIdr } from "@/lib/format";
import type { SavingEntry, SavingSource, Settings } from "@/lib/types";
import { Modal } from "./Modal";

export function SavingClient({
  settings,
  sources,
  entries,
}: {
  settings: Settings;
  sources: SavingSource[];
  entries: SavingEntry[];
}) {
  const [editGoal, setEditGoal] = useState(false);
  const [editSource, setEditSource] = useState<SavingSource | "new" | null>(null);
  const [editRow, setEditRow] = useState<{ month_index: number; month_label: string; year: number; actual: number; notes: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const plan = useMemo(
    () =>
      buildSavingSchedule(
        Number(settings.saving_target),
        Number(settings.saving_initial),
        settings.saving_start_month,
        settings.saving_duration_months,
        entries
      ),
    [settings, entries]
  );

  const monthlyIncome = useMemo(
    () => sources.reduce((sum, s) => sum + Number(s.partner_a_amount) + Number(s.partner_b_amount), 0),
    [sources]
  );

  const run = (fn: () => Promise<void>, onDone?: () => void) => {
    setError(null);
    startTransition(async () => {
      try {
        await fn();
        onDone?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Terjadi kesalahan.");
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Tabungan Pernikahan</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Hitung target bulanan otomatis dan catat setoran tiap bulan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditGoal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-subtle)]"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Ubah Target
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Target Dana</p>
          <p className="tabular mt-1 text-base font-semibold">{formatIdr(settings.saving_target)}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Terkumpul</p>
          <p className="tabular mt-1 text-base font-semibold text-[var(--ok-ink)]">{formatIdr(plan.totalSaved)}</p>
          <p className="tabular text-[11px] text-[var(--ink-faint)]">{plan.progressPct}% tercapai</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Target / Bulan</p>
          <p className="tabular mt-1 text-base font-semibold">{formatIdr(plan.monthlyTarget)}</p>
          <p className="tabular text-[11px] text-[var(--ink-faint)]">{settings.saving_duration_months} bulan</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Rencana Setor / Bln</p>
          <p className={`tabular mt-1 text-base font-semibold ${monthlyIncome >= plan.monthlyTarget ? "text-[var(--ok-ink)]" : "text-[var(--warn-ink)]"}`}>
            {formatIdr(monthlyIncome)}
          </p>
          <p className="text-[11px] text-[var(--ink-faint)]">
            {monthlyIncome >= plan.monthlyTarget ? "Mencukupi target" : "Kurang dari target"}
          </p>
        </div>
      </div>

      {/* Sources */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-sm font-semibold">Sumber Dana Bulanan</h2>
          <button
            type="button"
            onClick={() => setEditSource("new")}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Sumber
          </button>
        </div>
        <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Sumber dana bulanan">
          <table className="ledger-table stackable">
            <thead>
              <tr>
                <th>Sumber</th>
                <th className="text-right">{settings.partner_a_name}</th>
                <th className="text-right">{settings.partner_b_name}</th>
                <th className="text-right">Total/Bulan</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.id}>
                  <td data-primary="true">
                    <div className="font-medium">{s.name}</div>
                    {s.notes ? <div className="text-xs font-normal text-[var(--ink-faint)]">{s.notes}</div> : null}
                  </td>
                  <td data-label={settings.partner_a_name} className="tabular text-right">{formatIdr(s.partner_a_amount)}</td>
                  <td data-label={settings.partner_b_name} className="tabular text-right">{formatIdr(s.partner_b_amount)}</td>
                  <td data-label="Total" className="tabular text-right font-semibold">{formatIdr(Number(s.partner_a_amount) + Number(s.partner_b_amount))}</td>
                  <td data-actions="true" className="text-right whitespace-nowrap">
                    <div className="inline-flex gap-1">
                      <button type="button" aria-label={`Ubah ${s.name}`} onClick={() => setEditSource(s)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>
                      <button type="button" aria-label={`Hapus ${s.name}`} disabled={isPending} onClick={() => confirm(`Hapus "${s.name}"?`) && run(() => deleteSavingSource(s.id))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Monthly tracking */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-sm font-semibold">Realisasi Bulanan</h2>
        </div>
        <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Realisasi tabungan bulanan">
          <table className="ledger-table stackable">
            <thead>
              <tr>
                <th>Bulan</th>
                <th className="text-right">Target</th>
                <th className="text-right">Realisasi</th>
                <th className="text-right">Kumulatif</th>
                <th className="text-right">Progres</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {plan.rows.map((r) => (
                <tr key={r.month_index}>
                  <td data-primary="true" className="font-medium">
                    {r.month_label} {r.year}
                    {r.notes ? <div className="text-xs font-normal text-[var(--ink-faint)]">{r.notes}</div> : null}
                  </td>
                  <td data-label="Target" className="tabular text-right text-[var(--ink-muted)]">{formatIdr(r.target)}</td>
                  <td data-label="Realisasi" className="tabular text-right font-medium text-[var(--ok-ink)]">{formatIdr(r.actual)}</td>
                  <td data-label="Kumulatif" className="tabular text-right">{formatIdr(r.cumulative)}</td>
                  <td data-label="Progres" className="tabular text-right text-[var(--ink-muted)]">{r.progressPct}%</td>
                  <td data-actions="true" className="text-right">
                    <button
                      type="button"
                      onClick={() => setEditRow(r)}
                      className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                    >
                      Catat
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={editGoal} onClose={() => setEditGoal(false)} title="Ubah Target Tabungan">
        <form action={(fd) => run(() => updateSavingGoal(fd), () => setEditGoal(false))} className="space-y-3.5">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Target Dana Pernikahan (Rp)
            <input name="saving_target" type="number" min={0} defaultValue={settings.saving_target} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Dana Awal Sudah Ada (Rp)
            <input name="saving_initial" type="number" min={0} defaultValue={settings.saving_initial} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Bulan Mulai
              <input name="saving_start_month" type="month" defaultValue={settings.saving_start_month} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Durasi (bulan)
              <input name="saving_duration_months" type="number" min={1} max={60} defaultValue={settings.saving_duration_months} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditGoal(false)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Simpan</button>
          </div>
        </form>
      </Modal>

      <Modal open={editSource !== null} onClose={() => setEditSource(null)} title={editSource === "new" ? "Tambah Sumber Dana" : "Ubah Sumber Dana"}>
        <form key={editSource === "new" ? "new" : editSource?.id} action={(fd) => run(() => saveSavingSource(fd), () => setEditSource(null))} className="space-y-3.5">
          {editSource && editSource !== "new" ? <input type="hidden" name="id" value={editSource.id} /> : null}
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Sumber
            <input name="name" required autoFocus defaultValue={editSource && editSource !== "new" ? editSource.name : ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              {settings.partner_a_name} (Rp/bln)
              <input name="partner_a_amount" type="number" min={0} defaultValue={editSource && editSource !== "new" ? editSource.partner_a_amount : 0} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              {settings.partner_b_name} (Rp/bln)
              <input name="partner_b_amount" type="number" min={0} defaultValue={editSource && editSource !== "new" ? editSource.partner_b_amount : 0} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <input name="notes" defaultValue={editSource && editSource !== "new" ? editSource.notes : ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditSource(null)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Simpan</button>
          </div>
        </form>
      </Modal>

      <Modal open={editRow !== null} onClose={() => setEditRow(null)} title={editRow ? `Catat Tabungan — ${editRow.month_label} ${editRow.year}` : ""}>
        {editRow ? (
          <form key={editRow.month_index} action={(fd) => run(() => upsertSavingEntry(fd), () => setEditRow(null))} className="space-y-3.5">
            <input type="hidden" name="month_index" value={editRow.month_index} />
            <input type="hidden" name="month_label" value={editRow.month_label} />
            <input type="hidden" name="year" value={editRow.year} />
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Realisasi Setoran (Rp)
              <input name="actual_amount" type="number" min={0} autoFocus defaultValue={editRow.actual} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Catatan
              <input name="notes" defaultValue={editRow.notes} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditRow(null)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)]">Batal</button>
              <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Simpan</button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
