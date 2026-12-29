"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  History,
  Link2,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { deleteVendorPayment, markVendorPaymentPaid, recordVendorPayment, saveVendorPayment } from "@/lib/actions";
import { activeBudgetItems, summarizeBudget } from "@/lib/calc";
import { formatCompactIdr, formatDateId, formatDateTimeId, formatIdr } from "@/lib/format";
import type {
  AdatOption,
  BudgetCategoryRecord,
  BudgetItem,
  BudgetPhaseRecord,
  PaymentHistoryRecord,
  PaymentStatus,
  VendorPayment,
} from "@/lib/types";
import { CategoryPicker } from "./CategoryPicker";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { ModeToggle } from "./ModeToggle";
import { RupiahInput } from "./RupiahInput";
import { PaymentBadge } from "./StatusBadge";

function PaymentForm({
  editing,
  prefillBudgetItem,
  budgetItems,
  usedBudgetItemIds,
  phaseLabelMap,
  isPending,
  onSubmit,
  onCancel,
}: {
  editing: VendorPayment | null;
  prefillBudgetItem: BudgetItem | null;
  budgetItems: BudgetItem[];
  usedBudgetItemIds: Set<number>;
  phaseLabelMap: Map<string, string>;
  isPending: boolean;
  onSubmit: (formData: FormData) => void;
  onCancel: () => void;
}) {
  const [vendorName, setVendorName] = useState(
    editing?.vendor_name ?? prefillBudgetItem?.name ?? ""
  );
  const [category, setCategory] = useState(
    editing?.category ?? prefillBudgetItem?.section ?? ""
  );
  const [totalAmount, setTotalAmount] = useState<number>(
    editing?.total_amount ?? Number(prefillBudgetItem?.estimated_amount ?? 0)
  );
  const [paidAmount, setPaidAmount] = useState<number>(
    editing?.paid_amount ?? Number(prefillBudgetItem?.actual_amount ?? 0)
  );
  const [budgetItemId, setBudgetItemId] = useState<string>(
    editing?.budget_item_id != null
      ? String(editing.budget_item_id)
      : prefillBudgetItem
        ? String(prefillBudgetItem.id)
        : ""
  );

  const remainingPreview = Math.max(0, totalAmount - paidAmount);

  const groupedBudgetItems = useMemo(() => {
    const groups = new Map<string, BudgetItem[]>();
    for (const item of budgetItems) {
      if (item.included_in_id != null) continue;
      const alreadyLinkedElsewhere =
        usedBudgetItemIds.has(item.id) && editing?.budget_item_id !== item.id;
      if (alreadyLinkedElsewhere) continue;
      const pLabel = phaseLabelMap.get(item.phase) ?? item.phase;
      const key = `${pLabel} · ${item.section}`;
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [budgetItems, usedBudgetItemIds, editing?.budget_item_id, phaseLabelMap]);

  const handleBudgetItemSelect = (nextVal: string) => {
    setBudgetItemId(nextVal);
    if (!nextVal) return;
    const picked = budgetItems.find((b) => String(b.id) === nextVal);
    if (!picked) return;
    if (!vendorName.trim()) setVendorName(picked.name);
    if (!category.trim()) setCategory(picked.section);
    if (totalAmount === 0) setTotalAmount(Number(picked.estimated_amount ?? 0));
  };

  return (
    <form action={onSubmit} className="space-y-3.5">
      {editing ? <input type="hidden" name="id" value={editing.id} /> : null}

      <label className="block text-xs font-medium text-[var(--ink-muted)]">
        Hubungkan ke Item Anggaran (opsional)
        <select
          name="budget_item_id"
          value={budgetItemId}
          onChange={(e) => handleBudgetItemSelect(e.target.value)}
          className="field-input mt-1"
        >
          <option value="">— Tidak terhubung —</option>
          {groupedBudgetItems.map(([groupLabel, groupItems]) => (
            <optgroup key={groupLabel} label={groupLabel}>
              {groupItems.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({formatIdr(b.estimated_amount)})
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span className="mt-1 block text-[11px] font-normal text-[var(--ink-faint)]">
          Jika terhubung, pembayaran di sini otomatis memperbarui status & aktual item di halaman Anggaran.
        </span>
      </label>

      <label className="block text-xs font-medium text-[var(--ink-muted)]">
        Nama Vendor / Item
        <input
          name="vendor_name"
          required
          autoFocus
          value={vendorName}
          onChange={(e) => setVendorName(e.target.value)}
          className="field-input mt-1"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-[var(--ink-muted)]">
          Kategori
          <input
            name="category"
            placeholder="Foto, Dekor, Catering…"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="field-input mt-1"
          />
        </label>
        <label className="block text-xs font-medium text-[var(--ink-muted)]">
          Status
          <select
            name="status"
            defaultValue={editing?.status ?? (prefillBudgetItem ? "dp" : "belum")}
            className="field-input mt-1"
          >
            <option value="belum">Belum</option>
            <option value="dp">DP</option>
            <option value="lunas">Lunas</option>
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-[var(--ink-muted)]">
          Total Harga
          <RupiahInput name="total_amount" value={totalAmount} onValueChange={setTotalAmount} />
        </label>
        <label className="block text-xs font-medium text-[var(--ink-muted)]">
          Sudah Dibayar
          <RupiahInput name="paid_amount" value={paidAmount} onValueChange={setPaidAmount} />
        </label>
      </div>
      <div className="flex items-center justify-between rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2 text-xs">
        <span className="text-[var(--ink-muted)]">Sisa Tagihan</span>
        <span className="tabular font-semibold text-[var(--ink)]">{formatIdr(remainingPreview)}</span>
      </div>
      <label className="block text-xs font-medium text-[var(--ink-muted)]">
        Tenggat Pelunasan
        <input name="deadline" type="date" defaultValue={editing?.deadline ?? ""} className="field-input mt-1" />
      </label>
      <label className="block text-xs font-medium text-[var(--ink-muted)]">
        Catatan / No. Rekening
        <textarea name="account_note" rows={2} defaultValue={editing?.account_note ?? ""} className="field-input mt-1" />
      </label>
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
        >
          {isPending ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
    </form>
  );
}

export function PaymentsClient({
  payments,
  budgetItems = [],
  budgetPhases = [],
  budgetCategories = [],
  adatOption = "paket",
  history = [],
}: {
  payments: VendorPayment[];
  budgetItems?: BudgetItem[];
  budgetPhases?: BudgetPhaseRecord[];
  budgetCategories?: BudgetCategoryRecord[];
  adatOption?: AdatOption;
  history?: PaymentHistoryRecord[];
}) {
  const [phaseFilter, setPhaseFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [showUnlinkedBudget, setShowUnlinkedBudget] = useState(false);

  const [editing, setEditing] = useState<VendorPayment | null>(null);
  const [creating, setCreating] = useState(false);
  const [prefillItem, setPrefillItem] = useState<BudgetItem | null>(null);
  const [historyPayment, setHistoryPayment] = useState<VendorPayment | null>(null);
  const [deleting, setDeleting] = useState<VendorPayment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const budgetItemById = useMemo(
    () => new Map(budgetItems.map((b) => [b.id, b])),
    [budgetItems]
  );

  const paymentById = useMemo(
    () => new Map(payments.map((p) => [p.id, p])),
    [payments]
  );

  const phaseLabelMap = useMemo(
    () => new Map(budgetPhases.map((p) => [p.slug, p.label])),
    [budgetPhases]
  );

  const categoryToPhaseMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of budgetCategories) map.set(c.name, c.phase);
    for (const b of budgetItems) {
      if (!map.has(b.section)) map.set(b.section, b.phase);
    }
    return map;
  }, [budgetCategories, budgetItems]);

  const budgetSummary = useMemo(
    () => summarizeBudget(budgetItems, adatOption, budgetPhases),
    [budgetItems, adatOption, budgetPhases]
  );

  // Combine Anggaran estimations with any standalone vendor_payments (not linked to a budget item)
  const combinedStats = useMemo(() => {
    let unlinkedTotal = 0;
    let unlinkedPaid = 0;
    let lunas = 0;
    let dp = 0;
    let belum = 0;

    for (const p of payments) {
      if (p.budget_item_id == null) {
        unlinkedTotal += Number(p.total_amount);
        unlinkedPaid += Number(p.paid_amount);
      }
      if (p.status === "lunas") lunas += 1;
      else if (p.status === "dp") dp += 1;
      else belum += 1;
    }

    const total = budgetSummary.totalEstimated + unlinkedTotal;
    const paid = budgetSummary.totalActual + unlinkedPaid;
    const remaining = Math.max(0, total - paid);
    const paidPct = total > 0 ? Math.min(100, Math.round((paid / total) * 1000) / 10) : 0;

    return {
      total,
      paid,
      remaining,
      paidPct,
      budgetTotal: budgetSummary.totalEstimated,
      unlinkedTotal,
      lunas,
      dp,
      belum,
    };
  }, [payments, budgetSummary]);

  const usedBudgetItemIds = useMemo(() => {
    const set = new Set<number>();
    for (const p of payments) {
      if (p.budget_item_id != null) set.add(p.budget_item_id);
    }
    return set;
  }, [payments]);

  const historyByPaymentId = useMemo(() => {
    const map = new Map<number, PaymentHistoryRecord[]>();
    for (const h of history) {
      const list = map.get(h.vendor_payment_id) ?? [];
      list.push(h);
      map.set(h.vendor_payment_id, list);
    }
    return map;
  }, [history]);

  // Available categories for the Category filter dropdown (scoped to selected Section if any)
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const c of budgetCategories) {
      if (phaseFilter === "all" || c.phase === phaseFilter) set.add(c.name);
    }
    for (const b of activeBudgetItems(budgetItems, adatOption)) {
      if (phaseFilter === "all" || b.phase === phaseFilter) set.add(b.section);
    }
    for (const p of payments) {
      if (!p.category) continue;
      const linked = p.budget_item_id != null ? budgetItemById.get(p.budget_item_id) : undefined;
      const pPhase = linked?.phase ?? categoryToPhaseMap.get(p.category) ?? "unlinked";
      if (phaseFilter === "all" || pPhase === phaseFilter) set.add(p.category);
    }
    return Array.from(set);
  }, [budgetCategories, budgetItems, adatOption, payments, budgetItemById, categoryToPhaseMap, phaseFilter]);

  const resolvePaymentPhase = (p: VendorPayment): string => {
    if (p.budget_item_id != null) {
      const item = budgetItemById.get(p.budget_item_id);
      if (item) return item.phase;
    }
    if (p.category && categoryToPhaseMap.has(p.category)) {
      return categoryToPhaseMap.get(p.category)!;
    }
    return "other";
  };

  const resolvePaymentCategory = (p: VendorPayment): string => {
    if (p.budget_item_id != null) {
      const item = budgetItemById.get(p.budget_item_id);
      if (item) return item.section;
    }
    return p.category || "";
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (phaseFilter !== "all" && resolvePaymentPhase(p) !== phaseFilter) return false;
      if (categoryFilter !== "all" && resolvePaymentCategory(p) !== categoryFilter) return false;
      if (q && !`${p.vendor_name} ${p.category} ${p.account_note}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [payments, statusFilter, phaseFilter, categoryFilter, query, budgetItemById, categoryToPhaseMap]);

  const unlinkedActiveBudget = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeBudgetItems(budgetItems, adatOption).filter((item) => {
      if (item.included_in_id != null) return false;
      if (usedBudgetItemIds.has(item.id)) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (phaseFilter !== "all" && item.phase !== phaseFilter) return false;
      if (categoryFilter !== "all" && item.section !== categoryFilter) return false;
      if (q && !`${item.name} ${item.section} ${item.notes}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [budgetItems, adatOption, usedBudgetItemIds, statusFilter, phaseFilter, categoryFilter, query]);

  const hasFilters = phaseFilter !== "all" || categoryFilter !== "all" || statusFilter !== "all" || query.trim() !== "";

  const activeHistoryRows = useMemo(() => {
    if (!historyPayment) return [];
    return historyByPaymentId.get(historyPayment.id) ?? [];
  }, [historyPayment, historyByPaymentId]);

  const latestHistoryPayment = historyPayment ? (paymentById.get(historyPayment.id) ?? historyPayment) : null;

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveVendorPayment(formData);
        setCreating(false);
        setEditing(null);
        setPrefillItem(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan pembayaran.");
      }
    });
  };

  const handleRecordInstallment = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await recordVendorPayment(formData);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal mencatat pembayaran.");
      }
    });
  };

  const handleMarkPaid = (p: VendorPayment) => {
    setError(null);
    startTransition(async () => {
      try {
        await markVendorPaymentPaid(p.id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menandai lunas.");
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!deleting) return;
    const target = deleting;
    setError(null);
    startTransition(async () => {
      try {
        await deleteVendorPayment(target.id);
        setDeleting(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus data.");
      }
    });
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Pembayaran Vendor</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Total Kontrak terhubung ke seluruh estimasi Anggaran — pantau DP, cicilan, dan kategori yang sudah dibayar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPrefillItem(null);
            setCreating(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Vendor
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      {/* KPI Cards linked to Anggaran total estimation */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Total Kontrak & Anggaran</p>
          <p className="tabular mt-1 whitespace-nowrap text-base font-semibold">{formatIdr(combinedStats.total)}</p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-faint)]">
            Anggaran {formatCompactIdr(combinedStats.budgetTotal)}
            {combinedStats.unlinkedTotal > 0 ? ` + Lainnya ${formatCompactIdr(combinedStats.unlinkedTotal)}` : ""}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Sudah Dibayar</p>
          <p className="tabular mt-1 whitespace-nowrap text-base font-semibold text-[var(--ok-ink)]">{formatIdr(combinedStats.paid)}</p>
          <p className="tabular mt-0.5 text-[11px] text-[var(--ink-faint)]">{combinedStats.paidPct}% dari total</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Sisa Tagihan</p>
          <p className="tabular mt-1 whitespace-nowrap text-base font-semibold text-[var(--danger-ink)]">{formatIdr(combinedStats.remaining)}</p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-faint)]">
            Termasuk item Anggaran belum dibayar
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Vendor Tercatat</p>
          <p className="tabular mt-1 text-sm font-semibold text-[var(--ink)]">
            {combinedStats.lunas} lunas · {combinedStats.dp} DP · {combinedStats.belum} belum
          </p>
          <p className="tabular mt-0.5 text-[11px] text-[var(--ink-faint)]">
            +{unlinkedActiveBudget.length} item Anggaran belum dicatat
          </p>
        </div>
      </div>

      {/* Section tabs + Category & Status filters (like /anggaran) */}
      <div className="space-y-3">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
          <button
            type="button"
            onClick={() => {
              setPhaseFilter("all");
              setCategoryFilter("all");
            }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              phaseFilter === "all"
                ? "bg-[var(--accent)] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            Semua Section
          </button>
          {budgetPhases.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => {
                setPhaseFilter(p.slug);
                setCategoryFilter("all");
              }}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                phaseFilter === p.slug
                  ? "bg-[var(--accent)] text-white"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ModeToggle
            label="Filter"
            checked={showFilters}
            onChange={setShowFilters}
            activeDot={categoryFilter !== "all" || statusFilter !== "all" || query.trim() !== ""}
            icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
          />
        </div>

        {showFilters ? (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {([
                ["all", `Semua (${payments.length})`],
                ["belum", `Belum (${combinedStats.belum})`],
                ["dp", `DP (${combinedStats.dp})`],
                ["lunas", `Lunas (${combinedStats.lunas})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    statusFilter === key
                      ? "bg-[var(--accent)] text-white"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <CategoryPicker
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={availableCategories}
                allLabel="Semua kategori"
                title="Pilih Kategori Pembayaran"
                ariaLabel="Filter kategori"
              />
              <div className="relative sm:w-48">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari vendor…"
                  suppressHydrationWarning
                  className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Main vendor payments table */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {payments.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
            Belum ada catatan pembayaran vendor. Klik <strong>Tambah Vendor</strong>, tandai DP/Lunas di{" "}
            <Link href="/anggaran" className="font-medium text-[var(--accent)] underline">
              Anggaran
            </Link>
            , atau pilih item Anggaran di bawah.
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
            <p>Tidak ada catatan pembayaran yang cocok dengan filter ini.</p>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setPhaseFilter("all");
                  setCategoryFilter("all");
                  setStatusFilter("all");
                  setQuery("");
                }}
                className="mt-3 rounded-xl border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
              >
                Reset filter
              </button>
            ) : null}
          </div>
        ) : (
          <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Daftar pembayaran vendor">
            <table className="ledger-table stackable">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Kategori</th>
                  <th className="text-right">Kontrak</th>
                  <th className="text-right">Dibayar</th>
                  <th className="text-right">Sisa</th>
                  <th>Jatuh Tempo</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const overdue = p.status !== "lunas" && p.deadline !== null && p.deadline < todayIso;
                  const linkedItem = p.budget_item_id != null ? budgetItemById.get(p.budget_item_id) : undefined;
                  const pHistory = historyByPaymentId.get(p.id) ?? [];

                  return (
                    <tr key={p.id}>
                      <td data-primary="true">
                        <div className="font-medium">{p.vendor_name}</div>
                        {linkedItem ? (
                          <Link
                            href="/anggaran"
                            className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:underline"
                          >
                            <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {phaseLabelMap.get(linkedItem.phase) ?? linkedItem.phase} · {linkedItem.name}
                            </span>
                          </Link>
                        ) : null}
                        {p.account_note ? <div className="text-xs font-normal text-[var(--ink-faint)]">{p.account_note}</div> : null}
                      </td>
                      <td data-label="Kategori" className="text-[var(--ink-muted)]">{p.category || "—"}</td>
                      <td data-label="Kontrak" className="tabular text-right">{formatIdr(p.total_amount)}</td>
                      <td data-label="Dibayar" className="tabular text-right text-[var(--ok-ink)]">{formatIdr(p.paid_amount)}</td>
                      <td data-label="Sisa" className="tabular text-right font-medium">{formatIdr(p.remaining_amount)}</td>
                      <td data-label="Jatuh Tempo" className={overdue ? "font-medium text-[var(--danger-ink)]" : "text-[var(--ink-muted)]"}>
                        {formatDateId(p.deadline, true)}
                        {overdue ? " · Terlewat" : ""}
                      </td>
                      <td data-label="Status"><PaymentBadge status={p.status} /></td>
                      <td data-actions="true" className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setHistoryPayment(p)}
                            aria-label={`Riwayat & bayar ${p.vendor_name}`}
                            title="Riwayat & catat pembayaran"
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                          >
                            {p.status !== "lunas" ? (
                              <Banknote className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                            ) : (
                              <History className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                            )}
                            <span>{p.status !== "lunas" ? "Bayar" : "Riwayat"}</span>
                            {pHistory.length > 0 ? (
                              <span className="tabular rounded-full bg-[var(--surface-subtle)] px-1.5 text-[10px] text-[var(--ink-muted)]">
                                {pHistory.length}
                              </span>
                            ) : null}
                          </button>
                          {p.status !== "lunas" ? (
                            <button
                              type="button"
                              aria-label={`Tandai lunas ${p.vendor_name}`}
                              title="Tandai lunas penuh"
                              disabled={isPending}
                              onClick={() => handleMarkPaid(p)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ok-ink)] transition-colors hover:bg-[var(--ok-bg)]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            aria-label={`Ubah ${p.vendor_name}`}
                            onClick={() => setEditing(p)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${p.vendor_name}`}
                            disabled={isPending}
                            onClick={() => setDeleting(p)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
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

      {/* Unpaid Anggaran items quick-pay list */}
      {unlinkedActiveBudget.length > 0 ? (
        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <button
            type="button"
            aria-expanded={showUnlinkedBudget}
            onClick={() => setShowUnlinkedBudget((v) => !v)}
            className={`flex w-full items-center justify-between gap-3 bg-[var(--surface-subtle)]/60 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)] ${
              showUnlinkedBudget ? "border-b border-[var(--border)]" : ""
            }`}
          >
            <div className="flex items-center gap-2">
              {showUnlinkedBudget ? (
                <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
              )}
              <div>
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  Item Anggaran Belum Tercatat Pembayaran ({unlinkedActiveBudget.length})
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Klik untuk mencatat DP atau pelunasan langsung dari item Anggaran.
                </p>
              </div>
            </div>
            <span className="tabular shrink-0 text-xs font-semibold text-[var(--ink)]">
              {formatCompactIdr(unlinkedActiveBudget.reduce((s, b) => s + Number(b.estimated_amount ?? 0), 0))}
            </span>
          </button>

          {showUnlinkedBudget ? (
            <ul className="divide-y divide-[var(--border)]">
              {unlinkedActiveBudget.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-[#faf9f7]">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--ink)]">{b.name}</p>
                    <p className="text-xs text-[var(--ink-faint)]">
                      {phaseLabelMap.get(b.phase) ?? b.phase} · {b.section}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular text-xs font-semibold text-[var(--ink)] sm:text-sm">
                      {formatIdr(b.estimated_amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPrefillItem(b);
                        setCreating(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white"
                    >
                      <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                      Catat Bayar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {/* Recent payment history across all vendors */}
      {history.length > 0 ? (
        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Riwayat Pembayaran Terbaru</h2>
            </div>
            <span className="tabular text-xs text-[var(--ink-faint)]">{history.length} transaksi</span>
          </div>
          <ul className="divide-y divide-[var(--border)]">
            {history.slice(0, 8).map((h) => {
              const vp = paymentById.get(h.vendor_payment_id);
              return (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[var(--ink)]">{vp?.vendor_name ?? "Vendor"}</span>
                      <PaymentBadge status={h.status_after} />
                      <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                        {h.source === "anggaran" ? "Dari Anggaran" : "Dari Pembayaran"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ink-faint)]">
                      {formatDateTimeId(h.paid_at)}
                      {h.notes ? ` · ${h.notes}` : ""}
                    </p>
                  </div>
                  <span className="tabular font-semibold text-[var(--ok-ink)]">
                    {h.amount > 0 ? `+ ${formatIdr(h.amount)}` : "Status diperbarui"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Add / Edit Vendor Payment */}
      <Modal
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setEditing(null);
          setPrefillItem(null);
        }}
        title={editing ? "Ubah Pembayaran Vendor" : "Tambah Pembayaran Vendor"}
      >
        <PaymentForm
          key={editing?.id ?? (prefillItem ? `prefill-${prefillItem.id}` : creating ? "new" : "closed")}
          editing={editing}
          prefillBudgetItem={prefillItem}
          budgetItems={budgetItems}
          usedBudgetItemIds={usedBudgetItemIds}
          phaseLabelMap={phaseLabelMap}
          isPending={isPending}
          onSubmit={handleSubmit}
          onCancel={() => {
            setCreating(false);
            setEditing(null);
            setPrefillItem(null);
          }}
        />
      </Modal>

      {/* Payment History & Record Installment Modal */}
      <Modal
        open={latestHistoryPayment !== null}
        onClose={() => setHistoryPayment(null)}
        title={latestHistoryPayment ? `Riwayat — ${latestHistoryPayment.vendor_name}` : "Riwayat Pembayaran"}
      >
        {latestHistoryPayment ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--surface-subtle)] p-3 text-xs">
              <div>
                <p className="text-[var(--ink-muted)]">Kontrak</p>
                <p className="tabular mt-0.5 font-semibold">{formatIdr(latestHistoryPayment.total_amount)}</p>
              </div>
              <div>
                <p className="text-[var(--ink-muted)]">Dibayar</p>
                <p className="tabular mt-0.5 font-semibold text-[var(--ok-ink)]">
                  {formatIdr(latestHistoryPayment.paid_amount)}
                </p>
              </div>
              <div>
                <p className="text-[var(--ink-muted)]">Sisa</p>
                <p className="tabular mt-0.5 font-semibold text-[var(--danger-ink)]">
                  {formatIdr(latestHistoryPayment.remaining_amount)}
                </p>
              </div>
            </div>

            <form
              key={`${latestHistoryPayment.id}-${latestHistoryPayment.paid_amount}`}
              action={handleRecordInstallment}
              className="space-y-3 rounded-xl border border-[var(--border)] p-3.5"
            >
              <input type="hidden" name="vendor_payment_id" value={latestHistoryPayment.id} />
              <p className="text-xs font-semibold text-[var(--ink)]">Catat Pembayaran / Cicilan Baru</p>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Nominal Dibayar
                <RupiahInput
                  name="amount"
                  defaultValue={latestHistoryPayment.remaining_amount > 0 ? latestHistoryPayment.remaining_amount : 0}
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Catatan (opsional)
                <input name="notes" placeholder="Misal: DP tahap 1 via transfer BCA" className="field-input mt-1" />
              </label>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  {isPending ? "Menyimpan…" : "Simpan Pembayaran"}
                </button>
              </div>
            </form>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--ink-faint)]">
                Riwayat Transaksi ({activeHistoryRows.length})
              </h3>
              {activeHistoryRows.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--ink-muted)]">
                  Belum ada riwayat transaksi untuk vendor ini.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                  {activeHistoryRows.map((h) => (
                    <li key={h.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <PaymentBadge status={h.status_after} />
                          <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--ink-muted)]">
                            {h.source === "anggaran" ? "Dari Anggaran" : "Dari Pembayaran"}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--ink-faint)]">
                          {formatDateTimeId(h.paid_at)}
                          {h.notes ? ` · ${h.notes}` : ""}
                        </p>
                      </div>
                      <span className="tabular shrink-0 font-semibold text-[var(--ok-ink)]">
                        {h.amount > 0 ? `+ ${formatIdr(h.amount)}` : "Status diubah"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Hapus Pembayaran Vendor"
        message={deleting ? `Yakin ingin menghapus catatan pembayaran "${deleting.vendor_name}"?` : ""}
        pending={isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
