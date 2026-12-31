"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  MessageSquareText,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  bulkDeleteGuests,
  bulkSetGuestsInvited,
  deleteGuest,
  generateGuestInviteCodes,
  saveGuest,
  toggleGuestInvited,
  updateGuestInviteTemplate,
  updateGuestPax,
  updateGuestRsvp,
} from "@/lib/actions";
import { summarizeGuests } from "@/lib/calc";
import {
  buildGuestInviteUrl,
  DEFAULT_WA_INVITE_TEMPLATE,
  formatWaInviteMessage,
  waLink,
} from "@/lib/format";
import type { Guest, RsvpStatus, Settings } from "@/lib/types";
import { CategoryPicker } from "./CategoryPicker";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { ModeToggle } from "./ModeToggle";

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

const RSVP_PILL_STYLES: Record<RsvpStatus, string> = {
  hadir: "bg-[var(--ok-bg)] text-[var(--ok-ink)]",
  belum: "bg-[var(--warn-bg)] text-[var(--warn-ink)]",
  tidak: "bg-[var(--danger-bg)] text-[var(--danger-ink)]",
};

type InviteFilter = "all" | "sent" | "unsent";

type PendingDelete =
  | { type: "one"; guest: Guest }
  | { type: "bulk"; ids: number[] };

type PendingCodeGen =
  | { type: "one"; guest: Guest; regenerate: boolean }
  | { type: "bulk"; ids: number[]; regenerate?: boolean };

