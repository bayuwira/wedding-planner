import type { AdatOption, BudgetItem, BudgetPhase, Guest, SavingEntry } from "./types.ts";

export interface PhaseSummary {
  phase: BudgetPhase;
  estimated: number;
  actual: number;
  remaining: number;
  sharePct: number;
  itemCount: number;
}

export function activeBudgetItems(items: BudgetItem[], adatOption: AdatOption): BudgetItem[] {
  return items.filter(
    (item) => item.phase !== "adat" || item.option_group === "all" || item.option_group === adatOption
  );
}

export function summarizeBudget(items: BudgetItem[], adatOption: AdatOption) {
  const active = activeBudgetItems(items, adatOption);
  const byPhase = new Map<BudgetPhase, { estimated: number; actual: number; count: number }>([
    ["prewedding", { estimated: 0, actual: 0, count: 0 }],
    ["adat", { estimated: 0, actual: 0, count: 0 }],
    ["resepsi", { estimated: 0, actual: 0, count: 0 }],
  ]);

  let totalEstimated = 0;
  let totalActual = 0;

  for (const item of active) {
    const est = Number(item.estimated_amount ?? item.unit_price * item.qty);
    const act = Number(item.actual_amount ?? 0);
    const bucket = byPhase.get(item.phase)!;
    bucket.estimated += est;
    bucket.actual += act;
    bucket.count += 1;
    totalEstimated += est;
    totalActual += act;
  }

  const phases: PhaseSummary[] = (["prewedding", "adat", "resepsi"] as const).map((phase) => {
    const b = byPhase.get(phase)!;
    return {
      phase,
      estimated: b.estimated,
      actual: b.actual,
      remaining: Math.max(0, b.estimated - b.actual),
      sharePct: totalEstimated > 0 ? Math.round((b.estimated / totalEstimated) * 1000) / 10 : 0,
      itemCount: b.count,
    };
  });

  return {
    totalEstimated,
    totalActual,
    totalRemaining: Math.max(0, totalEstimated - totalActual),
    overBudget: Math.max(0, totalActual - totalEstimated),
    paidPct: totalEstimated > 0 ? Math.min(100, Math.round((totalActual / totalEstimated) * 1000) / 10) : 0,
    phases,
  };
}

export function summarizeGuests(guests: Guest[]) {
  let invited = 0;
  let confirmed = 0;
  let declined = 0;
  let pending = 0;
  let cateringPax = 0;

  for (const g of guests) {
    if (g.invited) invited += 1;
    if (g.rsvp_status === "hadir") {
      confirmed += 1;
      cateringPax += g.pax;
    } else if (g.rsvp_status === "tidak") {
      declined += 1;
    } else {
      pending += 1;
    }
  }

  return { total: guests.length, invited, confirmed, declined, pending, cateringPax };
}

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function buildSavingSchedule(
  target: number,
  initial: number,
  startMonth: string,
  durationMonths: number,
  entries: SavingEntry[]
) {
  const safeDuration = Math.max(1, Math.min(60, durationMonths || 12));
  const remainingGoal = Math.max(0, target - initial);
  const monthlyTarget = Math.ceil(remainingGoal / safeDuration);

  const [yStr, mStr] = startMonth.split("-");
  const startYear = Number(yStr) || 2026;
  const startM = Math.max(1, Math.min(12, Number(mStr) || 1)) - 1;
  const entryMap = new Map(entries.map((e) => [e.month_index, e]));

  let cumulative = initial;
  let totalSavedEntries = 0;
  const rows = [];

  for (let i = 1; i <= safeDuration; i += 1) {
    const absMonth = startM + (i - 1);
    const year = startYear + Math.floor(absMonth / 12);
    const monthLabel = MONTH_NAMES[absMonth % 12];
    const saved = entryMap.get(i);
    const actual = Number(saved?.actual_amount ?? 0);
    cumulative += actual;
    totalSavedEntries += actual;
    rows.push({
      month_index: i,
      month_label: monthLabel,
      year,
      target: monthlyTarget,
      actual,
      diff: actual - monthlyTarget,
      cumulative,
      progressPct: target > 0 ? Math.min(100, Math.round((cumulative / target) * 1000) / 10) : 0,
      notes: saved?.notes ?? "",
    });
  }

  return {
    remainingGoal,
    monthlyTarget,
    totalSaved: initial + totalSavedEntries,
    progressPct: target > 0 ? Math.min(100, Math.round(((initial + totalSavedEntries) / target) * 1000) / 10) : 0,
    rows,
  };
}

export function daysUntil(dateIso: string, today = new Date()): number {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return 0;
  const targetUtc = Date.UTC(y, m - 1, d);
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}
