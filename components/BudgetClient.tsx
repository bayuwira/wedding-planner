"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  CreditCard,
  FolderPlus,
  GripVertical,
  Link2,
  ListPlus,
  Pencil,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  bulkUpdateBudgetItems,
  createBudgetCategory,
  createBudgetPhase,
  deleteBudgetCategory,
  deleteBudgetItem,
  deleteBudgetItems,
  deleteBudgetPhase,
  markBudgetItemPaid,
  renameBudgetCategory,
  renameBudgetPhase,
  reorderBudgetCategories,
  reorderBudgetItems,
  saveBudgetItem,
} from "@/lib/actions";
import { activeBudgetItems, summarizeBudget } from "@/lib/calc";
import { formatIdr } from "@/lib/format";
import type {
  AdatOption,
  BudgetCategoryRecord,
  BudgetItem,
  BudgetPhase,
  BudgetPhaseRecord,
  OptionGroup,
  PaymentStatus,
  VendorPayment,
} from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { ModeToggle } from "./ModeToggle";
import { RupiahInput } from "./RupiahInput";
import { PaymentBadge } from "./StatusBadge";

const PHASE_COLOR_SWATCHES = [
  { hex: "#243b32", label: "Hijau Bali" },
  { hex: "#9a5b3c", label: "Terakota" },
  { hex: "#9c7624", label: "Emas" },
  { hex: "#4a5568", label: "Abu Batu" },
  { hex: "#6b4c7a", label: "Ungu" },
];

type PendingDeleteAction =
  | { type: "item"; item: BudgetItem }
  | { type: "bulk"; ids: number[] }
  | { type: "category"; phase: string; phaseLabel: string; name: string; count: number }
  | { type: "phase"; slug: string; label: string; itemCount: number };

