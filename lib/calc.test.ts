import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildGuestInviteUrl,
  formatEventDateId,
  formatEventTimeRange,
  formatWaInviteMessage,
  generateInviteCode,
  hasBlockedInviteWord,
  INVITE_CODE_ALPHABET,
  normalizeInviteCode,
  parseEventDateId,
  parseEventTimeRange,
} from "./format.ts";
import {
  buildSavingSchedule,
  daysUntil,
  DEFAULT_PHASES,
  formatRundownForWhatsApp,
  resolveSavingTarget,
  sortRundownItems,
  summarizeBudget,
  summarizeGuests,
  summarizeSavingSources,
} from "./calc.ts";
import type { BudgetItem, BudgetPhaseRecord, Guest, RundownItem, SavingSource } from "./types.ts";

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
  assert.equal(s.pendingPax, 2);
  assert.equal(s.declinedPax, 4);
  assert.equal(s.predictedPax, 5);
  assert.equal(s.totalPax, 9);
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

test("summarizeBudget supports custom phases and zeroes included_in_id items", () => {
  const customPhases: BudgetPhaseRecord[] = [
    ...DEFAULT_PHASES,
    { slug: "bulan-madu", label: "Bulan Madu", color: "#6b4c7a", sort_order: 4 },
  ];
  const items: BudgetItem[] = [
    { id: 10, phase: "resepsi", option_group: "all", section: "Venue", name: "Venue A", unit_price: 30_000_000, qty: 1, estimated_amount: 30_000_000, actual_amount: 10_000_000, status: "dp", notes: "", included_in_id: null, sort_order: 1 },
    { id: 11, phase: "adat", option_group: "paket", section: "Paket", name: "Banten A", unit_price: 5_000_000, qty: 1, estimated_amount: 5_000_000, actual_amount: 5_000_000, status: "lunas", notes: "", included_in_id: 10, sort_order: 2 },
    { id: 12, phase: "bulan-madu", option_group: "all", section: "Tiket", name: "Flight", unit_price: 4_000_000, qty: 2, estimated_amount: 8_000_000, actual_amount: 0, status: "belum", notes: "", included_in_id: null, sort_order: 3 },
  ];

  const summary = summarizeBudget(items, "paket", customPhases);
  assert.equal(summary.totalEstimated, 38_000_000);
  assert.equal(summary.totalActual, 10_000_000);
  assert.equal(summary.totalRemaining, 28_000_000);

  const adatPhase = summary.phases.find((p) => p.phase === "adat");
  assert.equal(adatPhase?.estimated, 0);
  assert.equal(adatPhase?.itemCount, 1);

  const honeymoonPhase = summary.phases.find((p) => p.phase === "bulan-madu");
  assert.equal(honeymoonPhase?.label, "Bulan Madu");
  assert.equal(honeymoonPhase?.estimated, 8_000_000);
});

test("sortRundownItems orders timeline events chronologically and formats WA text", () => {
  const rows: RundownItem[] = [
    { id: 1, event_type: "hari_h", time_slot: "08:00", activity: "Mesegehagung", pic: "Ibu", phone: "08123456789", notes: "", sort_order: 1 },
    { id: 2, event_type: "hari_h", time_slot: "07:15", activity: "Penjemputan", pic: "Rombongan", phone: "", notes: "Bawa rindik", sort_order: 999 },
    { id: 3, event_type: "hari_h", time_slot: "", activity: "Standby", pic: "Koordinator", phone: "", notes: "", sort_order: 2 },
  ];

  const sorted = sortRundownItems(rows, false);
  assert.deepEqual(
    sorted.map((r) => r.id),
    [2, 1, 3]
  );

  const wa = formatRundownForWhatsApp("Hari H", sorted, false);
  assert.match(wa, /\*Hari H\*/);
  assert.match(wa, /\*07:15\* Penjemputan/);
  assert.match(wa, /08123456789/);
});

test("summarizeSavingSources separates monthly recurring and one-time (THR/Bonus) sources", () => {
  const sources: SavingSource[] = [
    { id: 1, name: "Gaji", frequency: "monthly", partner_a_amount: 4_000_000, partner_b_amount: 3_000_000, notes: "", sort_order: 1 },
    { id: 2, name: "THR", frequency: "once", partner_a_amount: 10_000_000, partner_b_amount: 5_000_000, notes: "", sort_order: 2 },
  ];

  const s = summarizeSavingSources(sources, 10);
  assert.equal(s.monthlyA, 4_000_000);
  assert.equal(s.monthlyB, 3_000_000);
  assert.equal(s.monthlyTotal, 7_000_000);
  assert.equal(s.onceA, 10_000_000);
  assert.equal(s.onceB, 5_000_000);
  assert.equal(s.onceTotal, 15_000_000);
  assert.equal(s.projectedTotal, 85_000_000);
});

