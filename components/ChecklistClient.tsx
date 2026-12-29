"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  deleteChecklistItem,
  deleteChecklistItems,
  reorderChecklistItems,
  saveChecklistItem,
  toggleChecklistDone,
} from "@/lib/actions";
import type { ChecklistItem } from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { ModeToggle } from "./ModeToggle";

type PendingDelete =
  | { type: "one"; item: ChecklistItem }
  | { type: "bulk"; ids: number[] };

export function ChecklistClient({ items }: { items: ChecklistItem[] }) {
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());

  const [optimisticOrder, setOptimisticOrder] = useState<Record<string, number[]>>({});
  const [armedDragId, setArmedDragId] = useState<number | null>(null);
  const [draggingInfo, setDraggingInfo] = useState<{ id: number; groupKey: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const [editing, setEditing] = useState<ChecklistItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [createTimeframe, setCreateTimeframe] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const topHeaderRef = useRef<HTMLDivElement>(null);
  const [showFab, setShowFab] = useState(false);
  useEffect(() => {
    const el = topHeaderRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setShowFab(!entry.isIntersecting), { threshold: 0 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const doneCount = useMemo(() => items.filter((i) => i.done).length, [items]);
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;
  const hasFilters = filter !== "all" || query.trim() !== "";
  const canReorder = reorderMode && filter === "all" && query.trim() === "";

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, { timeframe: string; items: ChecklistItem[]; doneCount: number }>();

    for (const item of items) {
      if (filter === "todo" && item.done) continue;
      if (filter === "done" && !item.done) continue;
      if (q && !`${item.title} ${item.timeframe} ${item.notes}`.toLowerCase().includes(q)) continue;

      const tf = item.timeframe.trim() || "Lainnya";
      let g = map.get(tf);
      if (!g) {
        g = { timeframe: tf, items: [], doneCount: 0 };
        map.set(tf, g);
      }
      g.items.push(item);
      if (item.done) g.doneCount += 1;
    }

    return Array.from(map.values()).map((g) => {
      const override = optimisticOrder[g.timeframe];
      if (override && override.length === g.items.length) {
        const idxMap = new Map(override.map((id, idx) => [id, idx]));
        return {
          ...g,
          items: [...g.items].sort((a, b) => (idxMap.get(a.id) ?? 9999) - (idxMap.get(b.id) ?? 9999)),
        };
      }
      return g;
    });
  }, [items, filter, query, optimisticOrder]);

  const visibleIds = useMemo(() => groups.flatMap((g) => g.items.map((i) => i.id)), [groups]);
  const selectedVisibleIds = useMemo(() => visibleIds.filter((id) => selectedIds.has(id)), [visibleIds, selectedIds]);
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length;
  const allCollapsed = groups.length > 0 && groups.every((g) => collapsed.has(g.timeframe));

  const persistOrder = (tf: string, nextItems: ChecklistItem[]) => {
    const orderedIds = nextItems.map((i) => i.id);
    setOptimisticOrder((prev) => ({ ...prev, [tf]: orderedIds }));
    setError(null);
    startTransition(async () => {
      try {
        await reorderChecklistItems(orderedIds);
        setOptimisticOrder((prev) => {
          const next = { ...prev };
          delete next[tf];
          return next;
        });
      } catch (e) {
        setOptimisticOrder((prev) => {
          const next = { ...prev };
          delete next[tf];
          return next;
        });
        setError(e instanceof Error ? e.message : "Gagal menyimpan urutan tugas.");
      }
    });
  };

  const moveItem = (tf: string, groupItems: ChecklistItem[], sourceId: number, targetId: number) => {
    if (sourceId === targetId) return;
    const sIdx = groupItems.findIndex((i) => i.id === sourceId);
    const tIdx = groupItems.findIndex((i) => i.id === targetId);
    if (sIdx < 0 || tIdx < 0) return;
    const next = [...groupItems];
    const [moved] = next.splice(sIdx, 1);
    next.splice(tIdx, 0, moved);
    persistOrder(tf, next);
  };

  const nudgeItem = (tf: string, groupItems: ChecklistItem[], idx: number, dir: -1 | 1) => {
    const target = groupItems[idx + dir];
    if (!target) return;
    moveItem(tf, groupItems, groupItems[idx].id, target.id);
  };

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
        setCreateTimeframe(null);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan tugas.");
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setError(null);
    startTransition(async () => {
      try {
        if (target.type === "one") {
          await deleteChecklistItem(target.item.id);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(target.item.id);
            return next;
          });
        } else {
          await deleteChecklistItems(target.ids);
          setSelectedIds(new Set());
        }
        setPendingDelete(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus tugas.");
      }
    });
  };

  return (
    <div className="space-y-5">
      <div ref={topHeaderRef} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Checklist & Timeline</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Dikelompokkan per milestone waktu dari 12 bulan sebelum hari H sampai H+14.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateTimeframe(null);
            setCreating(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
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

      <div className="flex flex-wrap items-center gap-2">
        <ModeToggle
          label="Filter"
          checked={showFilters}
          onChange={setShowFilters}
          activeDot={hasFilters}
          icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
        />
        <ModeToggle
          label="Urutkan"
          checked={reorderMode}
          onChange={setReorderMode}
          icon={<ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />}
        />
      </div>

      {showFilters ? (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {([
              ["all", `Semua (${items.length})`],
              ["todo", `Belum (${items.length - doneCount})`],
              ["done", `Selesai (${doneCount})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  filter === key
                    ? "bg-[var(--accent)] text-white"
                    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari tugas atau milestone…"
              suppressHydrationWarning
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>
        </div>
      ) : null}

      {visibleIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--ink)]">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={() => setSelectedIds(allVisibleSelected ? new Set() : new Set(visibleIds))}
              suppressHydrationWarning
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>Pilih semua ({visibleIds.length})</span>
          </label>
          {groups.length > 1 ? (
            <button
              type="button"
              onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(groups.map((g) => g.timeframe)))}
              className="font-medium text-[var(--accent)] hover:underline"
            >
              {allCollapsed ? "Buka semua tahap" : "Tutup semua tahap"}
            </button>
          ) : null}
        </div>
      ) : null}

      {selectedVisibleIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-3">
          <span className="tabular text-sm font-semibold text-[var(--accent)]">
            {selectedVisibleIds.length} tugas dipilih
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
            >
              Batal pilih
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setPendingDelete({ type: "bulk", ids: selectedVisibleIds })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--danger-ink)] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus terpilih ({selectedVisibleIds.length})
            </button>
          </div>
        </div>
      ) : null}

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--ink-muted)]">
          <p>
            {items.length === 0
              ? "Belum ada tugas di checklist. Tambahkan tugas pertama Anda."
              : "Tidak ada tugas yang cocok dengan filter saat ini."}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
              className="mt-3 rounded-xl border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
            >
              Reset filter
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const isCollapsed = collapsed.has(group.timeframe);
            const allGroupDone = group.doneCount === group.items.length;

            return (
              <section key={group.timeframe} className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                <div
                  className={`flex items-center justify-between gap-2 bg-[var(--surface-subtle)]/60 px-4 py-3 ${
                    !isCollapsed ? "border-b border-[var(--border)]" : ""
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() =>
                      setCollapsed((prev) => {
                        const next = new Set(prev);
                        if (next.has(group.timeframe)) next.delete(group.timeframe);
                        else next.add(group.timeframe);
                        return next;
                      })
                    }
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:opacity-80"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                    )}
                    <h2 className="truncate text-sm font-semibold text-[var(--ink)]">{group.timeframe}</h2>
                    <span
                      className={`tabular shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        allGroupDone
                          ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
                          : "bg-[var(--surface)] text-[var(--ink-muted)]"
                      }`}
                    >
                      {group.doneCount}/{group.items.length} selesai
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCreateTimeframe(group.timeframe === "Lainnya" ? "" : group.timeframe);
                      setCreating(true);
                    }}
                    aria-label={`Tambah tugas di ${group.timeframe}`}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Tugas</span>
                  </button>
                </div>

                {!isCollapsed ? (
                  <ul className="divide-y divide-[var(--border)]">
                    {group.items.map((item, idx) => {
                      const isSelected = selectedIds.has(item.id);
                      const isDragTarget = dragOverId === item.id && draggingInfo?.id !== item.id;

                      return (
                        <li
                          key={item.id}
                          draggable={canReorder && armedDragId === item.id}
                          onDragStart={(e) => {
                            if (!canReorder) return;
                            e.dataTransfer.effectAllowed = "move";
                            setDraggingInfo({ id: item.id, groupKey: group.timeframe });
                          }}
                          onDragOver={(e) => {
                            if (!draggingInfo || draggingInfo.groupKey !== group.timeframe) return;
                            e.preventDefault();
                            if (dragOverId !== item.id) setDragOverId(item.id);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggingInfo && draggingInfo.groupKey === group.timeframe) {
                              moveItem(group.timeframe, group.items, draggingInfo.id, item.id);
                            }
                            setDraggingInfo(null);
                            setDragOverId(null);
                            setArmedDragId(null);
                          }}
                          onDragEnd={() => {
                            setDraggingInfo(null);
                            setDragOverId(null);
                            setArmedDragId(null);
                          }}
                          className={`flex items-start gap-2.5 px-4 py-3.5 transition-colors ${
                            isSelected ? "bg-[var(--accent-soft)]/35" : "hover:bg-[#faf9f7]"
                          } ${isDragTarget ? "ring-2 ring-inset ring-[var(--accent)]" : ""}`}
                        >
                          {canReorder ? (
                            <button
                              type="button"
                              aria-label={`Seret urutan ${item.title}`}
                              onPointerDown={() => setArmedDragId(item.id)}
                              onPointerUp={() => setArmedDragId(null)}
                              className="mt-0.5 hidden h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded text-[var(--ink-faint)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] md:inline-flex"
                            >
                              <GripVertical className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}

                          <input
                            type="checkbox"
                            aria-label={`Pilih ${item.title}`}
                            checked={isSelected}
                            onChange={() =>
                              setSelectedIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(item.id)) next.delete(item.id);
                                else next.add(item.id);
                                return next;
                              })
                            }
                            suppressHydrationWarning
                            className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
                          />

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
                            <span className={`text-sm font-medium ${item.done ? "text-[var(--ink-faint)] line-through" : "text-[var(--ink)]"}`}>
                              {item.title}
                            </span>
                            {item.notes ? <p className="mt-0.5 text-xs text-[var(--ink-faint)]">{item.notes}</p> : null}
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5">
                            {canReorder ? (
                              <div className="mr-1 inline-flex items-center gap-1.5 md:hidden">
                                <button
                                  type="button"
                                  aria-label={`Geser naik ${item.title}`}
                                  disabled={idx === 0 || isPending}
                                  onClick={() => nudgeItem(group.timeframe, group.items, idx, -1)}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] disabled:opacity-35"
                                >
                                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Geser turun ${item.title}`}
                                  disabled={idx === group.items.length - 1 || isPending}
                                  onClick={() => nudgeItem(group.timeframe, group.items, idx, 1)}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] disabled:opacity-35"
                                >
                                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            ) : null}
                            <button type="button" aria-label={`Ubah ${item.title}`} onClick={() => setEditing(item)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button type="button" aria-label={`Hapus ${item.title}`} disabled={isPending} onClick={() => setPendingDelete({ type: "one", item })} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]">
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {showFab ? (
        <button
          type="button"
          onClick={() => {
            setCreateTimeframe(null);
            setCreating(true);
          }}
          className="no-print fixed bottom-20 right-4 z-30 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-[var(--accent-hover)] lg:bottom-6 lg:right-8"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah Tugas</span>
        </button>
      ) : null}

      <Modal
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setCreateTimeframe(null);
          setEditing(null);
        }}
        title={editing ? "Ubah Tugas" : "Tambah Tugas"}
      >
        <form key={editing?.id ?? (creating ? `new-${createTimeframe ?? "default"}` : "closed")} action={handleSubmit} className="space-y-3.5">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Waktu / Milestone
            <input
              name="timeframe"
              placeholder="Misal: 3 bulan, H-1, Hari H"
              defaultValue={editing?.timeframe ?? createTimeframe ?? ""}
              className="field-input mt-1"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Tugas
            <input name="title" required autoFocus defaultValue={editing?.title ?? ""} className="field-input mt-1" />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <textarea name="notes" rows={2} defaultValue={editing?.notes ?? ""} className="field-input mt-1" />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input name="done" type="checkbox" defaultChecked={editing?.done ?? false} className="h-4 w-4 accent-[var(--accent)]" />
            Sudah selesai
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setCreateTimeframe(null);
                setEditing(null);
              }}
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
            >
              Batal
            </button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete?.type === "bulk" ? "Hapus Tugas Terpilih" : "Hapus Tugas"}
        message={
          pendingDelete?.type === "one"
            ? `Yakin ingin menghapus tugas "${pendingDelete.item.title}"?`
            : pendingDelete?.type === "bulk"
              ? `Yakin ingin menghapus ${pendingDelete.ids.length} tugas yang dipilih?`
              : ""
        }
        confirmLabel={pendingDelete?.type === "bulk" ? `Hapus ${pendingDelete.ids.length} Tugas` : "Ya, Hapus"}
        pending={isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
