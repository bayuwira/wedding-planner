import Link from "next/link";
import { ArrowRight, CalendarDays, CheckSquare, CreditCard, Users } from "lucide-react";
import { daysUntil, summarizeBudget, summarizeGuests } from "@/lib/calc";
import { getBudgetItems, getChecklist, getGuests, getSettings, getVendorPayments } from "@/lib/db";
import { formatCompactIdr, formatDateId, formatIdr, PHASE_LABELS } from "@/lib/format";

const PHASE_COLORS = {
  prewedding: "var(--phase-prewed)",
  adat: "var(--phase-adat)",
  resepsi: "var(--phase-resepsi)",
} as const;

export default async function DashboardPage() {
  const [settings, budgetItems, payments, guests, checklist] = await Promise.all([
    getSettings(),
    getBudgetItems(),
    getVendorPayments(),
    getGuests(),
    getChecklist(),
  ]);

  const budget = summarizeBudget(budgetItems, settings.adat_option);
  const guestStats = summarizeGuests(guests);
  const doneCount = checklist.filter((c) => c.done).length;
  const checklistPct = checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : 0;
  const vendorTotal = payments.reduce((sum, p) => sum + Number(p.total_amount), 0);
  const vendorPaid = payments.reduce((sum, p) => sum + Number(p.paid_amount), 0);
  const vendorRemaining = Math.max(0, vendorTotal - vendorPaid);
  const countdown = daysUntil(settings.wedding_date);

  return (
    <div className="space-y-6">
      {/* Editorial header strip */}
      <section className="flex flex-col justify-between gap-5 rounded-2xl border border-[var(--border)] bg-[var(--accent)] p-6 text-white sm:flex-row sm:items-end sm:p-7">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/65">
            {settings.location} · Adat Bali
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            {settings.couple_name}
          </h1>
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-white/80">
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formatDateId(settings.wedding_date)}</span>
          </p>
        </div>

        <div className="flex items-baseline gap-2.5 border-t border-white/15 pt-4 sm:flex-col sm:items-end sm:gap-0 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <span className="tabular text-4xl font-semibold leading-none tracking-tight sm:text-5xl">
            {countdown >= 0 ? countdown : 0}
          </span>
          <span className="text-xs font-medium text-white/75">
            {countdown > 0 ? "hari menuju hari H" : countdown === 0 ? "Hari H hari ini" : "hari telah berlalu"}
          </span>
        </div>
      </section>

      {/* Primary KPI row */}
      <section className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Total Estimasi</p>
          <p className="tabular mt-1.5 text-[clamp(1.25rem,2.4vw,1.625rem)] font-semibold tracking-tight text-[var(--ink)]">
            {formatIdr(budget.totalEstimated)}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-faint)]">
            Mode Adat: {settings.adat_option === "paket" ? "Opsi 1 (Paket)" : "Opsi 2 (Detail)"}
          </p>
        </article>
        <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Sudah Dibayar</p>
          <p className="tabular mt-1.5 text-[clamp(1.25rem,2.4vw,1.625rem)] font-semibold tracking-tight text-[var(--ok-ink)]">
            {formatIdr(budget.totalActual)}
          </p>
          <p className="tabular mt-1 text-xs text-[var(--ink-faint)]">{budget.paidPct}% dari estimasi</p>
        </article>
        <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            {budget.overBudget > 0 ? "Melebihi Anggaran" : "Sisa Anggaran"}
          </p>
          <p
            className={`tabular mt-1.5 text-[clamp(1.25rem,2.4vw,1.625rem)] font-semibold tracking-tight ${
              budget.overBudget > 0 ? "text-[var(--danger-ink)]" : "text-[var(--ink)]"
            }`}
          >
            {formatIdr(budget.overBudget > 0 ? budget.overBudget : budget.totalRemaining)}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-faint)]">
            <Link href="/anggaran" className="underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--ink)]">
              Kelola rincian biaya
            </Link>
          </p>
        </article>
      </section>

      {/* Budget breakdown */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Alokasi & Realisasi per Fase</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Perbandingan estimasi dan aktual sesuai opsi prosesi adat yang aktif.
            </p>
          </div>
          <span className="tabular rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)]">
            {budget.paidPct}% dibayar
          </span>
        </div>

        {/* Stacked allocation bar */}
        <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]" aria-hidden="true">
          {budget.phases.map((p) => (
            <div
              key={p.phase}
              style={{
                width: `${p.sharePct}%`,
                backgroundColor: PHASE_COLORS[p.phase],
              }}
            />
          ))}
        </div>

        <div className="mt-5 space-y-4">
          {budget.phases.map((p) => {
            const pct = p.estimated > 0 ? Math.min(100, Math.round((p.actual / p.estimated) * 100)) : 0;
            return (
              <div key={p.phase} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: PHASE_COLORS[p.phase] }}
                      aria-hidden="true"
                    />
                    <span className="font-medium">{PHASE_LABELS[p.phase]}</span>
                    <span className="tabular text-xs text-[var(--ink-faint)]">{p.sharePct}%</span>
                  </div>
                  <div className="tabular text-xs text-[var(--ink-muted)] sm:text-sm">
                    <span className="font-semibold text-[var(--ink)]">{formatCompactIdr(p.actual)}</span>
                    <span className="mx-1 text-[var(--ink-faint)]">/</span>
                    <span>{formatCompactIdr(p.estimated)}</span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: PHASE_COLORS[p.phase],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Operational quick cards */}
      <section className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/pembayaran"
          className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--border-strong)]"
        >
          <div className="flex items-center justify-between text-[var(--ink-muted)]">
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-medium text-[var(--ink-muted)]">Sisa Tagihan Vendor</p>
          <p className="tabular mt-0.5 text-lg font-semibold tracking-tight">{formatCompactIdr(vendorRemaining)}</p>
          <p className="tabular mt-1 text-xs text-[var(--ink-faint)]">{payments.length} vendor dicatat</p>
        </Link>

        <Link
          href="/tamu"
          className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--border-strong)]"
        >
          <div className="flex items-center justify-between text-[var(--ink-muted)]">
            <Users className="h-4 w-4" aria-hidden="true" />
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-medium text-[var(--ink-muted)]">Porsi Catering (Hadir)</p>
          <p className="tabular mt-0.5 text-lg font-semibold tracking-tight">{guestStats.cateringPax} pax</p>
          <p className="tabular mt-1 text-xs text-[var(--ink-faint)]">
            {guestStats.confirmed} dari {guestStats.total} undangan konfirmasi
          </p>
        </Link>

        <Link
          href="/checklist"
          className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--border-strong)]"
        >
          <div className="flex items-center justify-between text-[var(--ink-muted)]">
            <CheckSquare className="h-4 w-4" aria-hidden="true" />
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-medium text-[var(--ink-muted)]">Progres Checklist</p>
          <p className="tabular mt-0.5 text-lg font-semibold tracking-tight">{checklistPct}% selesai</p>
          <p className="tabular mt-1 text-xs text-[var(--ink-faint)]">
            {doneCount} dari {checklist.length} tugas
          </p>
        </Link>
      </section>
    </div>
  );
}
