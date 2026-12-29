"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  GripVertical,
  ListChecks,
  MessageCircleQuestion,
  MessageSquarePlus,
  Pencil,
  Phone,
  Pin,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Strikethrough,
  Trash2,
} from "lucide-react";
import {
  answerNoteQuestion,
  createNoteSection,
  deleteNoteItem,
  deleteNoteItems,
  deleteNoteSection,
  renameNoteSection,
  reorderNoteItems,
  reorderNoteSections,
  saveNoteItem,
  toggleNoteDone,
  toggleNotePinned,
} from "@/lib/actions";
import { formatDateId, waLink } from "@/lib/format";
import type { NoteItem, NoteSectionRecord, NoteType } from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { ModeToggle } from "./ModeToggle";

type NoteFilter = "all" | "pinned" | "qna" | "todo" | "done";

type PendingDelete =
  | { type: "item"; item: NoteItem }
  | { type: "bulk"; ids: number[] }
  | { type: "section"; section: NoteSectionRecord; count: number };

export function NotesClient({
  sections: noteSections,
  items,
}: {
  sections: NoteSectionRecord[];
  items: NoteItem[];
}) {
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [checklistMode, setChecklistMode] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());

  const [optimisticOrder, setOptimisticOrder] = useState<Record<string, number[]>>({});
  const [optimisticSectionOrder, setOptimisticSectionOrder] = useState<string[] | null>(null);
  const [armedDragId, setArmedDragId] = useState<number | null>(null);
  const [draggingInfo, setDraggingInfo] = useState<{ id: number; sectionSlug: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const [armedSectionSlug, setArmedSectionSlug] = useState<string | null>(null);
  const [draggingSectionSlug, setDraggingSectionSlug] = useState<string | null>(null);
  const [dragOverSectionSlug, setDragOverSectionSlug] = useState<string | null>(null);

  const [answeringId, setAnsweringId] = useState<number | null>(null);
  const [answerDraft, setAnswerDraft] = useState("");

  const [editing, setEditing] = useState<NoteItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [createSectionSlug, setCreateSectionSlug] = useState<string | null>(null);
  const [noteType, setNoteType] = useState<NoteType>("text");
  const [creatingSection, setCreatingSection] = useState(false);
  const [renamingSection, setRenamingSection] = useState<NoteSectionRecord | null>(null);
  const [inlineSectionEditSlug, setInlineSectionEditSlug] = useState<string | null>(null);
  const [managingSections, setManagingSections] = useState(false);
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

  const orderedSections = useMemo(() => {
    if (!optimisticSectionOrder) return noteSections;
    const idxMap = new Map(optimisticSectionOrder.map((slug, idx) => [slug, idx]));
    return [...noteSections].sort((a, b) => (idxMap.get(a.slug) ?? 9999) - (idxMap.get(b.slug) ?? 9999));
  }, [noteSections, optimisticSectionOrder]);

  const sectionMap = useMemo(() => new Map(orderedSections.map((s) => [s.slug, s])), [orderedSections]);

  const itemCountBySection = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.section_slug, (map.get(item.section_slug) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const hasSubFilters = filter !== "all" || query.trim() !== "";
  const hasFilters = sectionFilter !== "all" || hasSubFilters;
  const canReorder = reorderMode && filter === "all" && query.trim() === "";
  const canReorderSections = reorderMode && sectionFilter === "all" && !hasFilters;

  const groupedSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = new Map<string, { section: NoteSectionRecord; items: NoteItem[] }>();

    for (const sec of orderedSections) {
      if (sectionFilter !== "all" && sec.slug !== sectionFilter) continue;
      groups.set(sec.slug, { section: sec, items: [] });
    }

    for (const item of items) {
      if (sectionFilter !== "all" && item.section_slug !== sectionFilter) continue;
      if (filter === "pinned" && !item.pinned) continue;
      if (filter === "qna" && item.note_type !== "qna") continue;
      if (filter === "todo" && (!item.is_checklist || item.done)) continue;
      if (filter === "done" && (!item.is_checklist || !item.done)) continue;
      if (q && !`${item.title} ${item.content} ${item.phone} ${item.note_date ?? ""}`.toLowerCase().includes(q)) continue;

      let g = groups.get(item.section_slug);
      if (!g) {
        const fallback: NoteSectionRecord = sectionMap.get(item.section_slug) ?? {
          slug: item.section_slug,
          label: item.section_slug,
          sort_order: 999,
        };
        g = { section: fallback, items: [] };
        groups.set(item.section_slug, g);
      }
      g.items.push(item);
    }

    return Array.from(groups.values())
      .filter((g) => g.items.length > 0 || !hasFilters)
      .map((g) => {
        const override = optimisticOrder[g.section.slug];
        if (override && override.length === g.items.length) {
          const idxMap = new Map(override.map((id, idx) => [id, idx]));
          return {
            ...g,
            items: [...g.items].sort((a, b) => (idxMap.get(a.id) ?? 9999) - (idxMap.get(b.id) ?? 9999)),
          };
        }
        return g;
      });
  }, [orderedSections, items, sectionFilter, filter, query, sectionMap, hasFilters, optimisticOrder]);

  const visibleIds = useMemo(
    () => groupedSections.flatMap((g) => g.items.map((i) => i.id)),
    [groupedSections]
  );
  const selectedVisibleIds = useMemo(
    () => visibleIds.filter((id) => selectedIds.has(id)),
    [visibleIds, selectedIds]
  );
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length;
  const allCollapsed = groupedSections.length > 0 && groupedSections.every((g) => collapsed.has(g.section.slug));

  const persistSectionOrder = (nextSlugs: string[]) => {
    setOptimisticSectionOrder(nextSlugs);
    setError(null);
    startTransition(async () => {
      try {
        await reorderNoteSections(nextSlugs);
        setOptimisticSectionOrder(null);
      } catch (e) {
        setOptimisticSectionOrder(null);
        setError(e instanceof Error ? e.message : "Gagal menyimpan urutan section.");
      }
    });
  };

  const moveSection = (sourceSlug: string, targetSlug: string) => {
    if (sourceSlug === targetSlug) return;
    const slugs = orderedSections.map((s) => s.slug);
    const sIdx = slugs.indexOf(sourceSlug);
    const tIdx = slugs.indexOf(targetSlug);
    if (sIdx < 0 || tIdx < 0) return;
    const next = [...slugs];
    const [moved] = next.splice(sIdx, 1);
    next.splice(tIdx, 0, moved);
    persistSectionOrder(next);
  };

  const nudgeSection = (slug: string, dir: -1 | 1) => {
    const visibleSlugs = groupedSections.map((g) => g.section.slug);
    const idx = visibleSlugs.indexOf(slug);
    const targetSlug = visibleSlugs[idx + dir];
    if (!targetSlug) return;
    moveSection(slug, targetSlug);
  };

  const persistOrder = (slug: string, nextItems: NoteItem[]) => {
    const orderedIds = nextItems.map((i) => i.id);
    setOptimisticOrder((prev) => ({ ...prev, [slug]: orderedIds }));
    setError(null);
    startTransition(async () => {
      try {
        await reorderNoteItems(orderedIds);
        setOptimisticOrder((prev) => {
          const next = { ...prev };
          delete next[slug];
          return next;
        });
      } catch (e) {
        setOptimisticOrder((prev) => {
          const next = { ...prev };
          delete next[slug];
          return next;
        });
        setError(e instanceof Error ? e.message : "Gagal menyimpan urutan catatan.");
      }
    });
  };

  const moveItem = (slug: string, groupItems: NoteItem[], sourceId: number, targetId: number) => {
    if (sourceId === targetId) return;
    const sIdx = groupItems.findIndex((i) => i.id === sourceId);
    const tIdx = groupItems.findIndex((i) => i.id === targetId);
    if (sIdx < 0 || tIdx < 0) return;
    const next = [...groupItems];
    const [moved] = next.splice(sIdx, 1);
    next.splice(tIdx, 0, moved);
    persistOrder(slug, next);
  };

  const nudgeItem = (slug: string, groupItems: NoteItem[], idx: number, dir: -1 | 1) => {
    const target = groupItems[idx + dir];
    if (!target) return;
    moveItem(slug, groupItems, groupItems[idx].id, target.id);
  };

  const handleSubmitItem = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveNoteItem(formData);
        setCreating(false);
        setCreateSectionSlug(null);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan catatan.");
      }
    });
  };

  const handleCreateSection = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await createNoteSection(formData);
        setCreatingSection(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal membuat section.");
      }
    });
  };

  const handleRenameSection = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await renameNoteSection(formData);
        setRenamingSection(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal mengubah nama section.");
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
          await deleteNoteItem(target.item.id);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(target.item.id);
            return next;
          });
        } else if (target.type === "bulk") {
          await deleteNoteItems(target.ids);
          setSelectedIds(new Set());
        } else {
          await deleteNoteSection(target.section.slug);
          if (sectionFilter === target.section.slug) setSectionFilter("all");
          setSelectedIds(new Set());
        }
        setPendingDelete(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus data.");
      }
    });
  };

  const openCreateModal = (slug?: string) => {
    const targetSlug = slug ?? (sectionFilter !== "all" ? sectionFilter : (orderedSections[0]?.slug ?? "catatan"));
    setCreateSectionSlug(slug ?? null);
    setNoteType(targetSlug === "perlengkapan" ? "checklist" : "text");
    setCreating(true);
  };

  const openEditModal = (item: NoteItem) => {
    setNoteType(item.note_type);
    setEditing(item);
  };

  const handleSaveInlineAnswer = (itemId: number) => {
    setError(null);
    startTransition(async () => {
      try {
        await answerNoteQuestion(itemId, answerDraft);
        setAnsweringId(null);
        setAnswerDraft("");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan jawaban.");
      }
    });
  };

  const defaultSectionSlug =
    createSectionSlug ?? (sectionFilter !== "all" ? sectionFilter : (orderedSections[0]?.slug ?? "catatan"));

  const confirmInfo = useMemo(() => {
    if (!pendingDelete) return { title: "", message: "", label: "Ya, Hapus" };
    if (pendingDelete.type === "item") {
      return {
        title: "Hapus Catatan",
        message: `Yakin ingin menghapus "${pendingDelete.item.title}"?`,
        label: "Ya, Hapus",
      };
    }
    if (pendingDelete.type === "bulk") {
      return {
        title: "Hapus Catatan Terpilih",
        message: `Yakin ingin menghapus ${pendingDelete.ids.length} catatan yang dipilih?`,
        label: `Hapus ${pendingDelete.ids.length} Catatan`,
      };
    }
    return {
      title: "Hapus Section Catatan",
      message: `Hapus section "${pendingDelete.section.label}"? Semua ${pendingDelete.count} catatan di dalamnya juga akan terhapus.`,
      label: "Ya, Hapus Section",
    };
  }, [pendingDelete]);

  return (
    <div className="space-y-5">
      <div ref={topHeaderRef} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Catatan & Daftar Darurat</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Ruang bebas per section untuk catatan persiapan, nomor darurat, dan checklist tambahan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreatingSection(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            <FolderPlus className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            + Section
          </button>
          <button
            type="button"
            onClick={() => setManagingSections(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            <Settings2 className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            Kelola
          </button>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Catatan
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      {/* Section tabs + Filter pills + Search */}
      <div className="space-y-3">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
          <button
            type="button"
            onClick={() => setSectionFilter("all")}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              sectionFilter === "all"
                ? "bg-[var(--accent)] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            Semua ({items.length})
          </button>
          {orderedSections.map((sec) => (
            <button
              key={sec.slug}
              type="button"
              onClick={() => setSectionFilter(sec.slug)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                sectionFilter === sec.slug
                  ? "bg-[var(--accent)] text-white"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {sec.label} ({itemCountBySection.get(sec.slug) ?? 0})
            </button>
          ))}
        </div>

        {/* Mode toggles + Bulk select & collapse toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-2">
            <ModeToggle
              label="Filter"
              checked={showFilters}
              onChange={setShowFilters}
              activeDot={hasSubFilters}
              icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
            />
            <ModeToggle
              label="Urutkan"
              checked={reorderMode}
              onChange={setReorderMode}
              icon={<ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />}
            />
            {visibleIds.length > 0 ? (
              <>
                <ModeToggle
                  label="Checklist"
                  checked={checklistMode}
                  onChange={setChecklistMode}
                  icon={<ListChecks className="h-3.5 w-3.5" aria-hidden="true" />}
                />

                <button
                  type="button"
                  aria-pressed={selectMode}
                  onClick={() => {
                    setSelectMode((v) => {
                      if (v) setSelectedIds(new Set());
                      return !v;
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectMode
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{selectMode ? "Selesai Pilih" : "Pilih"}</span>
                </button>

                {selectMode ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 pl-1 font-medium text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={() => setSelectedIds(allVisibleSelected ? new Set() : new Set(visibleIds))}
                      suppressHydrationWarning
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    <span>Semua ({visibleIds.length})</span>
                  </label>
                ) : null}
              </>
            ) : null}
          </div>

          {groupedSections.length > 1 ? (
            <button
              type="button"
              onClick={() =>
                setCollapsed(allCollapsed ? new Set() : new Set(groupedSections.map((g) => g.section.slug)))
              }
              className="font-medium text-[var(--accent)] hover:underline"
            >
              {allCollapsed ? "Buka semua section" : "Tutup semua section"}
            </button>
          ) : null}
        </div>

        {showFilters ? (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {([
                ["all", "Semua"],
                ["pinned", "Penting"],
                ["qna", "Tanya Jawab"],
                ["todo", "Checklist Belum"],
                ["done", "Checklist Selesai"],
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
                placeholder="Cari catatan atau nomor…"
                suppressHydrationWarning
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
            </div>
          </div>
        ) : null}
      </div>

      {selectedVisibleIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-3">
          <span className="tabular text-sm font-semibold text-[var(--accent)]">
            {selectedVisibleIds.length} catatan dipilih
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

      {/* Section cards */}
      {groupedSections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--ink-muted)]">
          <p>Tidak ada catatan yang cocok dengan filter saat ini.</p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSectionFilter("all");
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
          {groupedSections.map(({ section, items: secItems }, secIdx) => {
            const isCollapsed = collapsed.has(section.slug);
            const allowSectionMove = canReorderSections && groupedSections.length > 1;
            const isSectionDragTarget =
              dragOverSectionSlug === section.slug && draggingSectionSlug !== section.slug;

            return (
              <section
                key={section.slug}
                draggable={allowSectionMove && armedSectionSlug === section.slug}
                onDragStart={(e) => {
                  if (!allowSectionMove || draggingInfo) return;
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", section.slug);
                  setDraggingSectionSlug(section.slug);
                }}
                onDragOver={(e) => {
                  if (!allowSectionMove || !draggingSectionSlug) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverSectionSlug !== section.slug) setDragOverSectionSlug(section.slug);
                }}
                onDrop={(e) => {
                  if (!allowSectionMove || !draggingSectionSlug) return;
                  e.preventDefault();
                  moveSection(draggingSectionSlug, section.slug);
                  setDraggingSectionSlug(null);
                  setDragOverSectionSlug(null);
                  setArmedSectionSlug(null);
                }}
                onDragEnd={() => {
                  setDraggingSectionSlug(null);
                  setDragOverSectionSlug(null);
                  setArmedSectionSlug(null);
                }}
                className={`overflow-hidden rounded-2xl border bg-[var(--surface)] ${
                  isSectionDragTarget ? "border-[var(--accent)] ring-2 ring-[var(--accent)]" : "border-[var(--border)]"
                }`}
              >
                <div
                  className={`flex flex-col gap-2 bg-[var(--surface-subtle)]/60 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 ${
                    !isCollapsed ? "border-b border-[var(--border)]" : ""
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                    {allowSectionMove ? (
                      <button
                        type="button"
                        aria-label={`Seret untuk ubah urutan section ${section.label}`}
                        title="Seret untuk ubah urutan section"
                        onPointerDown={() => setArmedSectionSlug(section.slug)}
                        onPointerUp={() => setArmedSectionSlug(null)}
                        className="hidden h-8 w-7 shrink-0 cursor-grab items-center justify-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--surface)] hover:text-[var(--ink)] active:cursor-grabbing md:inline-flex"
                      >
                        <GripVertical className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() =>
                        setCollapsed((prev) => {
                          const next = new Set(prev);
                          if (next.has(section.slug)) next.delete(section.slug);
                          else next.add(section.slug);
                          return next;
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-80"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                      )}
                      <h2 className="break-words text-sm font-semibold text-[var(--ink)] sm:truncate">{section.label}</h2>
                      <span className="tabular shrink-0 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                        {secItems.length}
                      </span>
                    </button>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1 pl-6 sm:pl-0 sm:gap-1.5">
                    {allowSectionMove ? (
                      <div className="inline-flex items-center gap-0.5 md:hidden">
                        <button
                          type="button"
                          aria-label={`Geser naik section ${section.label}`}
                          disabled={secIdx === 0 || isPending}
                          onClick={() => nudgeSection(section.slug, -1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] active:bg-[var(--surface-subtle)] disabled:opacity-35"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Geser turun section ${section.label}`}
                          disabled={secIdx === groupedSections.length - 1 || isPending}
                          onClick={() => nudgeSection(section.slug, 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] active:bg-[var(--surface-subtle)] disabled:opacity-35"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => openCreateModal(section.slug)}
                      aria-label={`Tambah catatan ke ${section.label}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Item</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Ubah section ${section.label}`}
                      disabled={isPending}
                      onClick={() => setRenamingSection(section)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus section ${section.label}`}
                      disabled={isPending}
                      onClick={() =>
                        setPendingDelete({
                          type: "section",
                          section,
                          count: itemCountBySection.get(section.slug) ?? secItems.length,
                        })
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {!isCollapsed ? (
                  secItems.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
                      Belum ada catatan di section ini.{" "}
                      <button
                        type="button"
                        onClick={() => openCreateModal(section.slug)}
                        className="font-semibold text-[var(--accent)] hover:underline"
                      >
                        + Tambah sekarang
                      </button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[var(--border)]">
                      {secItems.map((item, idx) => {
                        const wa = waLink(item.phone);
                        const telDigits = item.phone.replace(/[^\d+]/g, "");
                        const isSelected = selectedIds.has(item.id);
                        const isDragTarget = dragOverId === item.id && draggingInfo?.id !== item.id;

                        const isQna = item.note_type === "qna";
                        const hasAnswer = item.content.trim().length > 0;
                        const isAnsweringThis = answeringId === item.id;

                        return (
                          <li
                            key={item.id}
                            draggable={canReorder && armedDragId === item.id}
                            onDragStart={(e) => {
                              e.stopPropagation();
                              if (!canReorder) return;
                              e.dataTransfer.effectAllowed = "move";
                              setDraggingInfo({ id: item.id, sectionSlug: section.slug });
                            }}
                            onDragOver={(e) => {
                              if (draggingSectionSlug) return;
                              if (!draggingInfo || draggingInfo.sectionSlug !== section.slug) return;
                              e.preventDefault();
                              e.stopPropagation();
                              if (dragOverId !== item.id) setDragOverId(item.id);
                            }}
                            onDrop={(e) => {
                              if (draggingSectionSlug) return;
                              e.preventDefault();
                              e.stopPropagation();
                              if (draggingInfo && draggingInfo.sectionSlug === section.slug) {
                                moveItem(section.slug, secItems, draggingInfo.id, item.id);
                              }
                              setDraggingInfo(null);
                              setDragOverId(null);
                              setArmedDragId(null);
                            }}
                            onDragEnd={(e) => {
                              e.stopPropagation();
                              setDraggingInfo(null);
                              setDragOverId(null);
                              setArmedDragId(null);
                            }}
                            className={`flex flex-col gap-2 px-4 py-3.5 transition-colors sm:flex-row sm:items-start sm:justify-between ${
                              isSelected ? "bg-[var(--accent-soft)]/35" : item.pinned ? "bg-[var(--warn-bg)]/35" : "hover:bg-[#faf9f7]"
                            } ${isDragTarget ? "ring-2 ring-inset ring-[var(--accent)]" : ""}`}
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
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

                              {selectMode ? (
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
                              ) : null}

                              {checklistMode ? (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={item.done}
                                  aria-label={`Tandai ${item.title}`}
                                  disabled={isPending}
                                  onClick={() =>
                                    startTransition(async () => {
                                      try {
                                        await toggleNoteDone(item.id, !item.done);
                                      } catch (e) {
                                        setError(e instanceof Error ? e.message : "Gagal memperbarui status.");
                                      }
                                    })
                                  }
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                    item.done
                                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                      : "border-[var(--border-strong)] bg-[var(--surface)]"
                                  }`}
                                >
                                  {item.done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" /> : null}
                                </button>
                              ) : null}

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {isQna ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                                      <MessageCircleQuestion className="h-3 w-3" aria-hidden="true" />
                                      Q&amp;A
                                    </span>
                                  ) : item.note_type === "checklist" ? (
                                    <span className="inline-flex items-center rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)]">
                                      Checklist
                                    </span>
                                  ) : null}
                                  {item.note_date ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                                      <CalendarDays className="h-3 w-3" aria-hidden="true" />
                                      {formatDateId(item.note_date, true)}
                                    </span>
                                  ) : null}
                                  {item.pinned ? (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--warn-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn-ink)]">
                                      Penting
                                    </span>
                                  ) : null}
                                  {isQna && !hasAnswer ? (
                                    <span className="rounded-full bg-[var(--warn-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn-ink)]">
                                      Belum dijawab
                                    </span>
                                  ) : null}
                                </div>

                                <div className="mt-1">
                                  <span
                                    className={`break-words text-sm font-semibold ${
                                      item.done
                                        ? "text-[var(--ink-faint)] line-through"
                                        : "text-[var(--ink)]"
                                    }`}
                                  >
                                    {item.title}
                                  </span>
                                </div>

                                {isQna ? (
                                  isAnsweringThis ? (
                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        handleSaveInlineAnswer(item.id);
                                      }}
                                      className="mt-2 space-y-2"
                                    >
                                      <textarea
                                        rows={3}
                                        autoFocus
                                        value={answerDraft}
                                        onChange={(e) => setAnswerDraft(e.target.value)}
                                        placeholder="Tulis jawaban di sini…"
                                        className="field-input text-xs"
                                      />
                                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setAnsweringId(null);
                                            setAnswerDraft("");
                                          }}
                                          className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                                        >
                                          Batal
                                        </button>
                                        <button
                                          type="submit"
                                          disabled={isPending}
                                          className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                                        >
                                          {isPending ? "Menyimpan…" : "Simpan Jawaban"}
                                        </button>
                                      </div>
                                    </form>
                                  ) : hasAnswer ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAnsweringId(item.id);
                                        setAnswerDraft(item.content);
                                      }}
                                      title="Klik untuk ubah jawaban"
                                      className="mt-2 block w-full rounded-r-xl border-l-2 border-[var(--accent)] bg-[var(--accent-soft)]/45 px-3 py-2 text-left transition-colors hover:bg-[var(--accent-soft)]/70"
                                    >
                                      <span className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
                                        <span>Jawaban</span>
                                        <span className="font-medium normal-case tracking-normal opacity-80">Ketuk untuk ubah</span>
                                      </span>
                                      <span
                                        className={`mt-0.5 block whitespace-pre-line break-words text-xs leading-relaxed ${
                                          item.done ? "text-[var(--ink-faint)] line-through" : "text-[var(--ink)]"
                                        }`}
                                      >
                                        {item.content}
                                      </span>
                                    </button>
                                  ) : (
                                    <div className="mt-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAnsweringId(item.id);
                                          setAnswerDraft("");
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white"
                                      >
                                        <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                                        Jawab Cepat
                                      </button>
                                    </div>
                                  )
                                ) : item.content ? (
                                  <p
                                    className={`mt-1 whitespace-pre-line break-words text-xs leading-relaxed ${
                                      item.done ? "text-[var(--ink-faint)] line-through" : "text-[var(--ink-muted)]"
                                    }`}
                                  >
                                    {item.content}
                                  </p>
                                ) : null}
                                {item.phone ? (
                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    <span className="tabular text-xs font-medium text-[var(--ink)]">{item.phone}</span>
                                    {wa ? (
                                      <a
                                        href={wa}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="rounded-lg bg-[var(--ok-bg)] px-2.5 py-1 text-xs font-medium text-[var(--ok-ink)]"
                                      >
                                        WA
                                      </a>
                                    ) : null}
                                    {telDigits.length >= 6 ? (
                                      <a
                                        href={`tel:${telDigits}`}
                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                                      >
                                        <Phone className="h-3 w-3" aria-hidden="true" />
                                        Telepon
                                      </a>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center justify-end gap-0.5 border-t border-dashed border-[var(--border)] pt-2 sm:border-t-0 sm:pt-0">
                              {canReorder ? (
                                <div className="mr-auto inline-flex items-center gap-1.5 sm:mr-1 md:hidden">
                                  <button
                                    type="button"
                                    aria-label={`Geser naik ${item.title}`}
                                    disabled={idx === 0 || isPending}
                                    onClick={() => nudgeItem(section.slug, secItems, idx, -1)}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] disabled:opacity-35"
                                  >
                                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Geser turun ${item.title}`}
                                    disabled={idx === secItems.length - 1 || isPending}
                                    onClick={() => nudgeItem(section.slug, secItems, idx, 1)}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] disabled:opacity-35"
                                  >
                                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                </div>
                              ) : null}
                              {!checklistMode ? (
                                <button
                                  type="button"
                                  aria-label={item.done ? `Batal coret ${item.title}` : `Coret ${item.title}`}
                                  title={item.done ? "Batal coret" : "Coret (selesai)"}
                                  disabled={isPending}
                                  onClick={() =>
                                    startTransition(async () => {
                                      try {
                                        await toggleNoteDone(item.id, !item.done);
                                      } catch (e) {
                                        setError(e instanceof Error ? e.message : "Gagal memperbarui status.");
                                      }
                                    })
                                  }
                                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors md:h-8 md:w-8 ${
                                    item.done
                                      ? "bg-[var(--surface-subtle)] text-[var(--ink)]"
                                      : "text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                                  }`}
                                >
                                  <Strikethrough className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                aria-label={item.pinned ? `Lepas pin ${item.title}` : `Pin ${item.title}`}
                                title={item.pinned ? "Lepas pin penting" : "Tandai penting"}
                                disabled={isPending}
                                onClick={() =>
                                  startTransition(async () => {
                                    try {
                                      await toggleNotePinned(item.id, !item.pinned);
                                    } catch (e) {
                                      setError(e instanceof Error ? e.message : "Gagal mengubah pin.");
                                    }
                                  })
                                }
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors md:h-8 md:w-8 ${
                                  item.pinned
                                    ? "bg-[var(--warn-bg)] text-[var(--warn-ink)]"
                                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                                }`}
                              >
                                <Pin className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Ubah ${item.title}`}
                                onClick={() => openEditModal(item)}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] md:h-8 md:w-8"
                              >
                                <Pencil className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Hapus ${item.title}`}
                                disabled={isPending}
                                onClick={() => setPendingDelete({ type: "item", item })}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] md:h-8 md:w-8"
                              >
                                <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {/* Floating FAB */}
      {showFab ? (
        <button
          type="button"
          onClick={() => openCreateModal()}
          className="no-print fixed bottom-20 right-4 z-30 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-[var(--accent-hover)] lg:bottom-6 lg:right-8"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah Catatan</span>
        </button>
      ) : null}

      {/* Add / Edit Note Modal */}
      <Modal
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setCreateSectionSlug(null);
          setEditing(null);
        }}
        title={editing ? "Ubah Catatan" : "Tambah Catatan"}
      >
        <form
          key={editing?.id ?? (creating ? `new-${defaultSectionSlug}` : "closed")}
          action={handleSubmitItem}
          className="space-y-3.5"
        >
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          {editing ? <input type="hidden" name="done" value={editing.done ? "true" : "false"} /> : null}
          <input type="hidden" name="note_type" value={noteType} />

          <div>
            <span className="block text-xs font-medium text-[var(--ink-muted)]">Tipe Catatan</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Tipe catatan">
              {([
                { key: "text", label: "Catatan", desc: "Bebas + tanggal" },
                { key: "checklist", label: "Checklist", desc: "Bisa dicentang" },
                { key: "qna", label: "Q & A", desc: "Tanya jawab" },
              ] as const).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={noteType === opt.key}
                  onClick={() => setNoteType(opt.key)}
                  className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                    noteType === opt.key
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <span className="block text-xs font-semibold">{opt.label}</span>
                  <span className="block text-[10px] opacity-80">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Section
              <select name="section_slug" defaultValue={editing?.section_slug ?? defaultSectionSlug} className="field-input mt-1">
                {orderedSections.map((sec) => (
                  <option key={sec.slug} value={sec.slug}>
                    {sec.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              {noteType === "checklist" ? "Tanggal Target (opsional)" : "Tanggal (opsional)"}
              <input
                name="note_date"
                type="date"
                defaultValue={editing?.note_date ?? ""}
                className="field-input mt-1"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            {noteType === "qna" ? "Pertanyaan" : noteType === "checklist" ? "Item Checklist" : "Judul"}
            <input
              name="title"
              required
              autoFocus
              placeholder={
                noteType === "qna"
                  ? "Misal: Jam berapa vendor dekor mulai loading?"
                  : noteType === "checklist"
                    ? "Misal: Bawa janur dan penjor…"
                    : "Misal: Hasil meeting dengan WO"
              }
              defaultValue={editing?.title ?? ""}
              className="field-input mt-1"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            {noteType === "qna" ? "Jawaban (opsional — bisa diisi nanti 1 klik)" : "Isi / Catatan Detail"}
            <textarea
              name="content"
              rows={4}
              placeholder={
                noteType === "qna"
                  ? "Tulis jawaban jika sudah ada, atau kosongkan dulu…"
                  : "Tulis catatan bebas, alamat, atau detail perlengkapan…"
              }
              defaultValue={editing?.content ?? ""}
              className="field-input mt-1"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            No. HP / WA (opsional — untuk daftar darurat)
            <input name="phone" placeholder="0812… / 112 / 118" defaultValue={editing?.phone ?? ""} className="field-input mt-1" />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3 text-xs font-medium text-[var(--ink)]">
            <input
              name="pinned"
              type="checkbox"
              defaultChecked={editing?.pinned ?? false}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Tandai penting (tampil di atas)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setCreateSectionSlug(null);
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

      {/* Create Section Modal */}
      <Modal open={creatingSection} onClose={() => setCreatingSection(false)} title="Tambah Section Catatan">
        <form key={creatingSection ? "open" : "closed"} action={handleCreateSection} className="space-y-4">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Section
            <input
              name="label"
              required
              autoFocus
              placeholder="Misal: Daftar Bawaan Hari H, Kontak Keluarga…"
              className="field-input mt-1"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreatingSection(false)}
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {isPending ? "Menyimpan…" : "Simpan Section"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Sections Modal */}
      <Modal
        open={managingSections}
        onClose={() => {
          setManagingSections(false);
          setInlineSectionEditSlug(null);
        }}
        title="Kelola Section Catatan"
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--ink-muted)]">
            Ubah nama atau hapus section. Menghapus section akan menghapus seluruh catatan di dalamnya.
          </p>
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {orderedSections.map((sec) => {
              const cnt = itemCountBySection.get(sec.slug) ?? 0;
              const isEditing = inlineSectionEditSlug === sec.slug;
              return (
                <li key={sec.slug} className="px-3.5 py-2.5 text-sm">
                  {isEditing ? (
                    <form
                      action={(fd) => {
                        setError(null);
                        startTransition(async () => {
                          try {
                            await renameNoteSection(fd);
                            setInlineSectionEditSlug(null);
                          } catch (e) {
                            setError(e instanceof Error ? e.message : "Gagal mengubah nama section.");
                          }
                        });
                      }}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input type="hidden" name="slug" value={sec.slug} />
                      <input
                        name="label"
                        required
                        autoFocus
                        defaultValue={sec.label}
                        className="field-input min-w-0 flex-1 text-sm"
                      />
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInlineSectionEditSlug(null)}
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
                        <span className="font-medium text-[var(--ink)]">{sec.label}</span>
                        <span className="tabular ml-2 text-xs text-[var(--ink-faint)]">({cnt} item)</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Ubah section ${sec.label}`}
                          onClick={() => setInlineSectionEditSlug(sec.slug)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Ubah
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus section ${sec.label}`}
                          onClick={() => {
                            setManagingSections(false);
                            setInlineSectionEditSlug(null);
                            setPendingDelete({ type: "section", section: sec, count: cnt });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--danger-ink)] hover:bg-[var(--danger-bg)]"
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

      {/* Rename Section Modal */}
      <Modal open={renamingSection !== null} onClose={() => setRenamingSection(null)} title="Ubah Section Catatan">
        {renamingSection ? (
          <form key={renamingSection.slug} action={handleRenameSection} className="space-y-4">
            <input type="hidden" name="slug" value={renamingSection.slug} />
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Nama Section
              <input name="label" required autoFocus defaultValue={renamingSection.label} className="field-input mt-1" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenamingSection(null)}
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
        ) : null}
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={confirmInfo.title}
        message={confirmInfo.message}
        confirmLabel={confirmInfo.label}
        pending={isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
