"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  FolderPlus,
  GripVertical,
  Pencil,
  Plus,
  Printer,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  createRundownTab,
  deleteRundownItem,
  deleteRundownTab,
  renameRundownTab,
  reorderRundownItems,
  saveRundownItem,
} from "@/lib/actions";
import { formatRundownForWhatsApp, sortRundownItems } from "@/lib/calc";
import { waLink } from "@/lib/format";
import type { RundownItem, RundownTabRecord } from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { ModeToggle } from "./ModeToggle";

type PendingDelete =
  | { type: "item"; item: RundownItem }
  | { type: "tab"; tab: RundownTabRecord; count: number };

export function RundownClient({
  items,
  tabs,
}: {
  items: RundownItem[];
  tabs: RundownTabRecord[];
}) {
  const [tab, setTab] = useState<string>(() => (tabs.find((t) => t.slug === "hari_h")?.slug ?? tabs[0]?.slug ?? "hari_h"));
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [copied, setCopied] = useState(false);

  const [optimisticOrder, setOptimisticOrder] = useState<Record<string, number[]>>({});
  const [armedDragId, setArmedDragId] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const [editing, setEditing] = useState<RundownItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [creatingTab, setCreatingTab] = useState(false);
  const [renamingTab, setRenamingTab] = useState<RundownTabRecord | null>(null);
  const [inlineTabEditSlug, setInlineTabEditSlug] = useState<string | null>(null);
  const [managingTabs, setManagingTabs] = useState(false);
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

  const currentTab = useMemo(
    () => tabs.find((t) => t.slug === tab) ?? tabs[0] ?? { slug: "hari_h", label: "Hari H", is_pic: false, sort_order: 1 },
    [tabs, tab]
  );

  const countByTab = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of items) map.set(i.event_type, (map.get(i.event_type) ?? 0) + 1);
    return map;
  }, [items]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tabItems = items.filter((i) => i.event_type === currentTab.slug);
    const sorted = sortRundownItems(tabItems, currentTab.is_pic);

    let ordered = sorted;
    const override = optimisticOrder[currentTab.slug];
    if (override && override.length === sorted.length && currentTab.is_pic) {
      const idxMap = new Map(override.map((id, idx) => [id, idx]));
      ordered = [...sorted].sort((a, b) => (idxMap.get(a.id) ?? 9999) - (idxMap.get(b.id) ?? 9999));
    }

    if (!q) return ordered;
    return ordered.filter((r) =>
      `${r.time_slot} ${r.activity} ${r.pic} ${r.phone ?? ""} ${r.notes}`.toLowerCase().includes(q)
    );
  }, [items, currentTab, query, optimisticOrder]);

  const canManualReorder = reorderMode && currentTab.is_pic && !query.trim();

  const persistOrder = (nextRows: RundownItem[]) => {
    const orderedIds = nextRows.map((r) => r.id);
    setOptimisticOrder((prev) => ({ ...prev, [currentTab.slug]: orderedIds }));
    setError(null);
    startTransition(async () => {
      try {
        await reorderRundownItems(orderedIds);
        setOptimisticOrder((prev) => {
          const next = { ...prev };
          delete next[currentTab.slug];
          return next;
        });
      } catch (e) {
        setOptimisticOrder((prev) => {
          const next = { ...prev };
          delete next[currentTab.slug];
          return next;
        });
        setError(e instanceof Error ? e.message : "Gagal menyimpan urutan.");
      }
    });
  };

  const moveRow = (sourceId: number, targetId: number) => {
    if (sourceId === targetId) return;
    const sIdx = rows.findIndex((r) => r.id === sourceId);
    const tIdx = rows.findIndex((r) => r.id === targetId);
    if (sIdx < 0 || tIdx < 0) return;
    const next = [...rows];
    const [moved] = next.splice(sIdx, 1);
    next.splice(tIdx, 0, moved);
    persistOrder(next);
  };

  const handleCopyWhatsApp = async () => {
    const text = formatRundownForWhatsApp(currentTab.label, rows, currentTab.is_pic);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Gagal menyalin ke clipboard.");
    }
  };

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

  const handleCreateTab = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await createRundownTab(formData);
        setCreatingTab(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menambah tab acara.");
      }
    });
  };

  const handleRenameTab = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await renameRundownTab(formData);
        setRenamingTab(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal mengubah nama tab.");
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setError(null);
    startTransition(async () => {
      try {
        if (target.type === "item") {
          await deleteRundownItem(target.item.id);
        } else {
          await deleteRundownTab(target.tab.slug);
          if (tab === target.tab.slug) {
            const remaining = tabs.find((t) => t.slug !== target.tab.slug);
            if (remaining) setTab(remaining.slug);
          }
        }
        setPendingDelete(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus data.");
      }
    });
  };

  return (
    <div className="space-y-5">
      <div ref={topHeaderRef} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Rundown & PIC</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Susunan acara terurut jam otomatis, kontak PIC, dan siap dibagikan ke WhatsApp keluarga.
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[var(--ok-ink)]" aria-hidden="true" />
                <span className="text-[var(--ok-ink)]">Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                <span>Salin WA</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            <Printer className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            Cetak
          </button>
          <button
            type="button"
            onClick={() => setCreatingTab(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            <FolderPlus className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            + Tab
          </button>
          <button
            type="button"
            onClick={() => setManagingTabs(true)}
            aria-label="Kelola Tab"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            <Settings2 className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] sm:text-sm"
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

      <div className="no-print space-y-3">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
          {tabs.map((t) => (
            <button
              key={t.slug}
              type="button"
              onClick={() => setTab(t.slug)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                currentTab.slug === t.slug
                  ? "bg-[var(--accent)] text-white"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {t.label} ({countByTab.get(t.slug) ?? 0})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ModeToggle
            label="Filter"
            checked={showFilters}
            onChange={setShowFilters}
            activeDot={query.trim() !== ""}
            icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
          />
          {currentTab.is_pic ? (
            <ModeToggle
              label="Urutkan"
              checked={reorderMode}
              onChange={setReorderMode}
              icon={<ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
        </div>

        {showFilters ? (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kegiatan atau PIC…"
              suppressHydrationWarning
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>
        ) : null}
      </div>

      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
            <p>{query.trim() ? "Tidak ada agenda atau PIC yang cocok." : "Belum ada catatan pada bagian ini."}</p>
            {query.trim() ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mt-3 rounded-xl border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
              >
                Reset pencarian
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tambah baris
              </button>
            )}
          </div>
        ) : (
          <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Rundown acara">
            <table className="ledger-table stackable">
              <thead>
                <tr>
                  {canManualReorder ? <th className="no-print w-8 pr-0" aria-label="Urutan" /> : null}
                  {!currentTab.is_pic ? <th>Jam</th> : null}
                  <th>{currentTab.is_pic ? "Peran / PIC" : "Kegiatan"}</th>
                  <th>{currentTab.is_pic ? "Tanggung Jawab" : "PIC"}</th>
                  <th>Kontak</th>
                  <th className="no-print pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => {
                  const wa = waLink(r.phone ?? "");
                  const isDragTarget = dragOverId === r.id && draggingId !== r.id;

                  return (
                    <tr
                      key={r.id}
                      draggable={canManualReorder && armedDragId === r.id}
                      onDragStart={(e) => {
                        if (!canManualReorder) return;
                        e.dataTransfer.effectAllowed = "move";
                        setDraggingId(r.id);
                      }}
                      onDragOver={(e) => {
                        if (!canManualReorder || draggingId === null) return;
                        e.preventDefault();
                        if (dragOverId !== r.id) setDragOverId(r.id);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (canManualReorder && draggingId !== null) moveRow(draggingId, r.id);
                        setDraggingId(null);
                        setDragOverId(null);
                        setArmedDragId(null);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverId(null);
                        setArmedDragId(null);
                      }}
                      className={isDragTarget ? "ring-2 ring-inset ring-[var(--accent)]" : ""}
                    >
                      {canManualReorder ? (
                        <td data-drag="true" className="no-print hidden w-8 pr-0 align-middle md:table-cell">
                          <button
                            type="button"
                            aria-label="Seret untuk ubah urutan"
                            onPointerDown={() => setArmedDragId(r.id)}
                            onPointerUp={() => setArmedDragId(null)}
                            className="inline-flex h-8 w-8 cursor-grab items-center justify-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                          >
                            <GripVertical className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      ) : null}

                      {!currentTab.is_pic ? (
                        <td data-label="Jam" className="tabular whitespace-nowrap font-semibold text-[var(--accent)]">
                          {r.time_slot || "—"}
                        </td>
                      ) : null}

                      <td data-primary="true">
                        <div className="font-medium">{currentTab.is_pic ? r.pic || "—" : r.activity}</div>
                        {r.notes ? <div className="text-xs font-normal text-[var(--ink-faint)]">{r.notes}</div> : null}
                      </td>

                      <td data-label={currentTab.is_pic ? "Tugas" : "PIC"} className="text-[var(--ink-muted)]">
                        {currentTab.is_pic ? r.activity : r.pic || "—"}
                      </td>

                      <td data-label="Kontak" className="whitespace-nowrap">
                        {r.phone ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="tabular text-xs text-[var(--ink-muted)]">{r.phone}</span>
                            {wa ? (
                              <a
                                href={wa}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg bg-[var(--ok-bg)] px-2 py-0.5 text-xs font-medium text-[var(--ok-ink)]"
                              >
                                WA
                              </a>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--ink-faint)]">—</span>
                        )}
                      </td>

                      <td data-actions="true" className="no-print pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canManualReorder ? (
                            <div className="mr-1 inline-flex items-center gap-1.5 md:hidden">
                              <button
                                type="button"
                                aria-label="Geser naik"
                                disabled={idx === 0 || isPending}
                                onClick={() => rows[idx - 1] && moveRow(r.id, rows[idx - 1].id)}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] disabled:opacity-35"
                              >
                                <ArrowUp className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label="Geser turun"
                                disabled={idx === rows.length - 1 || isPending}
                                onClick={() => rows[idx + 1] && moveRow(r.id, rows[idx + 1].id)}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] disabled:opacity-35"
                              >
                                <ArrowDown className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          ) : null}
                          <button
                            type="button"
                            aria-label="Ubah"
                            onClick={() => setEditing(r)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Hapus"
                            disabled={isPending}
                            onClick={() => setPendingDelete({ type: "item", item: r })}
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

      {showFab ? (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="no-print fixed bottom-20 right-4 z-30 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-[var(--accent-hover)] lg:bottom-6 lg:right-8"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah</span>
        </button>
      ) : null}

      {/* Add / Edit Rundown Item */}
      <Modal
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        title={editing ? "Ubah Rundown / PIC" : "Tambah Rundown / PIC"}
      >
        <form key={editing?.id ?? (creating ? `new-${currentTab.slug}` : "closed")} action={handleSubmit} className="space-y-3.5">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Bagian
              <select name="event_type" defaultValue={editing?.event_type ?? currentTab.slug} className="field-input mt-1">
                {tabs.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Jam (urut otomatis)
              <input name="time_slot" placeholder="07:15" defaultValue={editing?.time_slot ?? ""} className="field-input tabular mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Kegiatan / Tanggung Jawab
            <input name="activity" required autoFocus defaultValue={editing?.activity ?? ""} className="field-input mt-1" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              PIC / Peran
              <input name="pic" defaultValue={editing?.pic ?? ""} className="field-input mt-1" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              No. WA PIC (opsional)
              <input name="phone" placeholder="0812…" defaultValue={editing?.phone ?? ""} className="field-input mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <input name="notes" defaultValue={editing?.notes ?? ""} className="field-input mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setCreating(false); setEditing(null); }} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Custom Event Tab */}
      <Modal open={creatingTab} onClose={() => setCreatingTab(false)} title="Tambah Tab Acara">
        <form key={creatingTab ? "open" : "closed"} action={handleCreateTab} className="space-y-4">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Acara / Tab
            <input name="label" required autoFocus placeholder="Misal: Ngekeb, Mejauman, Resepsi Malam…" className="field-input mt-1" />
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
            <input name="is_pic" type="checkbox" className="h-4 w-4 accent-[var(--accent)]" />
            Mode Daftar PIC (tanpa kolom Jam)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreatingTab(false)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan Tab"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Tabs */}
      <Modal
        open={managingTabs}
        onClose={() => {
          setManagingTabs(false);
          setInlineTabEditSlug(null);
        }}
        title="Kelola Tab Rundown"
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--ink-muted)]">Ubah nama atau hapus tab. Menghapus tab akan menghapus semua baris di dalam tab tersebut.</p>
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {tabs.map((t) => {
              const cnt = countByTab.get(t.slug) ?? 0;
              const isEditing = inlineTabEditSlug === t.slug;
              return (
                <li key={t.slug} className="px-3.5 py-2.5 text-sm">
                  {isEditing ? (
                    <form
                      action={(fd) => {
                        setError(null);
                        startTransition(async () => {
                          try {
                            await renameRundownTab(fd);
                            setInlineTabEditSlug(null);
                          } catch (e) {
                            setError(e instanceof Error ? e.message : "Gagal mengubah nama tab.");
                          }
                        });
                      }}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input type="hidden" name="slug" value={t.slug} />
                      <input name="label" required autoFocus defaultValue={t.label} className="field-input min-w-0 flex-1 text-sm" />
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInlineTabEditSlug(null)}
                          className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)]"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={isPending}
                          className="rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                        >
                          {isPending ? "…" : "Simpan"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-medium text-[var(--ink)]">{t.label}</span>
                        <span className="tabular ml-2 text-xs text-[var(--ink-faint)]">({cnt} baris)</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInlineTabEditSlug(t.slug)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Ubah
                        </button>
                        <button
                          type="button"
                          disabled={tabs.length <= 1}
                          onClick={() => {
                            setManagingTabs(false);
                            setInlineTabEditSlug(null);
                            setPendingDelete({ type: "tab", tab: t, count: cnt });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--danger-ink)] hover:bg-[var(--danger-bg)] disabled:opacity-35"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </Modal>

      {/* Rename Tab */}
      <Modal open={renamingTab !== null} onClose={() => setRenamingTab(null)} title="Ubah Nama Tab Acara">
        {renamingTab ? (
          <form key={renamingTab.slug} action={handleRenameTab} className="space-y-4">
            <input type="hidden" name="slug" value={renamingTab.slug} />
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Nama Tab
              <input name="label" required autoFocus defaultValue={renamingTab.label} className="field-input mt-1" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRenamingTab(null)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">Batal</button>
              <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
                {isPending ? "Menyimpan…" : "Simpan"}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete?.type === "tab" ? "Hapus Tab Rundown" : "Hapus Baris Rundown"}
        message={
          pendingDelete?.type === "item"
            ? `Yakin ingin menghapus "${currentTab.is_pic ? pendingDelete.item.pic : pendingDelete.item.activity}"?`
            : pendingDelete?.type === "tab"
              ? `Hapus tab "${pendingDelete.tab.label}"? Semua ${pendingDelete.count} baris di dalamnya akan ikut terhapus.`
              : ""
        }
        confirmLabel={pendingDelete?.type === "tab" ? "Ya, Hapus Tab" : "Ya, Hapus"}
        pending={isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
