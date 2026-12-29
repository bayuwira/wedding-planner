"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { deleteRundownItem, saveRundownItem } from "@/lib/actions";
import type { EventType, RundownItem } from "@/lib/types";
import { Modal } from "./Modal";

const TABS: Array<{ key: EventType; label: string }> = [
  { key: "ngidih", label: "Ngidih / Melamar" },
  { key: "hari_h", label: "Hari H" },
  { key: "pic", label: "PIC Tugas" },
];

export function RundownClient({ items }: { items: RundownItem[] }) {
  const [tab, setTab] = useState<EventType>("hari_h");
  const [editing, setEditing] = useState<RundownItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const rows = useMemo(() => items.filter((i) => i.event_type === tab), [items, tab]);

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveRundownItem(formData);
        setCreating(false);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan jadwal.");
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Rundown & PIC</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Susunan acara jam per jam dan pembagian tanggung jawab keluarga.
          </p>
        </div>
        <div className="no-print flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--surface-subtle)]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Cetak
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      <div className="no-print flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              tab === t.key
                ? "bg-[var(--accent)] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Rundown acara">
          <table className="ledger-table stackable">
            <thead>
              <tr>
                {tab !== "pic" ? <th>Jam</th> : null}
                <th>{tab === "pic" ? "Peran / PIC" : "Kegiatan"}</th>
                <th>{tab === "pic" ? "Tanggung Jawab" : "PIC"}</th>
                <th className="no-print text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  {tab !== "pic" ? (
                    <td data-label="Jam" className="tabular whitespace-nowrap font-semibold text-[var(--accent)]">
                      {r.time_slot || "—"}
                    </td>
                  ) : null}
                  <td data-primary="true">
                    <div className="font-medium">{tab === "pic" ? r.pic : r.activity}</div>
                    {r.notes ? <div className="text-xs font-normal text-[var(--ink-faint)]">{r.notes}</div> : null}
                  </td>
                  <td data-label={tab === "pic" ? "Tugas" : "PIC"} className="text-[var(--ink-muted)]">
                    {tab === "pic" ? r.activity : r.pic || "—"}
                  </td>
                  <td data-actions="true" className="no-print text-right whitespace-nowrap">
                    <div className="inline-flex gap-1">
                      <button type="button" aria-label="Ubah" onClick={() => setEditing(r)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Hapus"
                        disabled={isPending}
                        onClick={() => confirm("Hapus baris ini?") && startTransition(async () => { await deleteRundownItem(r.id); })}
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

      <Modal open={creating || editing !== null} onClose={() => { setCreating(false); setEditing(null); }} title={editing ? "Ubah Rundown / PIC" : "Tambah Rundown / PIC"}>
        <form key={editing?.id ?? "new"} action={handleSubmit} className="space-y-3.5">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Bagian
              <select name="event_type" defaultValue={editing?.event_type ?? tab} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm">
                <option value="ngidih">Ngidih / Melamar</option>
                <option value="hari_h">Hari H</option>
                <option value="pic">PIC Tugas</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Jam (opsional untuk PIC)
              <input name="time_slot" placeholder="08:00" defaultValue={editing?.time_slot ?? ""} className="tabular mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Kegiatan / Tanggung Jawab
            <input name="activity" required autoFocus defaultValue={editing?.activity ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            PIC / Peran
            <input name="pic" defaultValue={editing?.pic ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <input name="notes" defaultValue={editing?.notes ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setCreating(false); setEditing(null); }} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
