"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { deleteGuest, saveGuest, toggleGuestInvited } from "@/lib/actions";
import { summarizeGuests } from "@/lib/calc";
import { waLink } from "@/lib/format";
import type { Guest, RsvpStatus } from "@/lib/types";
import { Modal } from "./Modal";
import { RsvpBadge } from "./StatusBadge";

const GUEST_GROUPS = [
  "Keluarga Pria",
  "Keluarga Wanita",
  "Teman Pria",
  "Teman Wanita",
  "Tetangga",
  "Rekan Kerja",
  "Tetua Adat",
  "VIP",
];

export function GuestsClient({ guests }: { guests: Guest[] }) {
  const [query, setQuery] = useState("");
  const [rsvpFilter, setRsvpFilter] = useState<RsvpStatus | "all">("all");
  const [editing, setEditing] = useState<Guest | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const stats = useMemo(() => summarizeGuests(guests), [guests]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guests.filter((g) => {
      if (rsvpFilter !== "all" && g.rsvp_status !== rsvpFilter) return false;
      if (q && !`${g.name} ${g.group_name} ${g.address} ${g.notes}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [guests, query, rsvpFilter]);

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveGuest(formData);
        setCreating(false);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan tamu.");
      }
    });
  };

  const handleInvited = (g: Guest) => {
    setError(null);
    startTransition(async () => {
      try {
        await toggleGuestInvited(g.id, !g.invited);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal memperbarui status undangan.");
      }
    });
  };

  const handleDelete = (g: Guest) => {
    if (!confirm(`Hapus tamu "${g.name}"?`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteGuest(g.id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus tamu.");
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Daftar Tamu & RSVP</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Porsi catering dihitung otomatis dari tamu dengan status <strong>Hadir</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Tamu
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Total Undangan</p>
          <p className="tabular mt-1 text-xl font-semibold">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Terkirim</p>
          <p className="tabular mt-1 text-xl font-semibold">{stats.invited}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Konfirmasi Hadir</p>
          <p className="tabular mt-1 text-xl font-semibold text-[var(--ok-ink)]">{stats.confirmed}</p>
        </div>
        <div className="rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] p-4">
          <p className="text-xs font-medium text-[var(--accent)]">Porsi Catering</p>
          <p className="tabular mt-1 text-xl font-semibold text-[var(--accent)]">{stats.cateringPax} pax</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau banjar…"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([
            ["all", "Semua"],
            ["hadir", "Hadir"],
            ["belum", "Menunggu"],
            ["tidak", "Tidak"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRsvpFilter(key)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                rsvpFilter === key
                  ? "bg-[var(--accent)] text-white"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
            {guests.length === 0 ? "Belum ada tamu. Tambahkan tamu pertama Anda." : "Tidak ada tamu yang cocok."}
          </div>
        ) : (
          <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Daftar tamu undangan">
            <table className="ledger-table stackable">
              <thead>
                <tr>
                  <th>Nama Tamu</th>
                  <th>Kelompok</th>
                  <th>Undangan</th>
                  <th>RSVP</th>
                  <th className="text-right">Pax</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((g) => {
                  const wa = waLink(g.phone);
                  return (
                    <tr key={g.id}>
                      <td data-primary="true">
                        <div className="font-medium">{g.name}</div>
                        <div className="text-xs font-normal text-[var(--ink-faint)]">
                          {[g.address, g.phone].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </td>
                      <td data-label="Kelompok" className="text-[var(--ink-muted)]">{g.group_name}</td>
                      <td data-label="Undangan">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleInvited(g)}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            g.invited ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]" : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                          }`}
                        >
                          {g.invited ? "Sudah dikirim" : "Belum dikirim"}
                        </button>
                      </td>
                      <td data-label="RSVP"><RsvpBadge status={g.rsvp_status} /></td>
                      <td data-label="Pax" className="tabular text-right font-medium">{g.pax}</td>
                      <td data-actions="true" className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {wa ? (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ok-ink)] hover:bg-[var(--ok-bg)]"
                            >
                              WA
                            </a>
                          ) : null}
                          <button type="button" aria-label={`Ubah ${g.name}`} onClick={() => setEditing(g)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button type="button" aria-label={`Hapus ${g.name}`} disabled={isPending} onClick={() => handleDelete(g)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]">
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

      <Modal open={creating || editing !== null} onClose={() => { setCreating(false); setEditing(null); }} title={editing ? "Ubah Tamu" : "Tambah Tamu"}>
        <form key={editing?.id ?? "new"} action={handleSubmit} className="space-y-3.5">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Tamu
            <input name="name" required autoFocus defaultValue={editing?.name ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Kelompok
              <select name="group_name" defaultValue={editing?.group_name ?? "Keluarga Pria"} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm">
                {GUEST_GROUPS.map((grp) => <option key={grp} value={grp}>{grp}</option>)}
              </select>
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Jumlah Orang (Pax)
              <input name="pax" type="number" min={1} defaultValue={editing?.pax ?? 2} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Status RSVP
              <select name="rsvp_status" defaultValue={editing?.rsvp_status ?? "belum"} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm">
                <option value="belum">Menunggu</option>
                <option value="hadir">Hadir</option>
                <option value="tidak">Tidak Hadir</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5 text-sm font-medium text-[var(--ink)]">
              <input name="invited" type="checkbox" defaultChecked={editing?.invited ?? false} className="h-4 w-4 accent-[var(--accent)]" />
              Undangan terkirim
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              No. WA / HP
              <input name="phone" defaultValue={editing?.phone ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Alamat / Banjar
              <input name="address" defaultValue={editing?.address ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <input name="notes" defaultValue={editing?.notes ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setCreating(false); setEditing(null); }} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
