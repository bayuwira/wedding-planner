"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteChecklistItem, saveChecklistItem, toggleChecklistDone } from "@/lib/actions";
import type { ChecklistItem } from "@/lib/types";
import { Modal } from "./Modal";

export function ChecklistClient({ items }: { items: ChecklistItem[] }) {
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");
  const [editing, setEditing] = useState<ChecklistItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const doneCount = useMemo(() => items.filter((i) => i.done).length, [items]);
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  const filtered = useMemo(() => {
    return items.filter((i) => {
      if (filter === "todo") return !i.done;
      if (filter === "done") return i.done;
      return true;
    });
  }, [items, filter]);

  const handleToggle = (item: ChecklistItem) => {
    setError(null);
    startTransition(async () => {
      try {
        await toggleChecklistDone(item.id, !item.done);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal memperbarui status.");
      }
    });
  };

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveChecklistItem(formData);
        setCreating(false);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan tugas.");
      }
    });
  };

  const handleDelete = (item: ChecklistItem) => {
    if (!confirm(`Hapus tugas "${item.title}"?`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteChecklistItem(item.id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus tugas.");
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Checklist & Timeline</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Dari 12 bulan sebelum hari H sampai H+14 prosesi Bali.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Tugas
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium">
            <span className="tabular font-semibold">{doneCount}</span> dari <span className="tabular">{items.length}</span> tugas selesai
          </p>
          <span className="tabular text-sm font-semibold text-[var(--accent)]">{pct}%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="flex gap-1.5">
        {([
          ["all", "Semua"],
          ["todo", "Belum"],
          ["done", "Selesai"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              filter === key
                ? "bg-[var(--accent)] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {filtered.map((item) => (
          <li key={item.id} className="flex items-start gap-3 px-4 py-3.5 hover:bg-[#faf9f7]">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.done}
              aria-label={`Tandai "${item.title}"`}
              disabled={isPending}
              onClick={() => handleToggle(item)}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                item.done
                  ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                  : "border-[var(--border-strong)] bg-[var(--surface)]"
              }`}
            >
              {item.done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" /> : null}
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {item.timeframe ? (
                  <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                    {item.timeframe}
                  </span>
                ) : null}
                <span className={`text-sm font-medium ${item.done ? "text-[var(--ink-faint)] line-through" : "text-[var(--ink)]"}`}>
                  {item.title}
                </span>
              </div>
              {item.notes ? <p className="mt-0.5 text-xs text-[var(--ink-faint)]">{item.notes}</p> : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button type="button" aria-label={`Ubah ${item.title}`} onClick={() => setEditing(item)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button type="button" aria-label={`Hapus ${item.title}`} disabled={isPending} onClick={() => handleDelete(item)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Modal open={creating || editing !== null} onClose={() => { setCreating(false); setEditing(null); }} title={editing ? "Ubah Tugas" : "Tambah Tugas"}>
        <form key={editing?.id ?? "new"} action={handleSubmit} className="space-y-3.5">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Waktu / Milestone
            <input name="timeframe" placeholder="Misal: 3 bulan, H-1, Hari H" defaultValue={editing?.timeframe ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Tugas
            <input name="title" required autoFocus defaultValue={editing?.title ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <textarea name="notes" rows={2} defaultValue={editing?.notes ?? ""} className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm" />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input name="done" type="checkbox" defaultChecked={editing?.done ?? false} className="h-4 w-4 accent-[var(--accent)]" />
            Sudah selesai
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
