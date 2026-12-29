"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { deleteSavingEntry, deleteSavingSource, saveSavingSource, updateSavingGoal, upsertSavingEntry } from "@/lib/actions";
import { buildSavingSchedule, resolveSavingTarget, summarizeSavingSources } from "@/lib/calc";
import { formatIdr } from "@/lib/format";
import type { SavingEntry, SavingFrequency, SavingSource, Settings } from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { RupiahInput } from "./RupiahInput";

export function SavingClient({
  settings,
  sources,
  entries,
  budgetEstimated = 0,
  budgetItemCount,
}: {
  settings: Settings;
  sources: SavingSource[];
  entries: SavingEntry[];
  budgetEstimated?: number;
  budgetItemCount?: number;
}) {
  const isAutoSynced = settings.saving_sync_budget ?? true;
  const effectiveTarget = resolveSavingTarget(
    Number(settings.saving_target),
    budgetEstimated,
    isAutoSynced,
    budgetItemCount
  );

  const [editGoal, setEditGoal] = useState(false);
  const [syncBudgetInput, setSyncBudgetInput] = useState<boolean>(isAutoSynced);
  const [goalTargetInput, setGoalTargetInput] = useState<number>(effectiveTarget);
  const [editSource, setEditSource] = useState<SavingSource | "new" | null>(null);
  const [sourceFreq, setSourceFreq] = useState<SavingFrequency>("monthly");
  const [sourceTargetMonth, setSourceTargetMonth] = useState<string>("");
  const [deletingSource, setDeletingSource] = useState<SavingSource | null>(null);
  const [editRow, setEditRow] = useState<{ month_index: number; month_label: string; year: number; actual: number; isManual: boolean; notes: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const plan = useMemo(
    () =>
      buildSavingSchedule(
        effectiveTarget,
        Number(settings.saving_initial),
        settings.saving_start_month,
        settings.saving_duration_months,
        entries,
        sources
      ),
    [effectiveTarget, settings.saving_initial, settings.saving_start_month, settings.saving_duration_months, entries, sources]
  );

  const safeDuration = Math.max(1, Math.min(60, settings.saving_duration_months || 12));

  const sourceSummary = useMemo(
    () => summarizeSavingSources(sources, safeDuration),
    [sources, safeDuration]
  );

  const netMonthlyTarget =
    sourceSummary.onceTotal > 0
      ? Math.ceil(Math.max(0, effectiveTarget - Number(settings.saving_initial) - sourceSummary.onceTotal) / safeDuration)
      : plan.monthlyTarget;

  const plannedTotalWithInitial = Number(settings.saving_initial) + sourceSummary.projectedTotal;

  const monthLabelByIndex = useMemo(
    () => new Map(plan.rows.map((r) => [r.month_index, `${r.month_label} ${r.year}`])),
    [plan.rows]
  );

  const openSourceModal = (target: SavingSource | "new") => {
    setSourceFreq(target === "new" ? "monthly" : target.frequency === "once" ? "once" : "monthly");
    setSourceTargetMonth(
      target !== "new" && target.frequency === "once" && target.target_month_index != null
        ? String(target.target_month_index)
        : ""
    );
    setEditSource(target);
  };

  const budgetDiff = effectiveTarget - budgetEstimated;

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

  const quickMatchTarget = (r: { month_index: number; month_label: string; year: number; target: number; notes: string }) => {
    const fd = new FormData();
    fd.set("month_index", String(r.month_index));
    fd.set("month_label", r.month_label);
    fd.set("year", String(r.year));
    fd.set("actual_amount", String(r.target));
    fd.set("notes", r.notes || "Setoran sesuai target");
    run(() => upsertSavingEntry(fd));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Tabungan Pernikahan</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Hitung target bulanan, bandingkan dengan estimasi Anggaran, dan catat setoran tiap bulan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSyncBudgetInput(isAutoSynced);
            setGoalTargetInput(effectiveTarget);
            setEditGoal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-sm font-medium transition-colors hover:bg-[var(--surface-subtle)]"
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
          <p className="tabular mt-1 whitespace-nowrap text-[clamp(0.8125rem,3.6vw,1rem)] font-semibold">{formatIdr(effectiveTarget)}</p>
          {isAutoSynced && (budgetEstimated > 0 || (budgetItemCount !== undefined && budgetItemCount > 0)) ? (
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ok-ink)]">
              <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Otomatis ikut Anggaran</span>
            </p>
          ) : budgetEstimated > 0 ? (
            <p className={`tabular mt-0.5 text-[11px] ${budgetDiff < 0 ? "text-[var(--warn-ink)]" : "text-[var(--ink-faint)]"}`}>
              {budgetDiff === 0
                ? "Sesuai Anggaran"
                : budgetDiff < 0
                  ? `Kurang ${formatIdr(Math.abs(budgetDiff))} vs Anggaran`
                  : `+${formatIdr(budgetDiff)} buffer`}
            </p>
          ) : null}
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Terkumpul</p>
          <p className="tabular mt-1 whitespace-nowrap text-[clamp(0.8125rem,3.6vw,1rem)] font-semibold text-[var(--ok-ink)]">{formatIdr(plan.totalSaved)}</p>
          <p className="tabular text-[11px] text-[var(--ink-faint)]">{plan.progressPct}% tercapai</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Target / Bulan</p>
          <p className="tabular mt-1 whitespace-nowrap text-[clamp(0.8125rem,3.6vw,1rem)] font-semibold">{formatIdr(plan.monthlyTarget)}</p>
          <p className="tabular text-[11px] text-[var(--ink-faint)]">
            {sourceSummary.onceTotal > 0
              ? `${safeDuration} bln · Setelah 1x: ${formatIdr(netMonthlyTarget)}/bln`
              : `${settings.saving_duration_months} bulan`}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Rencana Setor / Bln</p>
          <p className={`tabular mt-1 whitespace-nowrap text-[clamp(0.8125rem,3.6vw,1rem)] font-semibold ${sourceSummary.monthlyTotal >= netMonthlyTarget ? "text-[var(--ok-ink)]" : "text-[var(--warn-ink)]"}`}>
            {formatIdr(sourceSummary.monthlyTotal)}
          </p>
          <p className="tabular text-[11px] text-[var(--ink-faint)]">
            {sourceSummary.onceTotal > 0
              ? `+${formatIdr(sourceSummary.onceTotal)} dana 1x · ${sourceSummary.monthlyTotal >= netMonthlyTarget ? "Cukup" : "Kurang"}`
              : sourceSummary.monthlyTotal >= plan.monthlyTarget
                ? "Mencukupi target"
                : "Kurang dari target"}
          </p>
        </div>
      </div>

      {/* Overall progress bar + Anggaran benchmark */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-[var(--ink)]">
            Progres menuju target {formatIdr(effectiveTarget)}
          </p>
          <span className="tabular text-sm font-semibold text-[var(--accent)]">{plan.progressPct}%</span>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${plan.progressPct}%` }} />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-faint)]">
          <span className="tabular">
            Dana awal {formatIdr(settings.saving_initial)}
            {plan.immediateOnceTotal > 0 ? ` · Dana 1x masuk ${formatIdr(plan.immediateOnceTotal)}` : ""}
            {plan.manualTotal > 0 ? ` · Manual ${formatIdr(plan.manualTotal)}` : ""}
            {" · "}Sisa kebutuhan {formatIdr(Math.max(0, effectiveTarget - plan.totalSaved))}
          </span>
          {budgetEstimated > 0 ? (
            <Link href="/anggaran" className="font-medium text-[var(--ink-muted)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--ink)]">
              Estimasi Anggaran: {formatIdr(budgetEstimated)}
            </Link>
          ) : null}
        </div>
      </div>

      {/* Sources with Partner A vs Partner B split (monthly & one-time) */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Sumber Dana</h2>
            <div className="mt-0.5 space-y-0.5 text-xs text-[var(--ink-muted)]">
              <p className="tabular">
                Bulanan: {settings.partner_a_name} <strong className="text-[var(--ink)]">{formatIdr(sourceSummary.monthlyA)}</strong> ·{" "}
                {settings.partner_b_name} <strong className="text-[var(--ink)]">{formatIdr(sourceSummary.monthlyB)}</strong>
                <span className="text-[var(--ink-faint)]"> ({formatIdr(sourceSummary.monthlyTotal)}/bln)</span>
              </p>
              {sourceSummary.onceTotal > 0 ? (
                <p className="tabular">
                  Sekali (1x): {settings.partner_a_name} <strong className="text-[var(--ink)]">{formatIdr(sourceSummary.onceA)}</strong> ·{" "}
                  {settings.partner_b_name} <strong className="text-[var(--ink)]">{formatIdr(sourceSummary.onceB)}</strong>
                  <span className="text-[var(--ink-faint)]"> (Total {formatIdr(sourceSummary.onceTotal)})</span>
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => openSourceModal("new")}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Sumber
          </button>
        </div>
        {sources.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
            Belum ada sumber dana. Klik <strong>+ Sumber</strong> untuk menambah alokasi bulanan atau dana sekali masuk (THR / Bonus) dari {settings.partner_a_name} atau {settings.partner_b_name}.
          </div>
        ) : (
          <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Sumber dana tabungan">
            <table className="ledger-table stackable">
              <thead>
                <tr>
                  <th>Sumber</th>
                  <th className="text-right">{settings.partner_a_name}</th>
                  <th className="text-right">{settings.partner_b_name}</th>
                  <th className="text-right">Jumlah</th>
                  <th className="w-24 pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => {
                  const isOnce = s.frequency === "once";
                  const scheduledLabel = isOnce && s.target_month_index != null ? monthLabelByIndex.get(s.target_month_index) : undefined;
                  return (
                    <tr key={s.id}>
                      <td data-primary="true">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium">{s.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isOnce
                                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                                : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                            }`}
                          >
                            {isOnce ? (scheduledLabel ? `Sekali · ${scheduledLabel}` : "Sekali (1x) · Langsung") : "Bulanan"}
                          </span>
                        </div>
                        {s.notes ? <div className="mt-0.5 text-xs font-normal text-[var(--ink-faint)]">{s.notes}</div> : null}
                      </td>
                      <td data-label={settings.partner_a_name} className="tabular whitespace-nowrap text-right">{formatIdr(s.partner_a_amount)}</td>
                      <td data-label={settings.partner_b_name} className="tabular whitespace-nowrap text-right">{formatIdr(s.partner_b_amount)}</td>
                      <td data-label="Jumlah" className="tabular whitespace-nowrap text-right font-semibold">
                        <span className="inline-flex items-baseline justify-end gap-1">
                          <span>{formatIdr(Number(s.partner_a_amount) + Number(s.partner_b_amount))}</span>
                          <span className="text-[11px] font-normal text-[var(--ink-faint)]">
                            {isOnce ? "(1x)" : "/bln"}
                          </span>
                        </span>
                      </td>
                      <td data-actions="true" className="pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button type="button" aria-label={`Ubah ${s.name}`} onClick={() => openSourceModal(s)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] md:h-8 md:w-8"><Pencil className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" /></button>
                          <button type="button" aria-label={`Hapus ${s.name}`} disabled={isPending} onClick={() => setDeletingSource(s)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] md:h-8 md:w-8"><Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Monthly tracking */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-sm font-semibold">Realisasi &amp; Prediksi Bulanan</h2>
          {(plan.monthlySourceTotal > 0 || plan.immediateOnceTotal > 0 || sourceSummary.onceTotal > 0) ? (
            <p className="tabular mt-0.5 text-xs text-[var(--ink-muted)]">
              Otomatis terisi dari Sumber Dana
              {plan.monthlySourceTotal > 0 ? ` (${formatIdr(plan.monthlySourceTotal)}/bln)` : ""}
              {plan.immediateOnceTotal > 0 ? ` · Dana 1x langsung masuk Terkumpul: ${formatIdr(plan.immediateOnceTotal)}` : ""}
              {" "}jika bulan belum dicatat manual.
            </p>
          ) : null}
        </div>
        <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Realisasi tabungan bulanan">
          <table className="ledger-table stackable">
            <thead>
              <tr>
                <th>Bulan</th>
                <th className="text-right">Target</th>
                <th className="text-right">Realisasi</th>
                <th className="text-right">Selisih</th>
                <th className="text-right">Kumulatif</th>
                <th className="text-right">Progres</th>
                <th className="pr-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {plan.rows.map((r) => {
                const metTarget = r.actual > 0 && r.actual >= r.target;
                return (
                  <tr key={r.month_index}>
                    <td data-primary="true" className="font-medium">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="whitespace-nowrap">{r.month_label} {r.year}</span>
                        {r.isManual ? (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${metTarget ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]" : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]"}`}>
                            {metTarget ? "Tercapai" : "Tercatat"}
                          </span>
                        ) : r.actual > 0 ? (
                          <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                            Prediksi Sumber
                          </span>
                        ) : null}
                      </div>
                      {r.onceAmount > 0 ? (
                        <div className="tabular mt-0.5 text-[11px] font-normal text-[var(--accent)]">
                          Termasuk {r.onceLabels.join(", ")} (+{formatIdr(r.onceAmount)})
                        </div>
                      ) : null}
                      {r.notes ? <div className="mt-0.5 text-xs font-normal text-[var(--ink-faint)]">{r.notes}</div> : null}
                    </td>
                    <td data-label="Target" className="tabular whitespace-nowrap text-right text-[var(--ink-muted)]">{formatIdr(r.target)}</td>
                    <td data-label="Realisasi" className="tabular whitespace-nowrap text-right font-medium text-[var(--ok-ink)]">{formatIdr(r.actual)}</td>
                    <td
                      data-label="Selisih"
                      className={`tabular whitespace-nowrap text-right text-xs font-semibold ${
                        r.actual === 0
                          ? "text-[var(--ink-faint)]"
                          : r.diff >= 0
                            ? "text-[var(--ok-ink)]"
                            : "text-[var(--warn-ink)]"
                      }`}
                    >
                      {r.actual === 0 ? "—" : `${r.diff >= 0 ? "+" : "-"}${formatIdr(Math.abs(r.diff))}`}
                    </td>
                    <td data-label="Kumulatif" className="tabular whitespace-nowrap text-right">{formatIdr(r.cumulative)}</td>
                    <td data-label="Progres" className="tabular whitespace-nowrap text-right text-[var(--ink-muted)]">{r.progressPct}%</td>
                    <td data-actions="true" className="pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!r.isManual && r.actual < r.target && r.target > 0 ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => quickMatchTarget(r)}
                            title={`Catat cepat ${formatIdr(r.target)}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sesuai Target</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setEditRow(r)}
                          className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          {r.isManual ? "Ubah" : "Catat"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={editGoal} onClose={() => setEditGoal(false)} title="Ubah Target Tabungan">
        <form action={(fd) => run(() => updateSavingGoal(fd), () => setEditGoal(false))} className="space-y-3.5">
          <input type="hidden" name="saving_sync_budget" value={syncBudgetInput ? "true" : "false"} />
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 px-3 py-2.5">
            <input
              type="checkbox"
              checked={syncBudgetInput}
              onChange={(e) => {
                const next = e.target.checked;
                setSyncBudgetInput(next);
                if (next && budgetEstimated > 0) setGoalTargetInput(budgetEstimated);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            <span className="text-xs leading-relaxed">
              <strong className="block font-semibold text-[var(--ink)]">Otomatis ikuti Estimasi Anggaran</strong>
              <span className="text-[var(--ink-muted)]">
                Target Dana selalu mengikuti total estimasi di /anggaran ({formatIdr(budgetEstimated)}).
              </span>
            </span>
          </label>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-[var(--ink-muted)]">
                Target Dana Pernikahan
              </label>
              {!syncBudgetInput && budgetEstimated > 0 ? (
                <button
                  type="button"
                  onClick={() => setGoalTargetInput(budgetEstimated)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Samakan Anggaran ({formatIdr(budgetEstimated)})
                </button>
              ) : null}
            </div>
            {syncBudgetInput ? (
              <>
                <input type="hidden" name="saving_target" value={budgetEstimated > 0 || (budgetItemCount !== undefined && budgetItemCount > 0) ? budgetEstimated : goalTargetInput} />
                <div className="field-input tabular mt-1 bg-[var(--surface-subtle)]/70 font-semibold text-[var(--ink-muted)]">
                  {formatIdr(budgetEstimated > 0 || (budgetItemCount !== undefined && budgetItemCount > 0) ? budgetEstimated : goalTargetInput)}
                </div>
              </>
            ) : (
              <RupiahInput
                name="saving_target"
                value={goalTargetInput}
                onValueChange={setGoalTargetInput}
              />
            )}
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Dana Awal Sudah Ada
            <RupiahInput name="saving_initial" defaultValue={settings.saving_initial} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Bulan Mulai
              <input name="saving_start_month" type="month" defaultValue={settings.saving_start_month} className="field-input mt-1" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Durasi (bulan)
              <input name="saving_duration_months" type="number" min={1} max={60} defaultValue={settings.saving_duration_months} className="field-input tabular mt-1" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditGoal(false)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={editSource !== null} onClose={() => setEditSource(null)} title={editSource === "new" ? "Tambah Sumber Dana" : "Ubah Sumber Dana"}>
        <form key={editSource === "new" ? "new" : editSource?.id} action={(fd) => run(() => saveSavingSource(fd), () => setEditSource(null))} className="space-y-3.5">
          {editSource && editSource !== "new" ? <input type="hidden" name="id" value={editSource.id} /> : null}
          <input type="hidden" name="frequency" value={sourceFreq} />
          <div>
            <span className="block text-xs font-medium text-[var(--ink-muted)]">Tipe Sumber Dana</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipe sumber dana">
              <button
                type="button"
                role="radio"
                aria-checked={sourceFreq === "monthly"}
                onClick={() => setSourceFreq("monthly")}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  sourceFreq === "monthly"
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                }`}
              >
                <span className="block text-xs font-semibold">Bulanan</span>
                <span className="block text-[11px] opacity-80">Rutin tiap bulan (gaji, sisihan)</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={sourceFreq === "once"}
                onClick={() => setSourceFreq("once")}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  sourceFreq === "once"
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                }`}
              >
                <span className="block text-xs font-semibold">Sekali (1x)</span>
                <span className="block text-[11px] opacity-80">THR, bonus, atau dana 1x</span>
              </button>
            </div>
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Sumber
            <input
              name="name"
              required
              autoFocus
              placeholder="Misal: Gaji Bulanan, THR, Bonus…"
              defaultValue={editSource && editSource !== "new" ? editSource.name : ""}
              className="field-input mt-1"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              {settings.partner_a_name} ({sourceFreq === "once" ? "1x" : "/bln"})
              <RupiahInput name="partner_a_amount" defaultValue={editSource && editSource !== "new" ? editSource.partner_a_amount : 0} />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              {settings.partner_b_name} ({sourceFreq === "once" ? "1x" : "/bln"})
              <RupiahInput name="partner_b_amount" defaultValue={editSource && editSource !== "new" ? editSource.partner_b_amount : 0} />
            </label>
          </div>
          {sourceFreq === "once" ? (
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Masuk di Bulan
              <select
                name="target_month_index"
                value={sourceTargetMonth}
                onChange={(e) => setSourceTargetMonth(e.target.value)}
                className="field-input mt-1"
              >
                <option value="">Langsung masuk ke Terkumpul (sudah ada / kapan saja)</option>
                {plan.rows.map((r) => (
                  <option key={r.month_index} value={String(r.month_index)}>
                    {r.month_label} {r.year} (Bulan ke-{r.month_index})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <input name="notes" defaultValue={editSource && editSource !== "new" ? editSource.notes : ""} className="field-input mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditSource(null)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan"}
            </button>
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
              Realisasi Setoran
              <RupiahInput name="actual_amount" autoFocus defaultValue={editRow.actual} />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Catatan
              <input name="notes" defaultValue={editRow.notes} className="field-input mt-1" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {editRow.isManual ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => run(() => deleteSavingEntry(editRow.month_index), () => setEditRow(null))}
                  className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                >
                  Pakai Prediksi Sumber
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditRow(null)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">Batal</button>
                <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
                  {isPending ? "Menyimpan…" : "Simpan"}
                </button>
              </div>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deletingSource !== null}
        title="Hapus Sumber Dana"
        message={deletingSource ? `Yakin ingin menghapus sumber dana "${deletingSource.name}"?` : ""}
        pending={isPending}
        onConfirm={() => deletingSource && run(() => deleteSavingSource(deletingSource.id), () => setDeletingSource(null))}
        onClose={() => setDeletingSource(null)}
      />
    </div>
  );
}
