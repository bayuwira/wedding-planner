"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { deleteVendorPayment, saveVendorPayment } from "@/lib/actions";
import { formatDateId, formatIdr } from "@/lib/format";
import type { VendorPayment } from "@/lib/types";
import { Modal } from "./Modal";
import { PaymentBadge } from "./StatusBadge";

export function PaymentsClient({ payments }: { payments: VendorPayment[] }) {
  const [editing, setEditing] = useState<VendorPayment | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const stats = useMemo(() => {
    let total = 0;
    let paid = 0;
    let lunas = 0;
    let dp = 0;
    let belum = 0;
    for (const p of payments) {
      total += Number(p.total_amount);
      paid += Number(p.paid_amount);
      if (p.status === "lunas") lunas += 1;
      else if (p.status === "dp") dp += 1;
      else belum += 1;
    }
    return { total, paid, remaining: Math.max(0, total - paid), lunas, dp, belum };
  }, [payments]);

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveVendorPayment(formData);
        setCreating(false);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan pembayaran.");
      }
    });
  };

  const handleDelete = (p: VendorPayment) => {
    if (!confirm(`Hapus pembayaran "${p.vendor_name}"?`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteVendorPayment(p.id);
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
            Pantau kontrak, DP, sisa bayar, dan tenggat pelunasan setiap vendor.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Total Kontrak</p>
          <p className="tabular mt-1 text-base font-semibold">{formatIdr(stats.total)}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Sudah Dibayar</p>
          <p className="tabular mt-1 text-base font-semibold text-[var(--ok-ink)]">{formatIdr(stats.paid)}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Sisa Tagihan</p>
          <p className="tabular mt-1 text-base font-semibold text-[var(--danger-ink)]">{formatIdr(stats.remaining)}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Ringkasan Status</p>
          <p className="tabular mt-1 text-xs font-medium text-[var(--ink)]">
            {stats.lunas} lunas · {stats.dp} DP · {stats.belum} belum
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {payments.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
            Belum ada catatan pembayaran vendor. Klik <strong>Tambah Vendor</strong> untuk mulai mencatat DP atau pelunasan.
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
                {payments.map((p) => {
                  const overdue = p.status !== "lunas" && p.deadline !== null && p.deadline < todayIso;
                  return (
                    <tr key={p.id}>
                      <td data-primary="true">
                        <div className="font-medium">{p.vendor_name}</div>
                        {p.account_note ? <div className="text-xs font-normal text-[var(--ink-faint)]">{p.account_note}</div> : null}
                      </td>
                      <td data-label="Kategori" className="text-[var(--ink-muted)]">{p.category || "—"}</td>
                      <td data-label="Kontrak" className="tabular text-right">{formatIdr(p.total_amount)}</td>
                      <td data-label="Dibayar" className="tabular text-right text-[var(--ok-ink)]">{formatIdr(p.paid_amount)}</td>
                      <td data-label="Sisa" className="tabular text-right font-medium">{formatIdr(p.remaining_amount)}</td>
                      <td data-label="Jatuh Tempo" className={overdue ? "font-medium text-[var(--danger-ink)]" : "text-[var(--ink-muted)]"}>
                        {formatDateId(p.deadline, true)}
                      </td>
                      <td data-label="Status"><PaymentBadge status={p.status} /></td>
                      <td data-actions="true" className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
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
                            onClick={() => handleDelete(p)}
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

      <Modal
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        title={editing ? "Ubah Pembayaran Vendor" : "Tambah Pembayaran Vendor"}
      >
        <form key={editing?.id ?? "new"} action={handleSubmit} className="space-y-3.5">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Vendor
            <input name="vendor_name" required autoFocus defaultValue={editing?.vendor_name ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Kategori
              <input name="category" placeholder="Foto, Dekor, Catering…" defaultValue={editing?.category ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Status
              <select name="status" defaultValue={editing?.status ?? "belum"} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm">
                <option value="belum">Belum</option>
                <option value="dp">DP</option>
                <option value="lunas">Lunas</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Total Harga (Rp)
              <input name="total_amount" type="number" min={0} defaultValue={editing?.total_amount ?? 0} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Sudah Dibayar (Rp)
              <input name="paid_amount" type="number" min={0} defaultValue={editing?.paid_amount ?? 0} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Tenggat Pelunasan
            <input name="deadline" type="date" defaultValue={editing?.deadline ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan / No. Rekening
            <textarea name="account_note" rows={2} defaultValue={editing?.account_note ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setCreating(false); setEditing(null); }} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)]">
              Batal
            </button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
