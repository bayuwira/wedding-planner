import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSavingSchedule, daysUntil, summarizeBudget, summarizeGuests } from "./calc.ts";
import type { BudgetItem, Guest } from "./types.ts";

test("summarizeBudget toggles adat paket vs detail without double counting", () => {
  const items: BudgetItem[] = [
    { id: 1, phase: "prewedding", option_group: "all", section: "A", name: "Foto", unit_price: 5_000_000, qty: 2, estimated_amount: 10_000_000, actual_amount: 3_000_000, status: "dp", notes: "", sort_order: 1 },
    { id: 2, phase: "adat", option_group: "paket", section: "Paket", name: "Paket Banten", unit_price: 20_000_000, qty: 1, estimated_amount: 20_000_000, actual_amount: 15_000_000, status: "dp", notes: "", sort_order: 2 },
    { id: 3, phase: "adat", option_group: "detail", section: "Nyedek", name: "Pejati", unit_price: 500_000, qty: 1, estimated_amount: 500_000, actual_amount: 0, status: "belum", notes: "", sort_order: 3 },
    { id: 4, phase: "resepsi", option_group: "all", section: "Venue", name: "Hall", unit_price: 15_000_000, qty: 1, estimated_amount: 15_000_000, actual_amount: 0, status: "belum", notes: "", sort_order: 4 },
  ];

  const paket = summarizeBudget(items, "paket");
  assert.equal(paket.totalEstimated, 45_000_000);
  assert.equal(paket.totalActual, 18_000_000);
  assert.equal(paket.totalRemaining, 27_000_000);
  assert.equal(paket.paidPct, 40);

  const detail = summarizeBudget(items, "detail");
  assert.equal(detail.totalEstimated, 25_500_000);
  assert.equal(detail.totalActual, 3_000_000);
});

test("summarizeGuests sums catering pax only for hadir", () => {
  const guests: Guest[] = [
    { id: 1, name: "A", phone: "", group_name: "Keluarga", address: "", invited: true, rsvp_status: "hadir", pax: 3, notes: "" },
    { id: 2, name: "B", phone: "", group_name: "Teman", address: "", invited: true, rsvp_status: "belum", pax: 2, notes: "" },
    { id: 3, name: "C", phone: "", group_name: "Teman", address: "", invited: false, rsvp_status: "tidak", pax: 4, notes: "" },
  ];
  const s = summarizeGuests(guests);
  assert.equal(s.total, 3);
  assert.equal(s.invited, 2);
  assert.equal(s.confirmed, 1);
  assert.equal(s.cateringPax, 3);
});

test("buildSavingSchedule computes monthly target and cumulative rollover", () => {
  const plan = buildSavingSchedule(100_000_000, 10_000_000, "2026-11", 3, [
    { id: 1, month_index: 1, month_label: "November", year: 2026, actual_amount: 35_000_000, notes: "" },
  ]);
  assert.equal(plan.monthlyTarget, 30_000_000);
  assert.equal(plan.rows[0].month_label, "November");
  assert.equal(plan.rows[1].month_label, "Desember");
  assert.equal(plan.rows[2].month_label, "Januari");
  assert.equal(plan.rows[2].year, 2027);
  assert.equal(plan.totalSaved, 45_000_000);
  assert.equal(plan.progressPct, 45);
});

test("daysUntil counts exact calendar days", () => {
  assert.equal(daysUntil("2027-04-01", new Date(2026, 11, 29)), 93);
});
