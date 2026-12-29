"use client";

import { useMemo, useState, useTransition } from "react";
import { ExternalLink, Pencil, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { deleteVendor, saveVendor } from "@/lib/actions";
import { igLink, waLink } from "@/lib/format";
import type { Vendor } from "@/lib/types";
import { CategoryPicker } from "./CategoryPicker";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { ModeToggle } from "./ModeToggle";

export function VendorsClient({ vendors }: { vendors: Vendor[] }) {
  const [category, setCategory] = useState("ALL");
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Vendor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const hasFilters = category !== "ALL" || query.trim() !== "";

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const v of vendors) set.add(v.category);
    return Array.from(set);
  }, [vendors]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendors.filter((v) => {
      if (category !== "ALL" && v.category !== category) return false;
      if (q && !`${v.name} ${v.category} ${v.instagram} ${v.notes}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [vendors, category, query]);

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await saveVendor(formData);
        setCreating(false);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan vendor.");
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!deleting) return;
    const target = deleting;
    setError(null);
    startTransition(async () => {
      try {
        await deleteVendor(target.id);
        setDeleting(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menghapus vendor.");
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Direktori Vendor Bali</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            {vendors.length} vendor dari template Anda — cari, filter, atau tambahkan vendor pilihan sendiri.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ModeToggle
          label="Filter"
          checked={showFilters}
          onChange={setShowFilters}
          activeDot={hasFilters}
          icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
        />
        <p className="text-xs text-[var(--ink-faint)]">Menampilkan {filtered.length} vendor</p>
      </div>

      {showFilters ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama vendor, @ig, area…"
              suppressHydrationWarning
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>
          <CategoryPicker
            value={category}
            onChange={setCategory}
            options={categories}
            allValue="ALL"
            allLabel={`Semua kategori (${vendors.length})`}
            title="Pilih Kategori Vendor"
            ariaLabel="Filter kategori vendor"
          />
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--ink-muted)]">
          <p>{vendors.length === 0 ? "Belum ada vendor tersimpan." : "Tidak ada vendor yang cocok dengan pencarian Anda."}</p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setCategory("ALL");
                setQuery("");
              }}
              className="mt-3 rounded-xl border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
            >
              Reset filter
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((v) => {
            const wa = waLink(v.phone);
            const ig = igLink(v.instagram);
            return (
              <article key={v.id} className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--border-strong)]">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-faint)]">
                    {v.category}
                  </p>
                  <h2 className="mt-1 text-sm font-semibold text-[var(--ink)]">{v.name}</h2>
                  {v.notes ? <p className="mt-1 text-xs text-[var(--ink-muted)]">{v.notes}</p> : null}
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {ig ? (
                      <a
                        href={ig}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                      >
                        {v.instagram.length > 22 ? "Website / IG" : v.instagram}
                        <ExternalLink className="h-3 w-3 text-[var(--ink-faint)]" aria-hidden="true" />
                      </a>
                    ) : null}
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--ok-bg)] px-2.5 py-1 text-xs font-medium text-[var(--ok-ink)]"
                      >
                        WhatsApp
                      </a>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <button type="button" aria-label={`Ubah ${v.name}`} onClick={() => setEditing(v)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus ${v.name}`}
                      disabled={isPending}
                      onClick={() => setDeleting(v)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={creating || editing !== null} onClose={() => { setCreating(false); setEditing(null); }} title={editing ? "Ubah Vendor" : "Tambah Vendor"}>
        <form key={editing?.id ?? (creating ? `new-${category}` : "closed")} action={handleSubmit} className="space-y-3.5">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Kategori
            <input name="category" list="vendor-categories" required defaultValue={editing?.category ?? (category === "ALL" ? "" : category)} className="field-input mt-1" />
            <datalist id="vendor-categories">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </label>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Nama Vendor
            <input name="name" required autoFocus defaultValue={editing?.name ?? ""} className="field-input mt-1" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              No. WhatsApp
              <input name="phone" placeholder="62812…" defaultValue={editing?.phone ?? ""} className="field-input mt-1" />
            </label>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Instagram / Website
              <input name="instagram" placeholder="@namavendor" defaultValue={editing?.instagram ?? ""} className="field-input mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--ink-muted)]">
            Catatan
            <textarea name="notes" rows={2} defaultValue={editing?.notes ?? ""} className="field-input mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setCreating(false); setEditing(null); }} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">Batal</button>
            <button type="submit" disabled={isPending} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {isPending ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Hapus Vendor"
        message={deleting ? `Yakin ingin menghapus vendor "${deleting.name}"?` : ""}
        pending={isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
