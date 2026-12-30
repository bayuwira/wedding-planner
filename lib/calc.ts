import type { AdatOption, BudgetItem, BudgetPhase, BudgetPhaseRecord, Guest, RundownItem, RundownTabRecord, SavingEntry, SavingSource } from "./types.ts";

export interface PhaseSummary {
  phase: BudgetPhase;
  label: string;
  color: string;
  estimated: number;
  actual: number;
  remaining: number;
  sharePct: number;
  itemCount: number;
}

export const DEFAULT_PHASES: BudgetPhaseRecord[] = [
  { slug: "prewedding", label: "Prewedding", color: "#9a5b3c", sort_order: 1 },
  { slug: "adat", label: "Prosesi Adat", color: "#9c7624", sort_order: 2 },
  { slug: "resepsi", label: "Resepsi & Pesta", color: "#243b32", sort_order: 3 },
];

export function activeBudgetItems(items: BudgetItem[], adatOption: AdatOption): BudgetItem[] {
  return items.filter(
    (item) => item.phase !== "adat" || item.option_group === "all" || item.option_group === adatOption
  );
}

export function summarizeBudget(
  items: BudgetItem[],
  adatOption: AdatOption,
  phaseConfigs: BudgetPhaseRecord[] = DEFAULT_PHASES
) {
  const active = activeBudgetItems(items, adatOption);
  const configMap = new Map<string, BudgetPhaseRecord>();
  for (const p of phaseConfigs) configMap.set(p.slug, p);

  const byPhase = new Map<string, { estimated: number; actual: number; count: number }>();
  for (const p of phaseConfigs) {
    byPhase.set(p.slug, { estimated: 0, actual: 0, count: 0 });
  }

  let totalEstimated = 0;
  let totalActual = 0;

  for (const item of active) {
    const isIncluded = item.included_in_id != null;
    const est = isIncluded ? 0 : Number(item.estimated_amount ?? item.unit_price * item.qty);
    const act = isIncluded ? 0 : Number(item.actual_amount ?? 0);
    let bucket = byPhase.get(item.phase);
    if (!bucket) {
      bucket = { estimated: 0, actual: 0, count: 0 };
      byPhase.set(item.phase, bucket);
    }
    bucket.estimated += est;
    bucket.actual += act;
    bucket.count += 1;
    totalEstimated += est;
    totalActual += act;
  }

  const phases: PhaseSummary[] = Array.from(byPhase.entries()).map(([slug, b]) => {
    const cfg = configMap.get(slug);
    return {
      phase: slug,
      label: cfg?.label ?? slug,
      color: cfg?.color ?? "#243b32",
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
  let pendingPax = 0;
  let declinedPax = 0;

  for (const g of guests) {
    const pax = Number(g.pax) || 0;
    if (g.invited) invited += 1;
    if (g.rsvp_status === "hadir") {
      confirmed += 1;
      cateringPax += pax;
    } else if (g.rsvp_status === "tidak") {
      declined += 1;
      declinedPax += pax;
    } else {
      pending += 1;
      pendingPax += pax;
    }
  }

  return {
    total: guests.length,
    invited,
    confirmed,
    declined,
    pending,
    cateringPax,
    pendingPax,
    declinedPax,
    predictedPax: cateringPax + pendingPax,
    totalPax: cateringPax + pendingPax + declinedPax,
  };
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
  entries: SavingEntry[],
  sources: SavingSource[] = []
) {
  const safeDuration = Math.max(1, Math.min(60, durationMonths || 12));
  const remainingGoal = Math.max(0, target - initial);
  const monthlyTarget = Math.ceil(remainingGoal / safeDuration);

  const [yStr, mStr] = startMonth.split("-");
  const startYear = Number(yStr) || 2026;
  const startM = Math.max(1, Math.min(12, Number(mStr) || 1)) - 1;
  const entryMap = new Map(entries.map((e) => [e.month_index, e]));

  let monthlySourceTotal = 0;
  let immediateOnceTotal = 0;
  const immediateOnceLabels: string[] = [];
  const onceByMonth = new Map<number, { amount: number; labels: string[] }>();

  for (const s of sources) {
    const amount = (Number(s.partner_a_amount) || 0) + (Number(s.partner_b_amount) || 0);
    if (s.frequency === "once") {
      const mIdx = s.target_month_index ?? null;
      if (mIdx !== null && mIdx >= 1 && mIdx <= safeDuration) {
        const cur = onceByMonth.get(mIdx) ?? { amount: 0, labels: [] };
        cur.amount += amount;
        if (amount > 0) cur.labels.push(s.name);
        onceByMonth.set(mIdx, cur);
      } else {
        immediateOnceTotal += amount;
        if (amount > 0) immediateOnceLabels.push(s.name);
      }
    } else {
      monthlySourceTotal += amount;
    }
  }

  let cumulative = initial + immediateOnceTotal;
  let totalFromMonths = 0;
  let manualTotal = 0;
  let predictedTotal = immediateOnceTotal;
  const rows = [];

  for (let i = 1; i <= safeDuration; i += 1) {
    const absMonth = startM + (i - 1);
    const year = startYear + Math.floor(absMonth / 12);
    const monthLabel = MONTH_NAMES[absMonth % 12];
    const saved = entryMap.get(i);
    const isManual = saved !== undefined;
    const onceInfo = onceByMonth.get(i);
    const onceAmount = onceInfo?.amount ?? 0;
    const predicted = monthlySourceTotal + onceAmount;
    const actual = isManual ? Number(saved.actual_amount ?? 0) : predicted;

    cumulative += actual;
    totalFromMonths += actual;
    if (isManual) {
      manualTotal += actual;
    } else {
      predictedTotal += actual;
    }

    rows.push({
      month_index: i,
      month_label: monthLabel,
      year,
      target: monthlyTarget,
      actual,
      predicted,
      isManual,
      onceAmount,
      onceLabels: onceInfo?.labels ?? [],
      diff: actual - monthlyTarget,
      cumulative,
      progressPct: target > 0 ? Math.min(100, Math.round((cumulative / target) * 1000) / 10) : 0,
      notes: saved?.notes ?? "",
    });
  }

  const totalSaved = initial + immediateOnceTotal + totalFromMonths;

  return {
    remainingGoal,
    monthlyTarget,
    monthlySourceTotal,
    immediateOnceTotal,
    immediateOnceLabels,
    manualTotal,
    predictedTotal,
    totalSaved,
    progressPct: target > 0 ? Math.min(100, Math.round((totalSaved / target) * 1000) / 10) : 0,
    rows,
  };
}

export function resolveSavingTarget(
  savingTarget: number,
  budgetEstimated: number,
  syncBudget = true,
  budgetItemCount?: number
): number {
  if (!syncBudget) return Math.max(0, Number(savingTarget) || 0);
  if (budgetEstimated > 0 || (budgetItemCount !== undefined && budgetItemCount > 0)) {
    return Math.max(0, Math.round(budgetEstimated));
  }
  return Math.max(0, Number(savingTarget) || 0);
}

export function summarizeSavingSources(sources: SavingSource[], durationMonths = 12) {
  const safeDuration = Math.max(1, Math.min(60, durationMonths || 12));
  let monthlyA = 0;
  let monthlyB = 0;
  let onceA = 0;
  let onceB = 0;

  for (const s of sources) {
    const a = Number(s.partner_a_amount) || 0;
    const b = Number(s.partner_b_amount) || 0;
    if (s.frequency === "once") {
      onceA += a;
      onceB += b;
    } else {
      monthlyA += a;
      monthlyB += b;
    }
  }

  const monthlyTotal = monthlyA + monthlyB;
  const onceTotal = onceA + onceB;
  const projectedTotal = monthlyTotal * safeDuration + onceTotal;

  return {
    monthlyA,
    monthlyB,
    monthlyTotal,
    onceA,
    onceB,
    onceTotal,
    projectedTotal,
  };
}

export const DEFAULT_RUNDOWN_TABS: RundownTabRecord[] = [
  { slug: "ngidih", label: "Ngidih / Melamar", is_pic: false, sort_order: 1 },
  { slug: "hari_h", label: "Hari H", is_pic: false, sort_order: 2 },
  { slug: "pic", label: "PIC Tugas", is_pic: true, sort_order: 3 },
];

export function parseTimeMinutes(slot: string): number | null {
  const match = slot.trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function sortRundownItems(items: RundownItem[], isPicTab: boolean): RundownItem[] {
  return [...items].sort((a, b) => {
    if (!isPicTab) {
      const ta = parseTimeMinutes(a.time_slot);
      const tb = parseTimeMinutes(b.time_slot);
      if (ta !== null && tb !== null && ta !== tb) return ta - tb;
      if (ta !== null && tb === null) return -1;
      if (ta === null && tb !== null) return 1;
    }
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.id - b.id;
  });
}

export function formatRundownForWhatsApp(tabLabel: string, items: RundownItem[], isPicTab: boolean): string {
  const header = `*${tabLabel}*`;
  if (items.length === 0) return `${header}\n(Belum ada daftar)`;
  const lines = items.map((r) => {
    if (isPicTab) {
      const pic = r.pic ? `*${r.pic}*` : "*PIC*";
      const phone = r.phone ? ` (${r.phone})` : "";
      const note = r.notes ? ` — ${r.notes}` : "";
      return `• ${pic}${phone}: ${r.activity}${note}`;
    }
    const time = r.time_slot ? `*${r.time_slot}* ` : "";
    const pic = r.pic ? ` — _PIC: ${r.pic}${r.phone ? ` (${r.phone})` : ""}_` : "";
    const note = r.notes ? ` (${r.notes})` : "";
    return `• ${time}${r.activity}${pic}${note}`;
  });
  return `${header}\n\n${lines.join("\n")}`;
}

export function daysUntil(dateIso: string, today = new Date()): number {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return 0;
  const targetUtc = Date.UTC(y, m - 1, d);
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}
