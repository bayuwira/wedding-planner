"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { deleteBudgetItem, saveBudgetItem, setAdatOption } from "@/lib/actions";
import { summarizeBudget } from "@/lib/calc";
import { formatIdr, PHASE_LABELS } from "@/lib/format";
import type { AdatOption, BudgetItem, BudgetPhase, PaymentStatus } from "@/lib/types";
import { Modal } from "./Modal";
import { PaymentBadge } from "./StatusBadge";

const PHASE_TABS: Array<{ key: BudgetPhase | "all"; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "prewedding", label: "Prewedding" },
  { key: "adat", label: "Prosesi Adat" },
  { key: "resepsi", label: "Resepsi & Pesta" },
];

export function BudgetClient({
  items,
  adatOption,
}: {
  items: BudgetItem[];
  adatOption: AdatOption;
}) {
  const [phase, setPhase] = useState<BudgetPhase | "all">("all");
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<BudgetItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const summary = useMemo(() => summarizeBudget(items, adatOption), [items, adatOption]);

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = new Map<string, { phase: BudgetPhase; section: string; items: BudgetItem[]; est: number; act: number }>();

    for (const item of items) {
      if (item.phase === "adat" && item.option_group !== "all" && item.option_group !== adatOption) continue;
      if (phase !== "all" && item.phase !== phase) continue;
      if (statusFilter !== "all" && item.status !== statusFilter) continue;
      if (q && !`${item.name} ${item.section} ${item.notes}`.toLowerCase().includes(q)) continue;

      const key = `${item.phase}::${item.section}`;
      let g = groups.get(key);
      if (!g) {
        g = { phase: item.phase, section: item.section, items: [], est: 0, act: 0 };
        groups.set(key, g);
      }
      g.items.push(item);
      g.est += Number(item.estimated_amount ?? item.unit_price * item.qty);
      g.act += Number(item.actual_amount ?? 0);
    }

    return Array.from(groups.values());
  }, [items, adatOption, phase, statusFilter, query]);

  const handleToggleAdat = (opt: AdatOption) => {
    if (opt === adatOption) return;
    setError(null);
    startTransition(async () => {
      try {
        await setAdatOption(opt);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal mengganti opsi adat.");
      }
    });
  };

  const handleDelete = (item: BudgetItem) => {
    if (!confirm(`Hapus "${item.name}"?`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteBudgetItem(item.id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus item.");
      }
    });
  };

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveBudgetItem(formData);
        setCreating(false);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan item.");
      }
    });
  };

  const modalOpen = creating || editing !== null;

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Anggaran Detail</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Template dari workbook Anda — tambah, ubah, atau hapus item kapan saja.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Item
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      {/* Summary strip + Adat option switcher */}
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="min-w-0">
            <p className="text-xs text-[var(--ink-muted)]">Estimasi</p>
            <p className="tabular mt-0.5 truncate text-sm font-semibold sm:text-base">{formatIdr(summary.totalEstimated)}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[var(--ink-muted)]">Aktual</p>
            <p className="tabular mt-0.5 truncate text-sm font-semibold text-[var(--ok-ink)] sm:text-base">{formatIdr(summary.totalActual)}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[var(--ink-muted)]">Sisa</p>
            <p className="tabular mt-0.5 truncate text-sm font-semibold sm:text-base">{formatIdr(summary.totalRemaining)}</p>
          </div>
        </div>

        <div className="flex flex-col justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <span className="mb-1.5 px-1 text-[11px] font-medium text-[var(--ink-faint)]">Mode Prosesi Adat</span>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-subtle)] p-1">
            {(["paket", "detail"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={isPending}
                onClick={() => handleToggleAdat(opt)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  adatOption === opt ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs" : "text-[var(--ink-muted)]"
                }`}
              >
                {opt === "paket" ? "Opsi 1 · Paket" : "Opsi 2 · Detail"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {PHASE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setPhase(t.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                phase === t.key
                  ? "bg-[var(--accent)] text-white"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari item…"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            aria-label="Filter status pembayaran"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PaymentStatus | "all")}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
          >
            <option value="all">Semua status</option>
            <option value="belum">Belum</option>
            <option value="dp">DP</option>
            <option value="lunas">Lunas</option>
          </select>
        </div>
      </div>

      {/* Grouped sections */}
      {sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--ink-muted)]">
          Tidak ada item yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((group) => (
            <section key={`${group.phase}-${group.section}`} className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-subtle)]/60 px-4 py-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-faint)]">
                    {PHASE_LABELS[group.phase]}
                  </span>
                  <h2 className="truncate text-sm font-semibold">{group.section}</h2>
                </div>
                <div className="tabular text-xs text-[var(--ink-muted)]">
                  <span className="font-semibold text-[var(--ink)]">{formatIdr(group.act)}</span>
                  <span className="mx-1">/</span>
                  <span>{formatIdr(group.est)}</span>
                </div>
              </div>

              <div className="ledger-scroll" tabIndex={0} role="region" aria-label={group.section}>
                <table className="ledger-table stackable">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="text-right">Harga</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Estimasi</th>
                      <th className="text-right">Aktual</th>
                      <th>Status</th>
                      <th className="text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((item) => (
                      <tr key={item.id}>
                        <td data-primary="true">
                          <div className="font-medium text-[var(--ink)]">{item.name}</div>
                          {item.notes ? <div className="text-xs font-normal text-[var(--ink-faint)]">{item.notes}</div> : null}
                        </td>
                        <td data-label="Harga" className="tabular text-right text-[var(--ink-muted)]">
                          {formatIdr(item.unit_price)}
                        </td>
                        <td data-label="Qty" className="tabular text-right text-[var(--ink-muted)]">
                          {item.qty}
                        </td>
                        <td data-label="Estimasi" className="tabular text-right font-medium">
                          {formatIdr(item.estimated_amount)}
                        </td>
                        <td data-label="Aktual" className="tabular text-right font-medium text-[var(--ok-ink)]">
                          {formatIdr(item.actual_amount)}
                        </td>
                        <td data-label="Status">
                          <PaymentBadge status={item.status} />
                        </td>
                        <td data-actions="true" className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Ubah ${item.name}`}
                              onClick={() => setEditing(item)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus ${item.name}`}
                              disabled={isPending}
                              onClick={() => handleDelete(item)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Add / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        title={editing ? "Ubah Item Anggaran" : "Tambah Item Anggaran"}
      >
        <form
          key={editing?.id ?? "new"}
          action={handleSubmit}
          className="space-y-3.5"
        >
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <input
            type="hidden"
            name="option_group"
            value={editing?.option_group ?? (phase === "adat" ? adatOption : "all")}
          />

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Fase
              <select
                name="phase"
                defaultValue={editing?.phase ?? (phase === "all" ? "resepsi" : phase)}
                className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
              >
                <option value="prewedding">Prewedding</option>
                <option value="adat">Prosesi Adat</option>
                <option value="resepsi">Resepsi & Pesta</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Status
              <select
                name="status"
                defaultValue={editing?.status ?? "belum"}
                className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
              >
                <option value="belum">Belum</option>
                <option value="dp">DP</option>
                <option value="lunas">Lunas</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Kategori / Sub-bagian
            <input
              name="section"
              required
              defaultValue={editing?.section ?? "Umum"}
              className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
            />
          </label>

          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Item
            <input
              name="name"
              required
              autoFocus
              defaultValue={editing?.name ?? ""}
              className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Harga Satuan (Rp)
              <input
                name="unit_price"
                type="number"
                min={0}
                defaultValue={editing?.unit_price ?? 0}
                className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Qty
              <input
                name="qty"
                type="number"
                min={1}
                defaultValue={editing?.qty ?? 1}
                className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Aktual Dibayar (Rp)
            <input
              name="actual_amount"
              type="number"
              min={0}
              defaultValue={editing?.actual_amount ?? 0}
              className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
            />
          </label>

          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <textarea
              name="notes"
              rows={2}
              defaultValue={editing?.notes ?? ""}
              className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditing(null);
              }}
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
      </Modal>
    </div>
  );
}