function BudgetItemForm({
  editing,
  defaultPhase,
  defaultSection,
  phases,
  categoriesByPhase,
  parentCandidates,
  phaseLabelMap,
  adatOption,
  isPending,
  onSubmit,
  onCancel,
}: {
  editing: BudgetItem | null;
  defaultPhase: BudgetPhase;
  defaultSection?: string;
  phases: BudgetPhaseRecord[];
  categoriesByPhase: Map<string, string[]>;
  parentCandidates: BudgetItem[];
  phaseLabelMap: Map<string, string>;
  adatOption: AdatOption;
  isPending: boolean;
  onSubmit: (formData: FormData) => void;
  onCancel: () => void;
}) {
  const initialPhase = editing?.phase ?? defaultPhase;
  const [modalPhase, setModalPhase] = useState<BudgetPhase>(initialPhase);
  const availableCategories = categoriesByPhase.get(modalPhase) ?? ["Umum"];
  const [selectedSection, setSelectedSection] = useState<string>(() => {
    if (editing?.section) return editing.section;
    if (defaultSection && availableCategories.includes(defaultSection)) return defaultSection;
    return availableCategories[0] ?? "Umum";
  });
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState("");

  const [isIncluded, setIsIncluded] = useState<boolean>(editing?.included_in_id != null);
  const [includedInId, setIncludedInId] = useState<string>(
    editing?.included_in_id != null ? String(editing.included_in_id) : ""
  );
  const [unitPrice, setUnitPrice] = useState<number>(editing?.unit_price ?? 0);
  const [qty, setQty] = useState<number>(editing?.qty ?? 1);
  const estimatedPreview = isIncluded ? 0 : Math.max(0, unitPrice) * Math.max(0, qty);

  const defaultOptionGroup: OptionGroup =
    modalPhase === "adat"
      ? editing?.option_group && editing.option_group !== "all"
        ? editing.option_group
        : adatOption
      : "all";

  const handlePhaseChange = (nextPhase: string) => {
    setModalPhase(nextPhase);
    const nextCats = categoriesByPhase.get(nextPhase) ?? ["Umum"];
    setSelectedSection(nextCats[0] ?? "Umum");
    setCustomCategoryMode(false);
    setCustomCategoryName("");
  };

  const sectionValue = customCategoryMode ? customCategoryName.trim() : selectedSection;

  const groupedParents = useMemo(() => {
    const map = new Map<string, BudgetItem[]>();
    for (const item of parentCandidates) {
      if (editing && item.id === editing.id) continue;
      const pLabel = phaseLabelMap.get(item.phase) ?? item.phase;
      const key = `${pLabel} · ${item.section}`;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [parentCandidates, editing, phaseLabelMap]);

  return (
    <form action={onSubmit} className="space-y-3.5">
      {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
      <input type="hidden" name="option_group" value={defaultOptionGroup} />
      <input type="hidden" name="section" value={sectionValue} />
      {!isIncluded ? <input type="hidden" name="included_in_id" value="" /> : null}

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-[var(--ink-muted)]">
          Section / Fase
          <select
            name="phase"
            value={modalPhase}
            onChange={(e) => handlePhaseChange(e.target.value)}
            disabled={isIncluded}
            className="field-input mt-1 disabled:opacity-60"
          >
            {phases.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.label}
              </option>
            ))}
          </select>
          {isIncluded ? <input type="hidden" name="phase" value={modalPhase} /> : null}
        </label>

        {!isIncluded ? (
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Status
            <select name="status" defaultValue={editing?.status ?? "belum"} className="field-input mt-1">
              <option value="belum">Belum</option>
              <option value="dp">DP</option>
              <option value="lunas">Lunas</option>
            </select>
          </label>
        ) : (
          <div className="block text-xs font-medium text-[var(--ink-muted)]">
            Status
            <div className="mt-1 flex h-[38px] items-center rounded-xl border border-[var(--border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)]">
              Termasuk paket
            </div>
            <input type="hidden" name="status" value="lunas" />
          </div>
        )}
      </div>

      {!isIncluded ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="budget-category-select" className="text-xs font-medium text-[var(--ink-muted)]">
              Kategori / Sub-bagian
            </label>
            <button
              type="button"
              onClick={() => setCustomCategoryMode((v) => !v)}
              className="text-[11px] font-medium text-[var(--accent)] hover:underline"
            >
              {customCategoryMode ? "Pilih dari daftar" : "+ Ketik kategori baru"}
            </button>
          </div>
          {customCategoryMode ? (
            <input
              id="budget-category-select"
              required
              placeholder="Misal: D. DEKORASI TAMBAHAN"
              value={customCategoryName}
              onChange={(e) => setCustomCategoryName(e.target.value)}
              className="field-input"
            />
          ) : (
            <select
              id="budget-category-select"
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="field-input"
            >
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}
        </div>
      ) : null}

      <label className="block text-xs font-medium text-[var(--ink-muted)]">
        Nama Item
        <input name="name" required autoFocus defaultValue={editing?.name ?? ""} className="field-input mt-1" />
      </label>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/55 p-3">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-medium text-[var(--ink)]">
          <input
            type="checkbox"
            checked={isIncluded}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsIncluded(checked);
              if (!checked) setIncludedInId("");
            }}
            className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
          />
          <span>
            <span className="block font-semibold">Termasuk dalam paket item lain</span>
            <span className="mt-0.5 block font-normal text-[var(--ink-muted)]">
              Item otomatis ditempatkan tepat di bawah item induk dengan harga Rp 0.
            </span>
          </span>
        </label>

        {isIncluded ? (
          <label className="mt-2.5 block text-xs font-medium text-[var(--ink-muted)]">
            Pilih Item Induk / Paket
            <select
              name="included_in_id"
              required
              value={includedInId}
              onChange={(e) => setIncludedInId(e.target.value)}
              className="field-input mt-1"
            >
              <option value="">— Pilih item paket —</option>
              {groupedParents.map(([groupLabel, groupItems]) => (
                <optgroup key={groupLabel} label={groupLabel}>
                  {groupItems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatIdr(p.estimated_amount)})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {isIncluded ? (
        <>
          <input type="hidden" name="unit_price" value={0} />
          <input type="hidden" name="qty" value={1} />
          <input type="hidden" name="actual_amount" value={0} />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Harga Satuan
              <RupiahInput name="unit_price" value={unitPrice} onValueChange={setUnitPrice} />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Qty
              <input
                name="qty"
                type="number"
                min={0}
                value={qty}
                onChange={(e) => setQty(Math.max(0, Number(e.target.value) || 0))}
                className="field-input tabular mt-1"
              />
            </label>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2 text-xs">
            <span className="text-[var(--ink-muted)]">Total Estimasi</span>
            <span className="tabular font-semibold text-[var(--ink)]">{formatIdr(estimatedPreview)}</span>
          </div>

          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Aktual Dibayar
            <RupiahInput name="actual_amount" defaultValue={editing?.actual_amount ?? 0} />
          </label>
        </>
      )}

      <label className="block text-xs font-medium text-[var(--ink-muted)]">
        Catatan
        <textarea name="notes" rows={2} defaultValue={editing?.notes ?? ""} className="field-input mt-1" />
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
          disabled={isPending || (!isIncluded && !sectionValue)}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
        >
          {isPending ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
    </form>
  );
}

function BulkEditBudgetForm({
  selectedIds,
  selectedItems,
  phases,
  categoriesByPhase,
  parentCandidates,
  phaseLabelMap,
  defaultPhase,
  isPending,
  onSubmit,
  onCancel,
}: {
  selectedIds: number[];
  selectedItems: BudgetItem[];
  phases: BudgetPhaseRecord[];
  categoriesByPhase: Map<string, string[]>;
  parentCandidates: BudgetItem[];
  phaseLabelMap: Map<string, string>;
  defaultPhase: BudgetPhase;
  isPending: boolean;
  onSubmit: (formData: FormData) => void;
  onCancel: () => void;
}) {
  const [includedMode, setIncludedMode] = useState<"keep" | "link" | "unlink">("keep");
  const [includedInId, setIncludedInId] = useState("");
  const [moveSection, setMoveSection] = useState(false);
  const [targetPhase, setTargetPhase] = useState<string>(defaultPhase);
  const availableCategories = categoriesByPhase.get(targetPhase) ?? ["Umum"];
  const [targetCategory, setTargetCategory] = useState<string>(availableCategories[0] ?? "Umum");
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState("");
  const [statusMode, setStatusMode] = useState<"keep" | "belum" | "dp" | "lunas">("keep");

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const hasLinkedSelected = selectedItems.some((i) => i.included_in_id != null);

  const groupedParents = useMemo(() => {
    const map = new Map<string, BudgetItem[]>();
    for (const item of parentCandidates) {
      if (selectedIdSet.has(item.id)) continue;
      const pLabel = phaseLabelMap.get(item.phase) ?? item.phase;
      const key = `${pLabel} · ${item.section}`;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [parentCandidates, selectedIdSet, phaseLabelMap]);

  const sectionValue = customCategoryMode ? customCategoryName.trim() : targetCategory;
  const hasChange =
    includedMode === "link"
      ? includedInId !== ""
      : includedMode === "unlink" ||
        (moveSection && Boolean(sectionValue)) ||
        statusMode !== "keep";

  return (
    <form action={onSubmit} className="space-y-4">
      <input type="hidden" name="ids" value={selectedIds.join(",")} />
      <input type="hidden" name="section" value={moveSection && includedMode !== "link" ? sectionValue : ""} />
      {!moveSection || includedMode === "link" ? <input type="hidden" name="phase" value="" /> : null}
      <input type="hidden" name="option_group" value="keep" />
      {includedMode === "link" ? <input type="hidden" name="status" value="keep" /> : null}

      <div className="rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink-muted)]">
        <span className="font-semibold text-[var(--ink)]">{selectedIds.length} item: </span>
        {selectedItems
          .slice(0, 3)
          .map((i) => i.name)
          .join(", ")}
        {selectedItems.length > 3 ? ` (+${selectedItems.length - 3} lainnya)` : ""}
      </div>

      {/* Group into another item (bundling) */}
      <div className="space-y-2 rounded-xl border border-[var(--border)] p-3">
        <label className="block text-xs font-semibold text-[var(--ink)]">
          Paket / Bundling Item
          <select
            name="included_mode"
            value={includedMode}
            onChange={(e) => setIncludedMode(e.target.value as "keep" | "link" | "unlink")}
            className="field-input mt-1 font-normal"
          >
            <option value="keep">Biarkan seperti sekarang</option>
            <option value="link">Masukkan ke dalam paket item lain (Rp 0)</option>
            {hasLinkedSelected ? <option value="unlink">Lepas dari paket (jadikan item mandiri)</option> : null}
          </select>
        </label>

        {includedMode === "link" ? (
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Pilih Item Induk / Paket
            <select
              name="included_in_id"
              required
              value={includedInId}
              onChange={(e) => setIncludedInId(e.target.value)}
              className="field-input mt-1"
            >
              <option value="">— Pilih item paket —</option>
              {groupedParents.map(([groupLabel, groupItems]) => (
                <optgroup key={groupLabel} label={groupLabel}>
                  {groupItems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatIdr(p.estimated_amount)})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <span className="mt-1 block text-[11px] font-normal text-[var(--ink-faint)]">
              Semua item terpilih akan otomatis pindah ke bawah item induk dengan harga Rp 0.
            </span>
          </label>
        ) : null}
      </div>

      {/* Move / Group to Section & Category */}
      {includedMode !== "link" ? (
        <div className="space-y-3 rounded-xl border border-[var(--border)] p-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink)]">
            <input
              name="move_section"
              type="checkbox"
              checked={moveSection}
              onChange={(e) => setMoveSection(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>Pindah / Kelompokkan ke Section & Kategori</span>
          </label>

          {moveSection ? (
            <div className="space-y-3 pt-1">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Section / Fase Tujuan
                <select
                  name="phase"
                  value={targetPhase}
                  onChange={(e) => {
                    const nextP = e.target.value;
                    setTargetPhase(nextP);
                    const nextCats = categoriesByPhase.get(nextP) ?? ["Umum"];
                    setTargetCategory(nextCats[0] ?? "Umum");
                    setCustomCategoryMode(false);
                    setCustomCategoryName("");
                  }}
                  className="field-input mt-1"
                >
                  {phases.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="bulk-cat-select" className="text-xs font-medium text-[var(--ink-muted)]">
                    Kategori / Sub-bagian Tujuan
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomCategoryMode((v) => !v)}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                  >
                    {customCategoryMode ? "Pilih dari daftar" : "+ Ketik kategori baru"}
                  </button>
                </div>
                {customCategoryMode ? (
                  <input
                    id="bulk-cat-select"
                    required
                    placeholder="Misal: D. DEKORASI TAMBAHAN"
                    value={customCategoryName}
                    onChange={(e) => setCustomCategoryName(e.target.value)}
                    className="field-input"
                  />
                ) : (
                  <select
                    id="bulk-cat-select"
                    value={targetCategory}
                    onChange={(e) => setTargetCategory(e.target.value)}
                    className="field-input"
                  >
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Bulk status & Adat option */}
      {includedMode !== "link" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Ubah Status Pembayaran
            <select
              name="status"
              value={statusMode}
              onChange={(e) => setStatusMode(e.target.value as "keep" | "belum" | "dp" | "lunas")}
              className="field-input mt-1"
            >
              <option value="keep">Biarkan seperti sekarang</option>
              <option value="belum">Belum</option>
              <option value="dp">DP</option>
              <option value="lunas">Lunas (samakan aktual jika Rp 0)</option>
            </select>
          </label>
        </div>
      ) : null}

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
          disabled={isPending || !hasChange}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
        >
          {isPending ? "Menyimpan…" : `Terapkan ke ${selectedIds.length} Item`}
        </button>
      </div>
    </form>
  );
}

/** Order items in a category so children sit immediately below their parent. */
function buildNestedCategoryOrder(groupItems: BudgetItem[]): BudgetItem[] {
  const byId = new Map(groupItems.map((i) => [i.id, i]));
  const childrenMap = new Map<number, BudgetItem[]>();
  const topLevel: BudgetItem[] = [];

  for (const item of groupItems) {
    if (item.included_in_id != null && byId.has(item.included_in_id)) {
      const list = childrenMap.get(item.included_in_id) ?? [];
      list.push(item);
      childrenMap.set(item.included_in_id, list);
    } else {
      topLevel.push(item);
    }
  }

  const ordered: BudgetItem[] = [];
  for (const parent of topLevel) {
    ordered.push(parent);
    const kids = childrenMap.get(parent.id);
    if (kids) ordered.push(...kids);
  }
  return ordered;
}

export function BudgetClient({
  items,
  phases,
  categories,
  adatOption,
  payments = [],
}: {
  items: BudgetItem[];
  phases: BudgetPhaseRecord[];
  categories: BudgetCategoryRecord[];
  adatOption: AdatOption;
  payments?: VendorPayment[];
}) {
  const [phase, setPhase] = useState<BudgetPhase | "all">("all");
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());

  // Optimistic local ordering per category key (`phase::section`) and category ordering per phase
  const [optimisticOrder, setOptimisticOrder] = useState<Record<string, number[]>>({});
  const [optimisticCategoryOrder, setOptimisticCategoryOrder] = useState<Record<string, string[]>>({});
  const [armedDragId, setArmedDragId] = useState<number | null>(null);
  const [draggingInfo, setDraggingInfo] = useState<{
    id: number;
    groupKey: string;
    parentId: number | null;
  } | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);
  const [armedCategoryKey, setArmedCategoryKey] = useState<string | null>(null);
  const [draggingCategory, setDraggingCategory] = useState<{
    key: string;
    phase: string;
    name: string;
  } | null>(null);
  const [dragOverCategoryKey, setDragOverCategoryKey] = useState<string | null>(null);

  const [editing, setEditing] = useState<BudgetItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [createContext, setCreateContext] = useState<{ phase: string; section?: string } | null>(null);
  const [creatingPhase, setCreatingPhase] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [bulkEditing, setBulkEditing] = useState(false);
  const [renamingPhase, setRenamingPhase] = useState<BudgetPhaseRecord | null>(null);
  const [renamingCategory, setRenamingCategory] = useState<{ phase: string; phaseLabel: string; name: string } | null>(null);
  const [managingStructure, setManagingStructure] = useState(false);
  const [inlineStructureEdit, setInlineStructureEdit] = useState<
    | { type: "phase"; slug: string; label: string; color: string }
    | { type: "category"; phase: string; oldName: string }
    | null
  >(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Floating "+ Tambah Item" FAB appears when top action header scrolls out of view
  const topHeaderRef = useRef<HTMLDivElement>(null);
  const [showFab, setShowFab] = useState(false);
  useEffect(() => {
    const el = topHeaderRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setShowFab(!entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const summary = useMemo(() => summarizeBudget(items, adatOption, phases), [items, adatOption, phases]);

  const phaseLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of phases) map.set(p.slug, p.label);
    return map;
  }, [phases]);

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const linkedPaymentByItemId = useMemo(() => {
    const map = new Map<number, VendorPayment>();
    for (const p of payments) {
      if (p.budget_item_id != null) map.set(p.budget_item_id, p);
    }
    return map;
  }, [payments]);

  const childrenByParentId = useMemo(() => {
    const map = new Map<number, BudgetItem[]>();
    const active = activeBudgetItems(items, adatOption);
    for (const item of active) {
      if (item.included_in_id != null) {
        const list = map.get(item.included_in_id) ?? [];
        list.push(item);
        map.set(item.included_in_id, list);
      }
    }
    return map;
  }, [items, adatOption]);

  const parentCandidates = useMemo(
    () => activeBudgetItems(items, adatOption).filter((i) => i.included_in_id == null),
    [items, adatOption]
  );

  const categoriesByPhase = useMemo(() => {
    const map = new Map<string, string[]>();
    const addUnique = (p: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const list = map.get(p) ?? [];
      if (!list.includes(trimmed)) list.push(trimmed);
      map.set(p, list);
    };
    for (const p of phases) map.set(p.slug, []);
    for (const c of categories) addUnique(c.phase, c.name);
    for (const item of items) addUnique(item.phase, item.section);
    for (const [slug, list] of map.entries()) {
      const override = optimisticCategoryOrder[slug];
      if (override && override.length > 0) {
        const orderIndex = new Map(override.map((name, idx) => [name, idx]));
        list.sort((a, b) => (orderIndex.get(a) ?? 9999) - (orderIndex.get(b) ?? 9999));
      }
      if (list.length === 0) list.push("Umum");
      map.set(slug, list);
    }
    return map;
  }, [phases, categories, items, optimisticCategoryOrder]);

  const phaseOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    phases.forEach((p, idx) => map.set(p.slug, idx));
    return map;
  }, [phases]);

  const categoryOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const [p, list] of categoriesByPhase.entries()) {
      list.forEach((name, idx) => map.set(`${p}::${name}`, idx));
    }
    return map;
  }, [categoriesByPhase]);

  const categoryItemCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      const key = `${item.phase}::${item.section}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const phaseItemCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.phase, (map.get(item.phase) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const selectedSummary = useMemo(() => {
    if (phase === "all") {
      return {
        label: "Semua Section",
        estimated: summary.totalEstimated,
        actual: summary.totalActual,
        remaining: summary.totalRemaining,
        itemCount: summary.phases.reduce((sum, p) => sum + p.itemCount, 0),
      };
    }
    const found = summary.phases.find((p) => p.phase === phase);
    return {
      label: found?.label ?? phaseLabelMap.get(phase) ?? phase,
      estimated: found?.estimated ?? 0,
      actual: found?.actual ?? 0,
      remaining: found?.remaining ?? 0,
      itemCount: found?.itemCount ?? 0,
    };
  }, [phase, summary, phaseLabelMap]);

  const hasSubFilters = statusFilter !== "all" || query.trim() !== "";
  const hasFilters = phase !== "all" || hasSubFilters;
  const canReorder = reorderMode && statusFilter === "all" && query.trim() === "";

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = new Map<
      string,
      { key: string; phase: BudgetPhase; section: string; items: BudgetItem[]; est: number; act: number }
    >();

    for (const item of items) {
      if (item.phase === "adat" && item.option_group !== "all" && item.option_group !== adatOption) continue;
      if (phase !== "all" && item.phase !== phase) continue;
      if (statusFilter !== "all" && item.status !== statusFilter) continue;
      if (q && !`${item.name} ${item.section} ${item.notes}`.toLowerCase().includes(q)) continue;

      const key = `${item.phase}::${item.section}`;
      let g = groups.get(key);
      if (!g) {
        g = { key, phase: item.phase, section: item.section, items: [], est: 0, act: 0 };
        groups.set(key, g);
      }
      g.items.push(item);
      if (item.included_in_id == null) {
        g.est += Number(item.estimated_amount ?? item.unit_price * item.qty);
        g.act += Number(item.actual_amount ?? 0);
      }
    }

    return Array.from(groups.values())
      .sort((a, b) => {
        const pa = phaseOrderMap.get(a.phase) ?? 9999;
        const pb = phaseOrderMap.get(b.phase) ?? 9999;
        if (pa !== pb) return pa - pb;
        const ca = categoryOrderMap.get(a.key) ?? 9999;
        const cb = categoryOrderMap.get(b.key) ?? 9999;
        if (ca !== cb) return ca - cb;
        return a.section.localeCompare(b.section, "id");
      })
      .map((g) => {
        const overrideIds = optimisticOrder[g.key];
        let baseItems = g.items;
        if (overrideIds && overrideIds.length === g.items.length) {
          const orderIndex = new Map(overrideIds.map((id, idx) => [id, idx]));
          baseItems = [...g.items].sort((a, b) => (orderIndex.get(a.id) ?? 9999) - (orderIndex.get(b.id) ?? 9999));
        }
        return { ...g, items: buildNestedCategoryOrder(baseItems) };
      });
  }, [items, adatOption, phase, statusFilter, query, optimisticOrder, phaseOrderMap, categoryOrderMap]);

  const visibleIds = useMemo(() => sections.flatMap((s) => s.items.map((i) => i.id)), [sections]);
  const selectedVisibleIds = useMemo(() => visibleIds.filter((id) => selectedIds.has(id)), [visibleIds, selectedIds]);
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length;
  const allCollapsed = sections.length > 0 && sections.every((s) => collapsed.has(s.key));

  const persistPhaseCategoryOrder = (phaseSlug: string, nextNames: string[]) => {
    setOptimisticCategoryOrder((prev) => ({ ...prev, [phaseSlug]: nextNames }));
    setError(null);
    startTransition(async () => {
      try {
        await reorderBudgetCategories(phaseSlug, nextNames);
        setOptimisticCategoryOrder((prev) => {
          const next = { ...prev };
          delete next[phaseSlug];
          return next;
        });
      } catch (e) {
        setOptimisticCategoryOrder((prev) => {
          const next = { ...prev };
          delete next[phaseSlug];
          return next;
        });
        setError(e instanceof Error ? e.message : "Gagal menyimpan urutan kategori.");
      }
    });
  };

  const moveCategoryInPhase = (phaseSlug: string, sourceName: string, targetName: string) => {
    if (sourceName === targetName) return;
    const list = [...(categoriesByPhase.get(phaseSlug) ?? [])];
    const sIdx = list.indexOf(sourceName);
    const tIdx = list.indexOf(targetName);
    if (sIdx < 0 || tIdx < 0) return;
    const [moved] = list.splice(sIdx, 1);
    list.splice(tIdx, 0, moved);
    persistPhaseCategoryOrder(phaseSlug, list);
  };

  const nudgeCategory = (phaseSlug: string, visiblePhaseSections: typeof sections, currentName: string, direction: -1 | 1) => {
    const idx = visiblePhaseSections.findIndex((s) => s.section === currentName);
    const target = visiblePhaseSections[idx + direction];
    if (!target) return;
    moveCategoryInPhase(phaseSlug, currentName, target.section);
  };

  const persistCategoryOrder = (groupKey: string, nextOrderedItems: BudgetItem[]) => {
    const orderedIds = nextOrderedItems.map((i) => i.id);
    setOptimisticOrder((prev) => ({ ...prev, [groupKey]: orderedIds }));
    setError(null);
    startTransition(async () => {
      try {
        await reorderBudgetItems(orderedIds);
        setOptimisticOrder((prev) => {
          const next = { ...prev };
          delete next[groupKey];
          return next;
        });
      } catch (e) {
        setOptimisticOrder((prev) => {
          const next = { ...prev };
          delete next[groupKey];
          return next;
        });
        setError(e instanceof Error ? e.message : "Gagal menyimpan urutan item.");
      }
    });
  };

  /** Reorders a top-level item (plus its nested children as one block) or sibling child within its parent. */
  const moveItemInGroup = (groupKey: string, groupItems: BudgetItem[], sourceId: number, targetId: number) => {
    if (sourceId === targetId) return;
    const byId = new Map(groupItems.map((i) => [i.id, i]));
    const source = byId.get(sourceId);
    const target = byId.get(targetId);
    if (!source || !target) return;

    const sourceParent = source.included_in_id != null && byId.has(source.included_in_id) ? source.included_in_id : null;
    const targetParent = target.included_in_id != null && byId.has(target.included_in_id) ? target.included_in_id : null;

    if (sourceParent !== null) {
      // Child can only reorder among siblings of the same parent
      if (targetParent !== sourceParent) return;
      const next = [...groupItems];
      const sIdx = next.findIndex((i) => i.id === sourceId);
      const tIdx = next.findIndex((i) => i.id === targetId);
      if (sIdx < 0 || tIdx < 0) return;
      const [moved] = next.splice(sIdx, 1);
      next.splice(tIdx, 0, moved);
      persistCategoryOrder(groupKey, next);
      return;
    }

    // Source is top-level: move its block (parent + children) before/after target's top-level block
    const targetTopId = targetParent ?? targetId;
    if (sourceId === targetTopId) return;

    const blocks: BudgetItem[][] = [];
    const childMap = new Map<number, BudgetItem[]>();
    const topItems: BudgetItem[] = [];
    for (const item of groupItems) {
      if (item.included_in_id != null && byId.has(item.included_in_id)) {
        const list = childMap.get(item.included_in_id) ?? [];
        list.push(item);
        childMap.set(item.included_in_id, list);
      } else {
        topItems.push(item);
      }
    }
    for (const top of topItems) {
      blocks.push([top, ...(childMap.get(top.id) ?? [])]);
    }

    const sBlockIdx = blocks.findIndex((b) => b[0].id === sourceId);
    const tBlockIdx = blocks.findIndex((b) => b[0].id === targetTopId);
    if (sBlockIdx < 0 || tBlockIdx < 0 || sBlockIdx === tBlockIdx) return;

    const [movedBlock] = blocks.splice(sBlockIdx, 1);
    blocks.splice(tBlockIdx, 0, movedBlock);
    persistCategoryOrder(groupKey, blocks.flat());
  };

  const nudgeItem = (groupKey: string, groupItems: BudgetItem[], item: BudgetItem, direction: -1 | 1) => {
    const byId = new Map(groupItems.map((i) => [i.id, i]));
    const parentId = item.included_in_id != null && byId.has(item.included_in_id) ? item.included_in_id : null;
    const peers = groupItems.filter((i) => {
      const p = i.included_in_id != null && byId.has(i.included_in_id) ? i.included_in_id : null;
      return p === parentId;
    });
    const idx = peers.findIndex((p) => p.id === item.id);
    const target = peers[idx + direction];
    if (!target) return;
    moveItemInGroup(groupKey, groupItems, item.id, target.id);
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(visibleIds));
  };

  const toggleSelectGroup = (groupItems: BudgetItem[]) => {
    const groupIds = groupItems.map((i) => i.id);
    const allGroupSelected = groupIds.length > 0 && groupIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of groupIds) {
        if (allGroupSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSection = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAllSections = () => {
    if (allCollapsed) setCollapsed(new Set());
    else setCollapsed(new Set(sections.map((s) => s.key)));
  };

  const handleMarkPaid = (item: BudgetItem) => {
    setError(null);
    startTransition(async () => {
      try {
        await markBudgetItemPaid(item.id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menandai lunas.");
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const action = pendingDelete;
    setError(null);
    startTransition(async () => {
      try {
        if (action.type === "item") {
          await deleteBudgetItem(action.item.id);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(action.item.id);
            return next;
          });
        } else if (action.type === "bulk") {
          await deleteBudgetItems(action.ids);
          setSelectedIds(new Set());
        } else if (action.type === "category") {
          await deleteBudgetCategory(action.phase, action.name);
          setSelectedIds(new Set());
        } else if (action.type === "phase") {
          await deleteBudgetPhase(action.slug);
          if (phase === action.slug) setPhase("all");
          setSelectedIds(new Set());
        }
        setPendingDelete(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus data.");
      }
    });
  };

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveBudgetItem(formData);
        setCreating(false);
        setCreateContext(null);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan item.");
      }
    });
  };

  const handleCreatePhase = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await createBudgetPhase(formData);
        setCreatingPhase(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menambah section.");
      }
    });
  };

  const handleCreateCategory = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await createBudgetCategory(formData);
        setCreatingCategory(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menambah kategori.");
      }
    });
  };

  const handleRenamePhase = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await renameBudgetPhase(formData);
        setRenamingPhase(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal mengubah nama section.");
      }
    });
  };

  const handleRenameCategory = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await renameBudgetCategory(formData);
        setRenamingCategory(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal mengubah nama kategori.");
      }
    });
  };

  const handleBulkEdit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await bulkUpdateBudgetItems(formData);
        setBulkEditing(false);
        setSelectedIds(new Set());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal memperbarui item terpilih.");
      }
    });
  };

  const openCreateModal = (ctx?: { phase: string; section?: string }) => {
    setCreateContext(ctx ?? null);
    setCreating(true);
  };

  const modalOpen = creating || editing !== null;
  const defaultModalPhase = createContext?.phase ?? (phase === "all" ? (phases[0]?.slug ?? "resepsi") : phase);

  const confirmDialogInfo = useMemo(() => {
    if (!pendingDelete) return { title: "", message: "", label: "Ya, Hapus" };
    if (pendingDelete.type === "item") {
      return {
        title: "Hapus Item Anggaran",
        message: `Yakin ingin menghapus "${pendingDelete.item.name}" dari daftar anggaran?`,
        label: "Ya, Hapus",
      };
    }
    if (pendingDelete.type === "bulk") {
      return {
        title: "Hapus Item Terpilih",
        message: `Yakin ingin menghapus ${pendingDelete.ids.length} item yang dipilih? Tindakan ini tidak dapat dibatalkan.`,
        label: `Hapus ${pendingDelete.ids.length} Item`,
      };
    }
    if (pendingDelete.type === "category") {
      return {
        title: "Hapus Kategori / Sub-bagian",
        message: `Hapus kategori "${pendingDelete.name}" (${pendingDelete.phaseLabel})? Semua ${pendingDelete.count} item di bawah kategori ini juga akan terhapus.`,
        label: "Ya, Hapus Kategori",
      };
    }
    return {
      title: "Hapus Section",
      message: `Hapus section "${pendingDelete.label}"? Semua kategori dan ${pendingDelete.itemCount} item di dalam section ini juga akan terhapus permanen.`,
      label: "Ya, Hapus Section",
    };
  }, [pendingDelete]);

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div ref={topHeaderRef} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Anggaran Detail</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Kelola section, kategori, urutan item, paket bundling, dan sinkronisasi pembayaran.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreatingPhase(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            <FolderPlus className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            + Section
          </button>
          <button
            type="button"
            onClick={() => setCreatingCategory(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            <ListPlus className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            + Kategori
          </button>
          <button
            type="button"
            onClick={() => setManagingStructure(true)}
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
            Tambah Item
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      {/* Summary strip */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
          <span className="text-xs font-semibold text-[var(--ink)]">
            Total {selectedSummary.label}
          </span>
          <span className="tabular text-[11px] text-[var(--ink-faint)]">
            {selectedSummary.itemCount} item
          </span>
        </div>
        <div className="flex flex-col gap-2 sm:grid sm:grid-cols-3 sm:gap-3">
          <div className="flex items-baseline justify-between gap-3 sm:block">
            <p className="text-xs text-[var(--ink-muted)]">Estimasi</p>
            <p className="tabular whitespace-nowrap text-sm font-semibold text-[var(--ink)] sm:mt-0.5 sm:text-base">
              {formatIdr(selectedSummary.estimated)}
            </p>
          </div>
          <div className="flex items-baseline justify-between gap-3 sm:block">
            <p className="text-xs text-[var(--ink-muted)]">Aktual</p>
            <p className="tabular whitespace-nowrap text-sm font-semibold text-[var(--ok-ink)] sm:mt-0.5 sm:text-base">
              {formatIdr(selectedSummary.actual)}
            </p>
          </div>
          <div className="flex items-baseline justify-between gap-3 sm:block">
            <p className="text-xs text-[var(--ink-muted)]">Sisa</p>
            <p className="tabular whitespace-nowrap text-sm font-semibold text-[var(--ink)] sm:mt-0.5 sm:text-base">
              {formatIdr(selectedSummary.remaining)}
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
          <button
            type="button"
            onClick={() => setPhase("all")}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              phase === "all"
                ? "bg-[var(--accent)] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            Semua
          </button>
          {phases.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => setPhase(p.slug)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                phase === p.slug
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
            activeDot={hasSubFilters}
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
                ["all", "Semua status"],
                ["belum", "Belum"],
                ["dp", "DP"],
                ["lunas", "Lunas"],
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

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari item…"
                suppressHydrationWarning
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Bulk select + Collapse all toolbar */}
      {sections.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--ink)]">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                suppressHydrationWarning
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>Pilih semua item ({visibleIds.length})</span>
            </label>
            {canReorder ? (
              <span className="hidden text-[11px] text-[var(--ink-faint)] md:inline">
                · Seret ikon ⋮⋮ untuk ubah urutan dalam kategori
              </span>
            ) : null}
          </div>
          {sections.length > 1 ? (
            <button
              type="button"
              onClick={toggleAllSections}
              className="font-medium text-[var(--accent)] hover:underline"
            >
              {allCollapsed ? "Buka semua kategori" : "Tutup semua kategori"}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Bulk action bar */}
      {selectedVisibleIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-3">
          <span className="tabular text-sm font-semibold text-[var(--accent)]">
            {selectedVisibleIds.length} item dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => setBulkEditing(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Ubah / Kelompokkan ({selectedVisibleIds.length})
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

      {/* Grouped collapsible sections */}
      {sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--ink-muted)]">
          <p>Tidak ada item yang cocok dengan filter saat ini.</p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setPhase("all");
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
        <div className="space-y-4">
          {sections.map((group) => {
            const isCollapsed = collapsed.has(group.key);
            const allGroupSelected = group.items.length > 0 && group.items.every((i) => selectedIds.has(i.id));
            const phaseLabel = phaseLabelMap.get(group.phase) ?? group.phase;
            const groupById = new Map(group.items.map((i) => [i.id, i]));
            const visiblePhaseSections = sections.filter((s) => s.phase === group.phase);
            const phaseCatIdx = visiblePhaseSections.findIndex((s) => s.key === group.key);
            const canReorderCategory = canReorder && visiblePhaseSections.length > 1;
            const isFirstCategory = phaseCatIdx <= 0;
            const isLastCategory = phaseCatIdx === visiblePhaseSections.length - 1;
            const isCategoryDragTarget = dragOverCategoryKey === group.key && draggingCategory?.key !== group.key;

            return (
              <section
                key={group.key}
                draggable={canReorderCategory && armedCategoryKey === group.key}
                onDragStart={(e) => {
                  if (!canReorderCategory || draggingInfo) return;
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", group.key);
                  setDraggingCategory({ key: group.key, phase: group.phase, name: group.section });
                }}
                onDragOver={(e) => {
                  if (!canReorderCategory || !draggingCategory || draggingCategory.phase !== group.phase) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverCategoryKey !== group.key) setDragOverCategoryKey(group.key);
                }}
                onDrop={(e) => {
                  if (!canReorderCategory || !draggingCategory || draggingCategory.phase !== group.phase) return;
                  e.preventDefault();
                  moveCategoryInPhase(group.phase, draggingCategory.name, group.section);
                  setDraggingCategory(null);
                  setDragOverCategoryKey(null);
                  setArmedCategoryKey(null);
                }}
                onDragEnd={() => {
                  setDraggingCategory(null);
                  setDragOverCategoryKey(null);
                  setArmedCategoryKey(null);
                }}
                className={`overflow-hidden rounded-2xl border bg-[var(--surface)] ${
                  isCategoryDragTarget ? "border-[var(--accent)] ring-2 ring-[var(--accent)]" : "border-[var(--border)]"
                }`}
              >
                <div
                  className={`flex flex-col gap-2 bg-[var(--surface-subtle)]/60 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 ${
                    !isCollapsed ? "border-b border-[var(--border)]" : ""
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                    {canReorderCategory ? (
                      <button
                        type="button"
                        aria-label={`Seret untuk ubah urutan kategori ${group.section}`}
                        title="Seret untuk ubah urutan kategori"
                        onPointerDown={() => setArmedCategoryKey(group.key)}
                        onPointerUp={() => setArmedCategoryKey(null)}
                        className="hidden h-8 w-7 shrink-0 cursor-grab items-center justify-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--surface)] hover:text-[var(--ink)] active:cursor-grabbing md:inline-flex"
                      >
                        <GripVertical className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleSection(group.key)}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left transition-opacity hover:opacity-80 sm:items-center"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-muted)] sm:mt-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-muted)] sm:mt-0" aria-hidden="true" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-faint)]">
                            {phaseLabel}
                          </span>
                          <span className="tabular rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                            {group.items.length} item
                          </span>
                        </div>
                        <h2 className="break-words text-sm font-semibold leading-snug text-[var(--ink)] sm:truncate">{group.section}</h2>
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pl-6 sm:shrink-0 sm:justify-end sm:pl-0">
                    <div className="tabular text-left text-xs text-[var(--ink-muted)] sm:text-right">
                      <span className="font-semibold text-[var(--ink)]">{formatIdr(group.act)}</span>
                      <span className="mx-1">/</span>
                      <span>{formatIdr(group.est)}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                      {canReorderCategory ? (
                        <div className="inline-flex items-center gap-0.5 md:hidden">
                          <button
                            type="button"
                            aria-label={`Geser naik kategori ${group.section}`}
                            disabled={isFirstCategory || isPending}
                            onClick={() => nudgeCategory(group.phase, visiblePhaseSections, group.section, -1)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] active:bg-[var(--surface-subtle)] disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Geser turun kategori ${group.section}`}
                            disabled={isLastCategory || isPending}
                            onClick={() => nudgeCategory(group.phase, visiblePhaseSections, group.section, 1)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] active:bg-[var(--surface-subtle)] disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openCreateModal({ phase: group.phase, section: group.section })}
                        aria-label={`Tambah item ke ${group.section}`}
                        title={`Tambah item ke "${group.section}"`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Item</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Ubah nama kategori ${group.section}`}
                        title={`Ubah nama kategori "${group.section}"`}
                        disabled={isPending}
                        onClick={() =>
                          setRenamingCategory({
                            phase: group.phase,
                            phaseLabel,
                            name: group.section,
                          })
                        }
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus kategori ${group.section}`}
                        title={`Hapus kategori "${group.section}" beserta isinya`}
                        disabled={isPending}
                        onClick={() =>
                          setPendingDelete({
                            type: "category",
                            phase: group.phase,
                            phaseLabel,
                            name: group.section,
                            count: categoryItemCounts.get(group.key) ?? group.items.length,
                          })
                        }
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {!isCollapsed ? (
                  <div className="ledger-scroll" tabIndex={0} role="region" aria-label={group.section}>
                    <table className="ledger-table stackable w-full">
                      <thead>
                        <tr>
                          {canReorder ? <th className="hidden w-9 pl-3 pr-0 md:table-cell" aria-label="Urutan" /> : null}
                          <th className={`w-12 ${canReorder ? "pl-4 md:pl-3" : "pl-4"}`}>
                            <input
                              type="checkbox"
                              aria-label={`Pilih semua di ${group.section}`}
                              checked={allGroupSelected}
                              onChange={() => toggleSelectGroup(group.items)}
                              suppressHydrationWarning
                              className="h-4 w-4 align-middle accent-[var(--accent)]"
                            />
                          </th>
                          <th>Item</th>
                          <th className="whitespace-nowrap">Harga</th>
                          <th className="w-12 whitespace-nowrap">Qty</th>
                          <th className="whitespace-nowrap">Estimasi</th>
                          <th className="whitespace-nowrap">Aktual</th>
                          <th className="w-24 whitespace-nowrap">Status</th>
                          <th className="w-28 pr-4 whitespace-nowrap">Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.items.map((item) => {
                          const parentInGroup =
                            item.included_in_id != null && groupById.has(item.included_in_id)
                              ? groupById.get(item.included_in_id)
                              : undefined;
                          const isNestedChild = parentInGroup !== undefined;
                          const parentItem = item.included_in_id != null ? itemById.get(item.included_in_id) : undefined;
                          const isIncluded = item.included_in_id != null;
                          const children = childrenByParentId.get(item.id) ?? [];
                          const linkedPayment = linkedPaymentByItemId.get(item.id);
                          const isSelected = selectedIds.has(item.id);
                          const isDragTarget = dragOverId === item.id && draggingInfo?.id !== item.id;

                          const peerParentId = isNestedChild ? parentInGroup.id : null;
                          const peers = group.items.filter((i) => {
                            const p = i.included_in_id != null && groupById.has(i.included_in_id) ? i.included_in_id : null;
                            return p === peerParentId;
                          });
                          const peerIdx = peers.findIndex((p) => p.id === item.id);
                          const isFirstPeer = peerIdx <= 0;
                          const isLastPeer = peerIdx === peers.length - 1;

                          return (
                            <tr
                              key={item.id}
                              draggable={canReorder && armedDragId === item.id}
                              onDragStart={(e) => {
                                e.stopPropagation();
                                if (!canReorder) return;
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", String(item.id));
                                setDraggingInfo({
                                  id: item.id,
                                  groupKey: group.key,
                                  parentId: peerParentId,
                                });
                              }}
                              onDragOver={(e) => {
                                if (!canReorder || draggingCategory) return;
                                if (!draggingInfo || draggingInfo.groupKey !== group.key) return;
                                // Only allow dropping child onto sibling child of same parent, or top-level onto top-level block
                                if (draggingInfo.parentId !== null && draggingInfo.parentId !== peerParentId) return;
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = "move";
                                if (dragOverId !== item.id) setDragOverId(item.id);
                              }}
                              onDrop={(e) => {
                                if (draggingCategory) return;
                                e.preventDefault();
                                e.stopPropagation();
                                if (draggingInfo && draggingInfo.groupKey === group.key) {
                                  moveItemInGroup(group.key, group.items, draggingInfo.id, item.id);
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
                              className={`${isSelected ? "bg-[var(--accent-soft)]/35" : ""} ${
                                isNestedChild ? "border-l-2 border-l-[var(--accent)] bg-[var(--accent-soft)]/15" : ""
                              } ${isDragTarget ? "ring-2 ring-inset ring-[var(--accent)]" : ""}`}
                            >
                              {canReorder ? (
                                <td data-drag="true" className="hidden w-9 pl-3 pr-0 align-middle md:table-cell">
                                  <button
                                    type="button"
                                    aria-label={`Seret untuk ubah urutan ${item.name}`}
                                    title="Seret untuk ubah urutan"
                                    onPointerDown={() => setArmedDragId(item.id)}
                                    onPointerUp={() => setArmedDragId(null)}
                                    className="inline-flex h-8 w-8 cursor-grab items-center justify-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] active:cursor-grabbing"
                                  >
                                    <GripVertical className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                </td>
                              ) : null}

                              <td data-select="true" className={`sm:w-12 ${canReorder ? "sm:pl-4 md:pl-3" : "sm:pl-4"}`}>
                                <div className="flex w-full items-center justify-between gap-2">
                                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 sm:min-h-0">
                                    <input
                                      type="checkbox"
                                      aria-label={`Pilih ${item.name}`}
                                      checked={isSelected}
                                      onChange={() => toggleSelectOne(item.id)}
                                      suppressHydrationWarning
                                      className="h-5 w-5 shrink-0 align-middle accent-[var(--accent)] sm:h-4 sm:w-4"
                                    />
                                    <span className="text-xs font-medium text-[var(--ink-muted)] sm:hidden">Pilih</span>
                                  </label>
                                  {canReorder ? (
                                    <div className="inline-flex items-center gap-1.5 md:hidden">
                                      <button
                                        type="button"
                                        aria-label={`Geser naik ${item.name}`}
                                        disabled={isFirstPeer || isPending}
                                        onClick={() => nudgeItem(group.key, group.items, item, -1)}
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] active:bg-[var(--surface-subtle)] disabled:opacity-35"
                                      >
                                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Geser turun ${item.name}`}
                                        disabled={isLastPeer || isPending}
                                        onClick={() => nudgeItem(group.key, group.items, item, 1)}
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] active:bg-[var(--surface-subtle)] disabled:opacity-35"
                                      >
                                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                      </button>
                                    </div>
                                  ) : null}
                                </div>
                              </td>

                              <td data-primary="true">
                                <div className={`flex items-start gap-1.5 break-words font-medium text-[var(--ink)] ${isNestedChild ? "md:pl-4" : ""}`}>
                                  {isNestedChild ? (
                                    <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                                  ) : null}
                                  <span className="min-w-0 break-words">{item.name}</span>
                                </div>
                                <div className={`mt-1 flex flex-wrap items-center gap-1.5 ${isNestedChild ? "md:pl-5" : ""}`}>
                                  {isIncluded ? (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                                      <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                                      <span>Termasuk di: {parentItem?.name ?? "Item paket"}</span>
                                    </span>
                                  ) : null}
                                  {linkedPayment ? (
                                    <Link
                                      href="/pembayaran"
                                      className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
                                    >
                                      <CreditCard className="h-3 w-3 shrink-0" aria-hidden="true" />
                                      <span>Terhubung ke Pembayaran</span>
                                    </Link>
                                  ) : null}
                                </div>
                                {children.length > 0 ? (
                                  <div className="mt-1 break-words text-[11px] font-normal text-[var(--accent)]">
                                    Mencakup:{" "}
                                    {children
                                      .slice(0, 3)
                                      .map((c) => c.name)
                                      .join(", ")}
                                    {children.length > 3 ? ` (+${children.length - 3} lainnya)` : ""}
                                  </div>
                                ) : null}
                                {item.notes ? (
                                  <div className={`mt-0.5 break-words text-xs font-normal text-[var(--ink-faint)] ${isNestedChild ? "md:pl-5" : ""}`}>
                                    {item.notes}
                                  </div>
                                ) : null}
                              </td>
                              <td data-label="Harga" className="tabular whitespace-nowrap text-[var(--ink-muted)] md:text-left">
                                {isIncluded ? "—" : formatIdr(item.unit_price)}
                              </td>
                              <td data-label="Qty" className="tabular whitespace-nowrap text-[var(--ink-muted)] md:text-left">
                                {isIncluded ? "—" : item.qty}
                              </td>
                              <td data-label="Estimasi" className="tabular whitespace-nowrap font-medium md:text-left">
                                {isIncluded ? "—" : formatIdr(item.estimated_amount)}
                              </td>
                              <td data-label="Aktual" className="tabular whitespace-nowrap font-medium text-[var(--ok-ink)] md:text-left">
                                {isIncluded ? "—" : formatIdr(item.actual_amount)}
                              </td>
                              <td data-label="Status" className="whitespace-nowrap md:text-left">
                                {isIncluded ? (
                                  <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent)]">
                                    Termasuk
                                  </span>
                                ) : (
                                  <PaymentBadge status={item.status} />
                                )}
                              </td>
                              <td data-actions="true" className="whitespace-nowrap md:pr-4 md:text-left">
                                <div className="inline-flex items-center gap-1">
                                  {!isIncluded && item.status !== "lunas" ? (
                                    <button
                                      type="button"
                                      aria-label={`Tandai lunas ${item.name}`}
                                      title="Tandai lunas (otomatis catat di Pembayaran)"
                                      disabled={isPending}
                                      onClick={() => handleMarkPaid(item)}
                                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ok-ink)] transition-colors hover:bg-[var(--ok-bg)] md:h-8 md:w-8"
                                    >
                                      <CheckCircle2 className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    aria-label={`Ubah ${item.name}`}
                                    onClick={() => setEditing(item)}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] md:h-8 md:w-8"
                                  >
                                    <Pencil className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Hapus ${item.name}`}
                                    disabled={isPending}
                                    onClick={() => setPendingDelete({ type: "item", item })}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] md:h-8 md:w-8"
                                  >
                                    <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {/* Floating "+ Tambah Item" FAB when scrolled down (positioned cleanly above mobile bottom bar) */}
      {showFab ? (
        <button
          type="button"
          onClick={() => openCreateModal()}
          aria-label="Tambah Item Anggaran"
          className="no-print fixed bottom-20 right-4 z-30 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-[var(--accent-hover)] lg:bottom-6 lg:right-8"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah Item</span>
        </button>
      ) : null}

      {/* Add / Edit item modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setCreating(false);
          setCreateContext(null);
          setEditing(null);
        }}
        title={editing ? "Ubah Item Anggaran" : "Tambah Item Anggaran"}
      >
        <BudgetItemForm
          key={
            editing?.id ??
            (creating
              ? `new-${defaultModalPhase}-${createContext?.section ?? "default"}-${adatOption}`
              : "closed")
          }
          editing={editing}
          defaultPhase={defaultModalPhase}
          defaultSection={createContext?.section}
          phases={phases}
          categoriesByPhase={categoriesByPhase}
          parentCandidates={parentCandidates}
          phaseLabelMap={phaseLabelMap}
          adatOption={adatOption}
          isPending={isPending}
          onSubmit={handleSubmit}
          onCancel={() => {
            setCreating(false);
            setCreateContext(null);
            setEditing(null);
          }}
        />
      </Modal>

      {/* Add custom section modal */}
      <Modal open={creatingPhase} onClose={() => setCreatingPhase(false)} title="Tambah Section Baru">
        <form key={creatingPhase ? "open" : "closed"} action={handleCreatePhase} className="space-y-4">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Section
            <input
              name="label"
              required
              autoFocus
              placeholder="Misal: Bulan Madu, Syukuran, Lamaran…"
              className="field-input mt-1"
            />
          </label>
          <div>
            <span className="block text-xs font-medium text-[var(--ink-muted)]">Warna Label</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {PHASE_COLOR_SWATCHES.map((swatch, idx) => (
                <label key={swatch.hex} className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] px-2.5 py-1.5 text-xs has-[:checked]:border-[var(--accent)] has-[:checked]:bg-[var(--accent-soft)]">
                  <input
                    type="radio"
                    name="color"
                    value={swatch.hex}
                    defaultChecked={idx === 0}
                    className="sr-only"
                  />
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: swatch.hex }} aria-hidden="true" />
                  <span>{swatch.label}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreatingPhase(false)}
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

      {/* Add category mapped to section modal */}
      <Modal open={creatingCategory} onClose={() => setCreatingCategory(false)} title="Tambah Kategori / Sub-bagian">
        <form key={creatingCategory ? `open-${defaultModalPhase}` : "closed"} action={handleCreateCategory} className="space-y-4">
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Map ke Section
            <select name="phase" defaultValue={defaultModalPhase} className="field-input mt-1">
              {phases.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Kategori / Sub-bagian
            <input
              name="name"
              required
              autoFocus
              placeholder="Misal: D. DEKORASI TAMBAHAN"
              className="field-input mt-1"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreatingCategory(false)}
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {isPending ? "Menyimpan…" : "Simpan Kategori"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage, rename & delete sections and categories modal */}
      <Modal
        open={managingStructure}
        onClose={() => {
          setManagingStructure(false);
          setInlineStructureEdit(null);
        }}
        title="Kelola Section & Kategori"
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--ink-muted)]">
            Ubah nama atau hapus section dan kategori. Menghapus akan otomatis menghapus seluruh item di bawahnya.
          </p>

          {phases.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">Belum ada section.</p>
          ) : (
            <div className="space-y-3">
              {phases.map((p) => {
                const pCount = phaseItemCounts.get(p.slug) ?? 0;
                const phaseCatNames = Array.from(
                  new Set([
                    ...categories.filter((c) => c.phase === p.slug).map((c) => c.name),
                    ...items.filter((i) => i.phase === p.slug).map((i) => i.section),
                  ])
                );
                const isEditingThisPhase =
                  inlineStructureEdit?.type === "phase" && inlineStructureEdit.slug === p.slug;

                return (
                  <div key={p.slug} className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                    <div className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/60 px-3.5 py-2.5">
                      {isEditingThisPhase ? (
                        <form
                          action={(fd) => {
                            setError(null);
                            startTransition(async () => {
                              try {
                                await renameBudgetPhase(fd);
                                setInlineStructureEdit(null);
                              } catch (e) {
                                setError(e instanceof Error ? e.message : "Gagal mengubah nama section.");
                              }
                            });
                          }}
                          className="space-y-2.5"
                        >
                          <input type="hidden" name="slug" value={p.slug} />
                          <input
                            name="label"
                            required
                            autoFocus
                            defaultValue={p.label}
                            className="field-input text-sm"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5">
                              {PHASE_COLOR_SWATCHES.map((swatch) => (
                                <label
                                  key={swatch.hex}
                                  title={swatch.label}
                                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] has-[:checked]:border-[var(--accent)] has-[:checked]:bg-[var(--accent-soft)]"
                                >
                                  <input
                                    type="radio"
                                    name="color"
                                    value={swatch.hex}
                                    defaultChecked={p.color.toLowerCase() === swatch.hex.toLowerCase()}
                                    className="sr-only"
                                  />
                                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: swatch.hex }} aria-hidden="true" />
                                </label>
                              ))}
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInlineStructureEdit(null)}
                                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)]"
                              >
                                Batal
                              </button>
                              <button
                                type="submit"
                                disabled={isPending}
                                className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white disabled:opacity-60"
                              >
                                {isPending ? "…" : "Simpan"}
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} aria-hidden="true" />
                            <span className="truncate text-sm font-semibold text-[var(--ink)]">{p.label}</span>
                            <span className="tabular text-[11px] text-[var(--ink-faint)]">{pCount} item</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Ubah section ${p.label}`}
                              onClick={() =>
                                setInlineStructureEdit({ type: "phase", slug: p.slug, label: p.label, color: p.color })
                              }
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Ubah
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus section ${p.label}`}
                              onClick={() => {
                                setManagingStructure(false);
                                setInlineStructureEdit(null);
                                setPendingDelete({
                                  type: "phase",
                                  slug: p.slug,
                                  label: p.label,
                                  itemCount: pCount,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--danger-ink)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Hapus
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {phaseCatNames.length === 0 ? (
                      <p className="px-3.5 py-2.5 text-xs text-[var(--ink-faint)]">Belum ada kategori tersimpan.</p>
                    ) : (
                      <ul className="divide-y divide-[var(--border)]">
                        {phaseCatNames.map((catName) => {
                          const cCount = categoryItemCounts.get(`${p.slug}::${catName}`) ?? 0;
                          const isEditingThisCat =
                            inlineStructureEdit?.type === "category" &&
                            inlineStructureEdit.phase === p.slug &&
                            inlineStructureEdit.oldName === catName;

                          return (
                            <li key={catName} className="px-3.5 py-2 text-xs">
                              {isEditingThisCat ? (
                                <form
                                  action={(fd) => {
                                    setError(null);
                                    startTransition(async () => {
                                      try {
                                        await renameBudgetCategory(fd);
                                        setInlineStructureEdit(null);
                                      } catch (e) {
                                        setError(e instanceof Error ? e.message : "Gagal mengubah nama kategori.");
                                      }
                                    });
                                  }}
                                  className="flex flex-wrap items-center gap-2"
                                >
                                  <input type="hidden" name="phase" value={p.slug} />
                                  <input type="hidden" name="old_name" value={catName} />
                                  <input
                                    name="new_name"
                                    required
                                    autoFocus
                                    defaultValue={catName}
                                    className="field-input min-w-0 flex-1 text-xs"
                                  />
                                  <div className="flex shrink-0 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setInlineStructureEdit(null)}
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
                                    <span className="truncate font-medium text-[var(--ink)]">{catName}</span>
                                    <span className="tabular ml-2 text-[var(--ink-faint)]">({cCount} item)</span>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-0.5">
                                    <button
                                      type="button"
                                      aria-label={`Ubah kategori ${catName}`}
                                      onClick={() =>
                                        setInlineStructureEdit({ type: "category", phase: p.slug, oldName: catName })
                                      }
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Hapus kategori ${catName}`}
                                      onClick={() => {
                                        setManagingStructure(false);
                                        setInlineStructureEdit(null);
                                        setPendingDelete({
                                          type: "category",
                                          phase: p.slug,
                                          phaseLabel: p.label,
                                          name: catName,
                                          count: cCount,
                                        });
                                      }}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Rename section modal */}
      <Modal open={renamingPhase !== null} onClose={() => setRenamingPhase(null)} title="Ubah Section">
        {renamingPhase ? (
          <form key={renamingPhase.slug} action={handleRenamePhase} className="space-y-4">
            <input type="hidden" name="slug" value={renamingPhase.slug} />
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Nama Section
              <input name="label" required autoFocus defaultValue={renamingPhase.label} className="field-input mt-1" />
            </label>
            <div>
              <span className="block text-xs font-medium text-[var(--ink-muted)]">Warna Label</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {PHASE_COLOR_SWATCHES.map((swatch) => (
                  <label key={swatch.hex} className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] px-2.5 py-1.5 text-xs has-[:checked]:border-[var(--accent)] has-[:checked]:bg-[var(--accent-soft)]">
                    <input
                      type="radio"
                      name="color"
                      value={swatch.hex}
                      defaultChecked={renamingPhase.color.toLowerCase() === swatch.hex.toLowerCase()}
                      className="sr-only"
                    />
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: swatch.hex }} aria-hidden="true" />
                    <span>{swatch.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenamingPhase(null)}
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

      {/* Rename category modal */}
      <Modal open={renamingCategory !== null} onClose={() => setRenamingCategory(null)} title="Ubah Kategori / Sub-bagian">
        {renamingCategory ? (
          <form
            key={`${renamingCategory.phase}::${renamingCategory.name}`}
            action={handleRenameCategory}
            className="space-y-4"
          >
            <input type="hidden" name="phase" value={renamingCategory.phase} />
            <input type="hidden" name="old_name" value={renamingCategory.name} />
            <p className="text-xs text-[var(--ink-muted)]">
              Section: <strong className="text-[var(--ink)]">{renamingCategory.phaseLabel}</strong>
            </p>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Nama Kategori Baru
              <input
                name="new_name"
                required
                autoFocus
                defaultValue={renamingCategory.name}
                className="field-input mt-1"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenamingCategory(null)}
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

      {/* Bulk edit modal */}
      <Modal
        open={bulkEditing && selectedVisibleIds.length > 0}
        onClose={() => setBulkEditing(false)}
        title={`Ubah ${selectedVisibleIds.length} Item Terpilih`}
      >
        <BulkEditBudgetForm
          key={bulkEditing ? selectedVisibleIds.join(",") : "closed"}
          selectedIds={selectedVisibleIds}
          selectedItems={items.filter((i) => selectedVisibleIds.includes(i.id))}
          phases={phases}
          categoriesByPhase={categoriesByPhase}
          parentCandidates={parentCandidates}
          phaseLabelMap={phaseLabelMap}
          defaultPhase={defaultModalPhase}
          isPending={isPending}
          onSubmit={handleBulkEdit}
          onCancel={() => setBulkEditing(false)}
        />
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={confirmDialogInfo.title}
        message={confirmDialogInfo.message}
        confirmLabel={confirmDialogInfo.label}
        pending={isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