export function GuestsClient({
  guests,
  settings,
  invitationBaseUrl = "",
}: {
  guests: Guest[];
  settings: Settings;
  invitationBaseUrl?: string;
}) {
  const [query, setQuery] = useState("");
  const [rsvpFilter, setRsvpFilter] = useState<RsvpStatus | "all">("all");
  const [inviteFilter, setInviteFilter] = useState<InviteFilter>("all");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [showGroupBreakdown, setShowGroupBreakdown] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [editing, setEditing] = useState<Guest | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(false);
  const [templateDraft, setTemplateDraft] = useState(
    settings.wa_invite_template || DEFAULT_WA_INVITE_TEMPLATE
  );
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [pendingCodeGen, setPendingCodeGen] = useState<PendingCodeGen | null>(null);
  const [copiedState, setCopiedState] = useState<{ id: number; kind: "link" | "wa" } | null>(null);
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

  const stats = useMemo(() => summarizeGuests(guests), [guests]);

  const groupOptions = useMemo(() => {
    const set = new Set<string>(GUEST_GROUPS);
    for (const g of guests) {
      if (g.group_name) set.add(g.group_name);
    }
    return Array.from(set);
  }, [guests]);

  const groupBreakdown = useMemo(() => {
    const map = new Map<string, { group: string; count: number; invited: number; hadirPax: number; predictedPax: number }>();
    for (const g of guests) {
      const key = g.group_name || "Lainnya";
      const cur = map.get(key) ?? { group: key, count: 0, invited: 0, hadirPax: 0, predictedPax: 0 };
      const pax = Number(g.pax) || 0;
      cur.count += 1;
      if (g.invited) cur.invited += 1;
      if (g.rsvp_status === "hadir") cur.hadirPax += pax;
      if (g.rsvp_status !== "tidak") cur.predictedPax += pax;
      map.set(key, cur);
    }
    return Array.from(map.values());
  }, [guests]);

  const hasFilters =
    query.trim() !== "" || rsvpFilter !== "all" || inviteFilter !== "all" || groupFilter !== "all";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guests.filter((g) => {
      if (rsvpFilter !== "all" && g.rsvp_status !== rsvpFilter) return false;
      if (inviteFilter === "sent" && !g.invited) return false;
      if (inviteFilter === "unsent" && g.invited) return false;
      if (groupFilter !== "all" && g.group_name !== groupFilter) return false;
      if (q && !`${g.name} ${g.group_name} ${g.address} ${g.notes} ${g.phone}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [guests, query, rsvpFilter, inviteFilter, groupFilter]);

  const visibleIds = useMemo(() => filtered.map((g) => g.id), [filtered]);
  const selectedVisibleIds = useMemo(() => visibleIds.filter((id) => selectedIds.has(id)), [visibleIds, selectedIds]);
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length;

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

  const handleSaveTemplate = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await updateGuestInviteTemplate(formData);
        setEditingTemplate(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan template pesan.");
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

  const handleRsvpChange = (g: Guest, nextStatus: RsvpStatus) => {
    if (nextStatus === g.rsvp_status) return;
    setError(null);
    startTransition(async () => {
      try {
        await updateGuestRsvp(g.id, nextStatus);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal memperbarui RSVP.");
      }
    });
  };

  const handlePaxStep = (g: Guest, delta: number) => {
    const nextPax = Math.max(1, g.pax + delta);
    if (nextPax === g.pax) return;
    setError(null);
    startTransition(async () => {
      try {
        await updateGuestPax(g.id, nextPax);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal mengubah jumlah pax.");
      }
    });
  };

  const handleBulkInvited = (invited: boolean) => {
    if (selectedVisibleIds.length === 0) return;
    setError(null);
    startTransition(async () => {
      try {
        await bulkSetGuestsInvited(selectedVisibleIds, invited);
        setSelectedIds(new Set());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal memperbarui undangan massal.");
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
          await deleteGuest(target.guest.id);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(target.guest.id);
            return next;
          });
        } else {
          await bulkDeleteGuests(target.ids);
          setSelectedIds(new Set());
        }
        setPendingDelete(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus tamu.");
      }
    });
  };

  const handleConfirmCodeGen = () => {
    if (!pendingCodeGen) return;
    const target = pendingCodeGen;
    setError(null);
    startTransition(async () => {
      try {
        if (target.type === "one") {
          await generateGuestInviteCodes([target.guest.id], target.regenerate);
        } else {
          await generateGuestInviteCodes(target.ids, Boolean(target.regenerate));
          setSelectedIds(new Set());
        }
        setPendingCodeGen(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal membuat kode undangan.");
      }
    });
  };

  const copyGuestText = async (guestId: number, kind: "link" | "wa", value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedState({ id: guestId, kind });
      window.setTimeout(
        () => setCopiedState((cur) => (cur?.id === guestId && cur.kind === kind ? null : cur)),
        1800
      );
    } catch {
      setError(kind === "link" ? "Gagal menyalin link undangan." : "Gagal menyalin pesan WA.");
    }
  };

  return (
    <div className="space-y-5">
      <div ref={topHeaderRef} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Daftar Tamu & RSVP</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Pantau prediksi porsi catering (Hadir + Menunggu) dan porsi aktual dari tamu yang konfirmasi <strong>Hadir</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTemplateDraft(settings.wa_invite_template || DEFAULT_WA_INVITE_TEMPLATE);
              setEditingTemplate(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] sm:text-sm"
          >
            <MessageSquareText className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            Template WA
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Tamu
          </button>
        </div>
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
          <p className="tabular mt-0.5 text-[11px] text-[var(--ink-faint)]">
            {stats.invited} terkirim · {stats.total - stats.invited} belum
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Konfirmasi Hadir</p>
          <p className="tabular mt-1 text-xl font-semibold text-[var(--ok-ink)]">{stats.confirmed}</p>
          <p className="tabular mt-0.5 text-[11px] text-[var(--ink-faint)]">
            {stats.pending} menunggu · {stats.declined} tidak
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Prediksi Catering</p>
          <p className="tabular mt-1 text-xl font-semibold text-[var(--ink)]">{stats.predictedPax} pax</p>
          <p className="tabular mt-0.5 text-[11px] text-[var(--ink-faint)]">
            Hadir + Menunggu{stats.declinedPax > 0 ? ` (−${stats.declinedPax} batal)` : ""}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] p-4">
          <p className="text-xs font-medium text-[var(--accent)]">Catering Aktual</p>
          <p className="tabular mt-1 text-xl font-semibold text-[var(--accent)]">{stats.cateringPax} pax</p>
          <p className="tabular mt-0.5 text-[11px] text-[var(--accent)]/80">
            {stats.confirmed} undangan hadir
          </p>
        </div>
      </div>

      {/* Group breakdown strip */}
      {groupBreakdown.length > 0 ? (
        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <button
            type="button"
            aria-expanded={showGroupBreakdown}
            onClick={() => setShowGroupBreakdown((v) => !v)}
            className={`flex w-full items-center justify-between gap-2 bg-[var(--surface-subtle)]/50 px-4 py-2.5 text-left text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)] ${
              showGroupBreakdown ? "border-b border-[var(--border)]" : ""
            }`}
          >
            <span className="flex items-center gap-1.5">
              {showGroupBreakdown ? (
                <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
              )}
              Ringkasan per Kelompok ({groupBreakdown.length})
            </span>
            <span className="tabular text-[11px] font-normal text-[var(--ink-faint)]">
              Klik untuk {showGroupBreakdown ? "tutup" : "lihat"} porsi tiap kelompok
            </span>
          </button>
          {showGroupBreakdown ? (
            <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
              {groupBreakdown.map((gb) => (
                <button
                  key={gb.group}
                  type="button"
                  onClick={() => setGroupFilter(groupFilter === gb.group ? "all" : gb.group)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                    groupFilter === gb.group
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{gb.group}</p>
                    <p className="tabular text-[11px] text-[var(--ink-faint)]">
                      {gb.invited}/{gb.count} terkirim
                    </p>
                  </div>
                  <div className="tabular shrink-0 text-right">
                    <span className="block font-semibold">{gb.hadirPax} pax</span>
                    <span className="block text-[10px] text-[var(--ink-faint)]">Prediksi {gb.predictedPax}</span>
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Filter toggle & panel */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <ModeToggle
            label="Filter"
            checked={showFilters}
            onChange={setShowFilters}
            activeDot={query.trim() !== "" || rsvpFilter !== "all" || inviteFilter !== "all" || groupFilter !== "all"}
            icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
          />
        </div>

        {showFilters ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                {([
                  ["all", "Semua RSVP"],
                  ["hadir", "Hadir"],
                  ["belum", "Menunggu"],
                  ["tidak", "Tidak"],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRsvpFilter(key)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      rsvpFilter === key
                        ? "bg-[var(--accent)] text-white"
                        : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                {([
                  ["all", "Semua Undangan"],
                  ["unsent", "Belum Dikirim"],
                  ["sent", "Sudah Dikirim"],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setInviteFilter(key)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      inviteFilter === key
                        ? "bg-[var(--ink)] text-white"
                        : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama, banjar, nomor…"
                  suppressHydrationWarning
                  className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
                />
              </div>
              <CategoryPicker
                value={groupFilter}
                onChange={setGroupFilter}
                options={groupOptions}
                allLabel="Semua kelompok"
                title="Pilih Kelompok Tamu"
                ariaLabel="Filter kelompok tamu"
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Bulk action bar */}
      {selectedVisibleIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-3">
          <span className="tabular text-sm font-semibold text-[var(--accent)]">
            {selectedVisibleIds.length} tamu dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => setPendingCodeGen({ type: "bulk", ids: selectedVisibleIds, regenerate: false })}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--accent)]/40 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Buat Kode Undangan
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setPendingCodeGen({ type: "bulk", ids: selectedVisibleIds, regenerate: true })}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Buat Ulang Kode
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleBulkInvited(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Tandai Terkirim
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleBulkInvited(false)}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
            >
              Tandai Belum
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setPendingDelete({ type: "bulk", ids: selectedVisibleIds })}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--danger-ink)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              Batal
            </button>
          </div>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
            <p>{guests.length === 0 ? "Belum ada tamu. Tambahkan tamu pertama Anda." : "Tidak ada tamu yang cocok."}</p>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setRsvpFilter("all");
                  setInviteFilter("all");
                  setGroupFilter("all");
                }}
                className="mt-3 rounded-xl border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
              >
                Reset filter
              </button>
            ) : null}
          </div>
        ) : (
          <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Daftar tamu undangan">
            <table className="ledger-table stackable">
              <thead>
                <tr>
                  <th className="w-12 pl-4">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua tamu tampil"
                      checked={allVisibleSelected}
                      onChange={() => setSelectedIds(allVisibleSelected ? new Set() : new Set(visibleIds))}
                      suppressHydrationWarning
                      className="h-4 w-4 align-middle accent-[var(--accent)]"
                    />
                  </th>
                  <th>Nama Tamu</th>
                  <th>Kelompok</th>
                  <th>Undangan</th>
                  <th>RSVP</th>
                  <th>Pax</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((g) => {
                  const guestLink = buildGuestInviteUrl(invitationBaseUrl, g.invite_code);
                  const inviteText = formatWaInviteMessage(settings.wa_invite_template, {
                    name: g.name,
                    coupleName: settings.couple_name,
                    weddingDate: settings.wedding_date,
                    location: settings.location,
                    link: guestLink,
                    code: g.invite_code,
                  });
                  const wa = waLink(g.phone, inviteText);
                  const isSelected = selectedIds.has(g.id);

                  return (
                    <tr key={g.id} className={isSelected ? "bg-[var(--accent-soft)]/35" : ""}>
                      <td data-select="true" className="sm:w-12 sm:pl-4">
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${g.name}`}
                          checked={isSelected}
                          onChange={() =>
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(g.id)) next.delete(g.id);
                              else next.add(g.id);
                              return next;
                            })
                          }
                          suppressHydrationWarning
                          className="h-5 w-5 shrink-0 align-middle accent-[var(--accent)] sm:h-4 sm:w-4"
                        />
                      </td>
                      <td data-primary="true">
                        <div className="font-medium">{g.name}</div>
                        <div className="text-xs font-normal text-[var(--ink-faint)]">
                          {[g.address, g.phone].filter(Boolean).join(" · ") || "—"}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {g.invite_code ? (
                            <>
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
                                {g.invite_code}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyGuestText(g.id, "link", guestLink)}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                              >
                                {copiedState?.id === g.id && copiedState.kind === "link" ? (
                                  <>
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    Link Tersalin
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" aria-hidden="true" />
                                    Salin Link
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => copyGuestText(g.id, "wa", inviteText)}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ok-ink)] hover:bg-[var(--ok-bg)]"
                              >
                                {copiedState?.id === g.id && copiedState.kind === "wa" ? (
                                  <>
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    WA Tersalin
                                  </>
                                ) : (
                                  <>
                                    <MessageSquareText className="h-3 w-3" aria-hidden="true" />
                                    Salin Pesan WA
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => setPendingCodeGen({ type: "one", guest: g, regenerate: true })}
                                title="Buat ulang kode undangan"
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-[var(--ink-faint)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                              >
                                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                                Ulang
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setPendingCodeGen({ type: "one", guest: g, regenerate: false })}
                              className="inline-flex items-center gap-1 rounded-md border border-dashed border-[var(--border-strong)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                            >
                              <KeyRound className="h-3 w-3" aria-hidden="true" />
                              Buat Kode
                            </button>
                          )}
                        </div>
                        {g.notes ? <div className="mt-0.5 text-xs font-normal text-[var(--ink-muted)]">{g.notes}</div> : null}
                      </td>
                      <td data-label="Kelompok" className="text-[var(--ink-muted)]">{g.group_name}</td>
                      <td data-label="Undangan">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleInvited(g)}
                          aria-label={`Status undangan ${g.name}: ${g.invited ? "Sudah dikirim" : "Belum dikirim"}`}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-85 ${
                            g.invited ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]" : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                          }`}
                        >
                          {g.invited ? "Sudah dikirim" : "Belum dikirim"}
                        </button>
                      </td>
                      <td data-label="RSVP">
                        <select
                          aria-label={`RSVP ${g.name}`}
                          disabled={isPending}
                          value={g.rsvp_status}
                          onChange={(e) => handleRsvpChange(g, e.target.value as RsvpStatus)}
                          suppressHydrationWarning
                          className={`pill-select rounded-full border-0 text-xs font-medium ${RSVP_PILL_STYLES[g.rsvp_status]}`}
                        >
                          <option value="belum">Menunggu</option>
                          <option value="hadir">Hadir</option>
                          <option value="tidak">Tidak</option>
                        </select>
                      </td>
                      <td data-label="Pax">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5">
                          <button
                            type="button"
                            aria-label={`Kurangi pax ${g.name}`}
                            disabled={isPending || g.pax <= 1}
                            onClick={() => handlePaxStep(g, -1)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-35"
                          >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="tabular min-w-[1.25rem] text-center text-xs font-semibold">{g.pax}</span>
                          <button
                            type="button"
                            aria-label={`Tambah pax ${g.name}`}
                            disabled={isPending}
                            onClick={() => handlePaxStep(g, 1)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                      <td data-actions="true" className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {wa ? (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noreferrer"
                              title="Kirim undangan via WhatsApp"
                              className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ok-ink)] hover:bg-[var(--ok-bg)]"
                            >
                              WA
                            </a>
                          ) : null}
                          <button type="button" aria-label={`Ubah ${g.name}`} onClick={() => setEditing(g)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button type="button" aria-label={`Hapus ${g.name}`} disabled={isPending} onClick={() => setPendingDelete({ type: "one", guest: g })} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]">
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
          <span>Tambah Tamu</span>
        </button>
      ) : null}

      <Modal open={creating || editing !== null} onClose={() => { setCreating(false); setEditing(null); }} title={editing ? "Ubah Tamu" : "Tambah Tamu"}>
        <form key={editing?.id ?? (creating ? "new" : "closed")} action={handleSubmit} className="space-y-3.5">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Tamu
            <input name="name" required autoFocus defaultValue={editing?.name ?? ""} className="field-input mt-1" />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Kelompok
              <select name="group_name" defaultValue={editing?.group_name ?? (groupFilter !== "all" ? groupFilter : "Keluarga Pria")} className="field-input mt-1">
                {groupOptions.map((grp) => <option key={grp} value={grp}>{grp}</option>)}
              </select>
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Pax
              <input name="pax" type="number" min={1} defaultValue={editing?.pax ?? 2} className="field-input tabular mt-1" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Maks Pax RSVP
              <input name="max_pax" type="number" min={1} max={200} defaultValue={editing?.max_pax ?? Math.max(2, editing?.pax ?? 2)} className="field-input tabular mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Status RSVP
              <select name="rsvp_status" defaultValue={editing?.rsvp_status ?? "belum"} className="field-input mt-1">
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
              <input name="phone" defaultValue={editing?.phone ?? ""} className="field-input mt-1" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Alamat / Banjar
              <input name="address" defaultValue={editing?.address ?? ""} className="field-input mt-1" />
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

      {/* WA Invite Template Modal */}
      <Modal open={editingTemplate} onClose={() => setEditingTemplate(false)} title="Template Pesan Undangan WA">
        <form key={editingTemplate ? "open" : "closed"} action={handleSaveTemplate} className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              Isi Pesan (untuk tombol WA &amp; Salin Pesan WA)
            </span>
            <button
              type="button"
              onClick={() => setTemplateDraft(DEFAULT_WA_INVITE_TEMPLATE)}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Reset Default
            </button>
          </div>
          <textarea
            name="wa_invite_template"
            rows={10}
            required
            value={templateDraft}
            onChange={(e) => setTemplateDraft(e.target.value)}
            className="field-input text-xs leading-relaxed"
          />
          <p className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-[11px] leading-relaxed text-[var(--ink-muted)]">
            Variabel tersedia: <code>{"{nama}"}</code>, <code>{"{pasangan}"}</code>, <code>{"{tanggal}"}</code>,{" "}
            <code>{"{lokasi}"}</code>, <code>{"{link}"}</code>, <code>{"{kode}"}</code>
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditingTemplate(false)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">
              Batal
            </button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan Template"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete?.type === "bulk" ? "Hapus Tamu Terpilih" : "Hapus Tamu"}
        message={
          pendingDelete?.type === "one"
            ? `Yakin ingin menghapus "${pendingDelete.guest.name}" dari daftar tamu?`
            : pendingDelete?.type === "bulk"
              ? `Yakin ingin menghapus ${pendingDelete.ids.length} tamu yang dipilih?`
              : ""
        }
        confirmLabel={pendingDelete?.type === "bulk" ? `Hapus ${pendingDelete.ids.length} Tamu` : "Ya, Hapus"}
        pending={isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={pendingCodeGen !== null}
        title={
          (pendingCodeGen?.type === "one" || pendingCodeGen?.type === "bulk") && pendingCodeGen.regenerate
            ? "Buat Ulang Kode Undangan"
            : "Buat Kode Undangan Personal"
        }
        message={
          pendingCodeGen?.type === "one"
            ? pendingCodeGen.regenerate
              ? `Buat ulang kode untuk "${pendingCodeGen.guest.name}"? Link undangan lama (${pendingCodeGen.guest.invite_code}) akan langsung tidak berlaku.`
              : `Buat kode & link undangan personal untuk "${pendingCodeGen.guest.name}"?`
            : pendingCodeGen?.type === "bulk"
              ? pendingCodeGen.regenerate
                ? `Buat ulang kode 6 karakter untuk ${pendingCodeGen.ids.length} tamu terpilih? Semua link undangan lama untuk tamu tersebut akan langsung tidak berlaku.`
                : `Buat kode undangan personal untuk ${pendingCodeGen.ids.length} tamu terpilih yang belum memiliki kode? (Tamu yang sudah punya kode tidak akan diubah.)`
              : ""
        }
        confirmLabel={
          (pendingCodeGen?.type === "one" || pendingCodeGen?.type === "bulk") && pendingCodeGen.regenerate
            ? "Ya, Buat Ulang"
            : "Ya, Buat Kode"
        }
        tone={
          (pendingCodeGen?.type === "one" || pendingCodeGen?.type === "bulk") && pendingCodeGen.regenerate
            ? "danger"
            : "accent"
        }
        pending={isPending}
        onConfirm={handleConfirmCodeGen}
        onClose={() => setPendingCodeGen(null)}
      />
    </div>
  );
}