test("resolveSavingTarget follows budget estimate when sync is enabled", () => {
  assert.equal(resolveSavingTarget(150_000_000, 247_400_000, true, 12), 247_400_000);
  assert.equal(resolveSavingTarget(150_000_000, 0, true, 0), 150_000_000);
  assert.equal(resolveSavingTarget(150_000_000, 0, true, 3), 0);
  assert.equal(resolveSavingTarget(280_000_000, 247_400_000, false, 12), 280_000_000);
});

test("buildSavingSchedule distributes monthly sources and applies one-time THR to Terkumpul or scheduled month", () => {
  const sources: SavingSource[] = [
    { id: 1, name: "Gaji", frequency: "monthly", target_month_index: null, partner_a_amount: 2_000_000, partner_b_amount: 1_000_000, notes: "", sort_order: 1 },
    { id: 2, name: "THR", frequency: "once", target_month_index: null, partner_a_amount: 20_000_000, partner_b_amount: 0, notes: "", sort_order: 2 },
    { id: 3, name: "Bonus", frequency: "once", target_month_index: 2, partner_a_amount: 5_000_000, partner_b_amount: 0, notes: "", sort_order: 3 },
  ];

  // Month 3 has a manual override of 4jt instead of auto 3jt
  const plan = buildSavingSchedule(40_000_000, 0, "2027-01", 3, [
    { id: 1, month_index: 3, month_label: "Maret", year: 2027, actual_amount: 4_000_000, notes: "Manual" },
  ], sources);

  assert.equal(plan.immediateOnceTotal, 20_000_000);
  assert.equal(plan.rows[0].actual, 3_000_000);
  assert.equal(plan.rows[0].isManual, false);
  assert.equal(plan.rows[0].cumulative, 23_000_000);
  assert.equal(plan.rows[1].actual, 8_000_000); // 3jt monthly + 5jt Bonus in month 2
  assert.equal(plan.rows[1].cumulative, 31_000_000);
  assert.equal(plan.rows[2].actual, 4_000_000); // manual override
  assert.equal(plan.rows[2].isManual, true);
  assert.equal(plan.totalSaved, 35_000_000);
});

test("generateInviteCode, buildGuestInviteUrl, and WA template substitution", () => {
  const sample = generateInviteCode();
  assert.equal(sample.length, 6);
  assert.equal(sample, sample.toUpperCase());
  assert.match(sample, /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
  assert.equal(/[01IOL]/.test(sample), false);
  assert.equal(INVITE_CODE_ALPHABET.length, 31);
  assert.equal(generateInviteCode("0o1il-4k9m7p-extra"), "4K9M7P");
  assert.equal(normalizeInviteCode("  4k9m7p "), "4K9M7P");
  assert.equal(hasBlockedInviteWord("ABFUCK"), true);
  assert.equal(hasBlockedInviteWord("4K9M7P"), false);
  assert.equal(
    buildGuestInviteUrl("https://wedding.example.com/", "4K9M7P"),
    "https://wedding.example.com/?to=4K9M7P"
  );
  assert.equal(buildGuestInviteUrl("", "4K9M7P"), "/?to=4K9M7P");
  const msg = formatWaInviteMessage("Halo {nama}, link: {link} ({kode})", {
    name: "Budi",
    coupleName: "Bayu & Kresna",
    weddingDate: "2027-04-01",
    location: "Bali",
    link: "https://wedding.example.com/?to=4K9M7P",
    code: "4K9M7P",
  });
  assert.equal(msg, "Halo Budi, link: https://wedding.example.com/?to=4K9M7P (4K9M7P)");

  assert.equal(formatEventDateId("2027-04-01"), "Kamis, 1 April 2027");
  assert.equal(parseEventDateId("Kamis, 1 April 2027"), "2027-04-01");
  assert.equal(formatEventTimeRange("10:00", "14:00", "WITA"), "10.00 - 14.00 WITA");
  assert.equal(formatEventTimeRange("10:00", "", "WITA"), "10.00 WITA - Selesai");
  assert.deepEqual(parseEventTimeRange("10.00 - 14.00 WITA"), {
    start: "10:00",
    end: "14:00",
    tz: "WITA",
  });
});
