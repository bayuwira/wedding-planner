"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarHeart,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Heart,
  ImagePlus,
  Images,
  MessageCircleHeart,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  deleteWish,
  getSignedInvitationPreviewUrl,
  saveInvitationConfig,
  toggleWishVisibility,
} from "@/lib/actions";
import {
  formatDateTimeId,
  formatEventDateId,
  formatEventTimeRange,
  parseEventDateId,
  parseEventTimeRange,
} from "@/lib/format";
import type {
  InvitationConfig,
  InvitationEvent,
  InvitationGalleryItem,
  InvitationGiftAccount,
  InvitationStoryItem,
  Settings,
  WishRecord,
} from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  AudioUploadField,
  compressImageToWebP,
  ImageUploadField,
  uploadInvitationAsset,
} from "./ImageUploadField";

type CmsTab = "content" | "events" | "media" | "gift" | "wishes";

const TABS: Array<{ id: CmsTab; label: string; icon: typeof Sparkles }> = [
  { id: "content", label: "Konten & Mempelai", icon: Sparkles },
  { id: "events", label: "Acara & Lokasi", icon: CalendarHeart },
  { id: "media", label: "Foto, Video & Musik", icon: Images },
  { id: "gift", label: "Amplop Digital & Kisah", icon: Gift },
  { id: "wishes", label: "Ucapan Tamu", icon: MessageCircleHeart },
];

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function EventTimePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (formatted: string) => void;
}) {
  const parsed = parseEventTimeRange(value);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-xs font-medium text-[var(--ink-muted)]">{label}</span>
        {value ? (
          <span className="tabular rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
            {value}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label className="block text-[10px] font-medium text-[var(--ink-faint)]">
          Mulai
          <input
            type="time"
            aria-label={`${label} mulai`}
            value={parsed.start}
            onChange={(e) => onChange(formatEventTimeRange(e.target.value, parsed.end, parsed.tz))}
            className="field-input tabular mt-0.5"
          />
        </label>
        <label className="block text-[10px] font-medium text-[var(--ink-faint)]">
          Selesai (kosong = Selesai)
          <input
            type="time"
            aria-label={`${label} selesai (kosong = Selesai)`}
            title="Kosongkan jika sampai selesai"
            value={parsed.end}
            onChange={(e) => onChange(formatEventTimeRange(parsed.start, e.target.value, parsed.tz))}
            className="field-input tabular mt-0.5"
          />
        </label>
        <label className="col-span-2 block text-[10px] font-medium text-[var(--ink-faint)] sm:col-span-1">
          Zona Waktu
          <select
            aria-label="Zona waktu"
            value={parsed.tz}
            onChange={(e) => onChange(formatEventTimeRange(parsed.start, parsed.end, e.target.value))}
            className="field-input mt-0.5"
          >
            <option value="WITA">WITA</option>
            <option value="WIB">WIB</option>
            <option value="WIT">WIT</option>
          </select>
        </label>
      </div>
    </div>
  );
}

export function InvitationCmsClient({
  initialConfig,
  settings,
  wishes,
  initialPreviewUrl = "",
}: {
  initialConfig: InvitationConfig;
  settings: Settings;
  wishes: WishRecord[];
  initialPreviewUrl?: string;
}) {
  const [tab, setTab] = useState<CmsTab>("content");
  const [cfg, setCfg] = useState<InvitationConfig>(initialConfig);
  const [previewGuestName, setPreviewGuestName] = useState("Bapak Budi Santoso");
  const [previewUrl, setPreviewUrl] = useState(initialPreviewUrl);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [galleryBusy, setGalleryBusy] = useState<string | null>(null);
  const [pendingDeleteWish, setPendingDeleteWish] = useState<WishRecord | null>(null);
  const [isPending, startTransition] = useTransition();
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const topHeaderRef = useRef<HTMLDivElement>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);

  useEffect(() => {
    const el = topHeaderRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyBar(!entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const setField = <K extends keyof InvitationConfig>(key: K, value: InvitationConfig[K]) => {
    setSaved(false);
    setCfg((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    const base = cfg.invitation_base_url.trim().replace(/\/+$/, "");
    if (!base) {
      setPreviewUrl("");
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void getSignedInvitationPreviewUrl(base, previewGuestName)
        .then((signed) => {
          if (!cancelled) setPreviewUrl(signed);
        })
        .catch(() => {
          // Keep previous URL if session expired or network failed
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cfg.invitation_base_url, previewGuestName]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    setError(null);

    const fd = new FormData();
    fd.set("invitation_base_url", cfg.invitation_base_url);
    fd.set("is_published", String(cfg.is_published));
    fd.set("enable_rsvp", String(cfg.enable_rsvp));
    fd.set("enable_wishes", String(cfg.enable_wishes));
    fd.set("show_rsvp_status", String(cfg.show_rsvp_status));
    fd.set("randomize_cover", String(cfg.randomize_cover));
    fd.set("wedding_hashtag", cfg.wedding_hashtag);
    fd.set("rsvp_deadline", cfg.rsvp_deadline ?? "");
    fd.set("rsvp_whatsapp", cfg.rsvp_whatsapp);
    fd.set("hero_subtitle_id", cfg.hero_subtitle_id);
    fd.set("hero_subtitle_en", cfg.hero_subtitle_en);
    fd.set("opening_title_id", cfg.opening_title_id);
    fd.set("opening_title_en", cfg.opening_title_en);
    fd.set("opening_body_id", cfg.opening_body_id);
    fd.set("opening_body_en", cfg.opening_body_en);
    fd.set("sloka_sanskrit", cfg.sloka_sanskrit);
    fd.set("sloka_id", cfg.sloka_id);
    fd.set("sloka_en", cfg.sloka_en);
    fd.set("sloka_source", cfg.sloka_source);
    fd.set("closing_message_id", cfg.closing_message_id);
    fd.set("closing_message_en", cfg.closing_message_en);
    fd.set("partner_a_full_name", cfg.partner_a_full_name);
    fd.set("partner_a_child_order", cfg.partner_a_child_order);
    fd.set("partner_a_father", cfg.partner_a_father);
    fd.set("partner_a_mother", cfg.partner_a_mother);
    fd.set("partner_a_parents", cfg.partner_a_parents);
    fd.set("partner_a_origin", cfg.partner_a_origin);
    fd.set("partner_a_instagram", cfg.partner_a_instagram);
    fd.set("partner_b_full_name", cfg.partner_b_full_name);
    fd.set("partner_b_child_order", cfg.partner_b_child_order);
    fd.set("partner_b_father", cfg.partner_b_father);
    fd.set("partner_b_mother", cfg.partner_b_mother);
    fd.set("partner_b_parents", cfg.partner_b_parents);
    fd.set("partner_b_origin", cfg.partner_b_origin);
    fd.set("partner_b_instagram", cfg.partner_b_instagram);
    fd.set("main_time_label", cfg.main_time_label);
    fd.set("main_venue_name", cfg.main_venue_name);
    fd.set("main_venue_address", cfg.main_venue_address);
    fd.set("main_maps_url", cfg.main_maps_url);
    fd.set("main_maps_embed_url", cfg.main_maps_embed_url);
    fd.set("events_json", JSON.stringify(cfg.events));
    fd.set(
      "gallery_images_json",
      JSON.stringify(cfg.gallery_images.map((item, idx) => ({ ...item, sort_order: idx })))
    );
    fd.set("gift_accounts_json", JSON.stringify(cfg.gift_accounts));
    fd.set("stories_json", JSON.stringify(cfg.stories));
    fd.set("gift_address", cfg.gift_address);
    fd.set("cover_image_url", cfg.cover_image_url);
    fd.set("couple_image_url", cfg.couple_image_url);
    fd.set("partner_a_image_url", cfg.partner_a_image_url);
    fd.set("partner_b_image_url", cfg.partner_b_image_url);
    fd.set("video_url", cfg.video_url);
    fd.set("live_stream_url", cfg.live_stream_url);
    fd.set("bgm_url", cfg.bgm_url);

    startTransition(async () => {
      try {
        await saveInvitationConfig(fd);
        setSaved(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal menyimpan konfigurasi undangan.");
      }
    });
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    const remaining = Math.max(0, 10 - cfg.gallery_images.length);
    const batch = files.slice(0, remaining);
    if (batch.length === 0) {
      setError("Maksimal 10 foto di galeri.");
      return;
    }

    setError(null);
    setSaved(false);
    try {
      const uploaded: InvitationGalleryItem[] = [];
      for (let i = 0; i < batch.length; i += 1) {
        setGalleryBusy(`Mengompres & mengunggah ${i + 1}/${batch.length}…`);
        const { file: webp } = await compressImageToWebP(batch[i]);
        const url = await uploadInvitationAsset(webp, "gallery");
        uploaded.push({
          url,
          caption_id: "",
          caption_en: "",
          sort_order: cfg.gallery_images.length + uploaded.length,
        });
      }
      setField("gallery_images", [...cfg.gallery_images, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunggah foto galeri.");
    } finally {
      setGalleryBusy(null);
    }
  };

  const moveGalleryItem = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= cfg.gallery_images.length) return;
    const copy = [...cfg.gallery_images];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setField("gallery_images", copy);
  };

  const addEvent = () => {
    const next: InvitationEvent = {
      id: uid("evt"),
      title_id: "",
      title_en: "",
      date_label: "",
      time_label: "",
      venue_name: "",
      address: "",
      maps_url: "",
    };
    setField("events", [...cfg.events, next]);
  };

  const addGiftAccount = () => {
    const next: InvitationGiftAccount = {
      id: uid("gift"),
      kind: "bank",
      provider_name: "",
      account_number: "",
      account_holder: "",
      qris_image_url: "",
    };
    setField("gift_accounts", [...cfg.gift_accounts, next]);
  };

  const addStory = () => {
    const next: InvitationStoryItem = {
      id: uid("story"),
      date_label: "",
      title_id: "",
      title_en: "",
      body_id: "",
      body_en: "",
    };
    setField("stories", [...cfg.stories, next]);
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 pb-16 lg:pb-4">
      <div ref={topHeaderRef} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Undangan Digital</h1>
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
            Kelola konten dwibahasa, foto prewedding WebP, video, amplop digital, dan ucapan tamu untuk{" "}
            <strong>{settings.couple_name}</strong>.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          {previewUrl ? (
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] sm:py-2 sm:text-sm"
            >
              <ExternalLink className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
              <span className="truncate">Preview</span>
            </a>
          ) : null}
          <button
            type="submit"
            disabled={isPending}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:py-2 sm:text-sm ${
              previewUrl ? "" : "col-span-2"
            }`}
          >
            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{isPending ? "Menyimpan…" : "Simpan & Publikasikan"}</span>
          </button>
        </div>
      </div>

      {saved ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[var(--ok-ink)]/15 bg-[var(--ok-bg)] px-4 py-3 text-sm font-medium text-[var(--ok-ink)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Konfigurasi undangan tersimpan dan cache publik diperbarui.</span>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}

      {/* Sub-tabs: wrapped pills so every tab stays visible on mobile without hidden horizontal scrolling */}
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:px-3.5 sm:py-2 sm:text-sm ${
                active
                  ? "bg-[var(--accent)] text-white"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
              {id === "wishes" && wishes.length > 0 ? (
                <span className="tabular rounded-full bg-black/15 px-1.5 py-0.5 text-[10px]">
                  {wishes.length}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {tab === "content" ? (
        <div className="space-y-5">
          {/* Site URL, Hashtag & Publish toggles */}
          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Publikasi, Preview &amp; RSVP</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  cfg.is_published
                    ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
                    : "bg-[var(--warn-bg)] text-[var(--warn-ink)]"
                }`}
              >
                {cfg.is_published ? "Dipublikasikan" : "Mode Segera Hadir (Draft)"}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Base URL Undangan Publik (Vercel / Domain Sendiri)
                <input
                  type="url"
                  value={cfg.invitation_base_url}
                  onChange={(e) => setField("invitation_base_url", e.target.value)}
                  placeholder="https://bayu-kresna-wedding.my.id"
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Wedding Hashtag (opsional)
                <input
                  value={cfg.wedding_hashtag}
                  onChange={(e) => setField("wedding_hashtag", e.target.value)}
                  placeholder="cth: #BayuKresna2027"
                  className="field-input mt-1"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Coba Nama Tamu di Preview
                <input
                  value={previewGuestName}
                  onChange={(e) => setPreviewGuestName(e.target.value)}
                  placeholder="cth: Bapak Budi Santoso"
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Batas Akhir Edit RSVP (opsional)
                <input
                  type="date"
                  value={cfg.rsvp_deadline ?? ""}
                  onChange={(e) => setField("rsvp_deadline", e.target.value || null)}
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                No. WhatsApp Cadangan RSVP (opsional)
                <input
                  value={cfg.rsvp_whatsapp}
                  onChange={(e) => setField("rsvp_whatsapp", e.target.value)}
                  placeholder="cth: 081234567890"
                  className="field-input mt-1"
                />
              </label>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 p-3 text-xs font-medium sm:text-sm">
                <input
                  type="checkbox"
                  checked={cfg.is_published}
                  onChange={(e) => setField("is_published", e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                />
                <span>Publikasikan Undangan</span>
              </label>
              <label className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 p-3 text-xs font-medium sm:text-sm">
                <input
                  type="checkbox"
                  checked={cfg.enable_rsvp}
                  onChange={(e) => setField("enable_rsvp", e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                />
                <span>Aktifkan Form RSVP</span>
              </label>
              <label className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 p-3 text-xs font-medium sm:text-sm">
                <input
                  type="checkbox"
                  checked={cfg.enable_wishes}
                  onChange={(e) => setField("enable_wishes", e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                />
                <span>Aktifkan Buku Tamu Hari H (sebelum Hari H lewat RSVP)</span>
              </label>
              <label className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 p-3 text-xs font-medium sm:text-sm">
                <input
                  type="checkbox"
                  checked={cfg.show_rsvp_status}
                  onChange={(e) => setField("show_rsvp_status", e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                />
                <span>Tampilkan status Hadir/Tidak di papan ucapan</span>
              </label>
            </div>
          </section>

          {/* Couple & Parents */}
          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div>
              <h2 className="text-sm font-semibold">Profil Mempelai (Orang Tua & Instagram)</h2>
              <p className="text-xs text-[var(--ink-faint)]">
                Nama panggilan default diambil dari Pengaturan ({settings.partner_a_name} &amp; {settings.partner_b_name}).
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-[var(--border)] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Mempelai A ({settings.partner_a_name})
                </p>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Nama Lengkap &amp; Gelar
                  <input
                    value={cfg.partner_a_full_name}
                    onChange={(e) => setField("partner_a_full_name", e.target.value)}
                    placeholder={settings.partner_a_name}
                    className="field-input mt-1"
                  />
                </label>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Keterangan Putra/Putri
                  <input
                    value={cfg.partner_a_child_order}
                    onChange={(e) => setField("partner_a_child_order", e.target.value)}
                    placeholder="cth: Putra pertama dari pasangan"
                    className="field-input mt-1"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-[var(--ink-muted)]">
                    Nama Ayah
                    <input
                      value={cfg.partner_a_father}
                      onChange={(e) => setField("partner_a_father", e.target.value)}
                      placeholder="cth: Bapak Nyoman Subrata, SH"
                      className="field-input mt-1"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[var(--ink-muted)]">
                    Nama Ibu
                    <input
                      value={cfg.partner_a_mother}
                      onChange={(e) => setField("partner_a_mother", e.target.value)}
                      placeholder="cth: Ibu I Gusti Ayu Asrini, SH"
                      className="field-input mt-1"
                    />
                  </label>
                </div>
                {cfg.partner_a_parents && !cfg.partner_a_father && !cfg.partner_a_mother ? (
                  <p className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)]">
                    Data lama: {cfg.partner_a_parents}
                  </p>
                ) : null}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-[var(--ink-muted)]">
                    Asal / Banjar (opsional)
                    <input
                      value={cfg.partner_a_origin}
                      onChange={(e) => setField("partner_a_origin", e.target.value)}
                      placeholder="cth: Br. Tengah, Gianyar"
                      className="field-input mt-1"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[var(--ink-muted)]">
                    Instagram (opsional)
                    <input
                      value={cfg.partner_a_instagram}
                      onChange={(e) => setField("partner_a_instagram", e.target.value)}
                      placeholder="@username"
                      className="field-input mt-1"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-[var(--border)] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Mempelai B ({settings.partner_b_name})
                </p>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Nama Lengkap &amp; Gelar
                  <input
                    value={cfg.partner_b_full_name}
                    onChange={(e) => setField("partner_b_full_name", e.target.value)}
                    placeholder={settings.partner_b_name}
                    className="field-input mt-1"
                  />
                </label>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Keterangan Putra/Putri
                  <input
                    value={cfg.partner_b_child_order}
                    onChange={(e) => setField("partner_b_child_order", e.target.value)}
                    placeholder="cth: Putri pertama dari pasangan"
                    className="field-input mt-1"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-[var(--ink-muted)]">
                    Nama Ayah
                    <input
                      value={cfg.partner_b_father}
                      onChange={(e) => setField("partner_b_father", e.target.value)}
                      placeholder="cth: I Gusti Agung Komang Sutawijaya"
                      className="field-input mt-1"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[var(--ink-muted)]">
                    Nama Ibu
                    <input
                      value={cfg.partner_b_mother}
                      onChange={(e) => setField("partner_b_mother", e.target.value)}
                      placeholder="cth: Ibu Ida Ayu Ketut Alit Wardani"
                      className="field-input mt-1"
                    />
                  </label>
                </div>
                {cfg.partner_b_parents && !cfg.partner_b_father && !cfg.partner_b_mother ? (
                  <p className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)]">
                    Data lama: {cfg.partner_b_parents}
                  </p>
                ) : null}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-[var(--ink-muted)]">
                    Asal / Banjar (opsional)
                    <input
                      value={cfg.partner_b_origin}
                      onChange={(e) => setField("partner_b_origin", e.target.value)}
                      placeholder="cth: Br. Kaja, Denpasar"
                      className="field-input mt-1"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[var(--ink-muted)]">
                    Instagram (opsional)
                    <input
                      value={cfg.partner_b_instagram}
                      onChange={(e) => setField("partner_b_instagram", e.target.value)}
                      placeholder="@username"
                      className="field-input mt-1"
                    />
                  </label>
                </div>
              </div>
            </div>
          </section>

          {/* Bilingual Texts & Sloka */}
          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div>
              <h2 className="text-sm font-semibold">Teks Undangan Dwibahasa (ID / EN)</h2>
              <p className="text-xs text-[var(--ink-faint)]">
                Kolom Bahasa Inggris (EN) bersifat opsional — jika dikosongkan, mode EN otomatis menampilkan teks Bahasa Indonesia.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Subjudul Hero (ID)
                <input
                  value={cfg.hero_subtitle_id}
                  onChange={(e) => setField("hero_subtitle_id", e.target.value)}
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Hero Subtitle (EN, opsional)
                <input
                  value={cfg.hero_subtitle_en}
                  onChange={(e) => setField("hero_subtitle_en", e.target.value)}
                  className="field-input mt-1"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Judul Pembuka (ID)
                <input
                  value={cfg.opening_title_id}
                  onChange={(e) => setField("opening_title_id", e.target.value)}
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Opening Title (EN, opsional)
                <input
                  value={cfg.opening_title_en}
                  onChange={(e) => setField("opening_title_en", e.target.value)}
                  className="field-input mt-1"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Kata Sambutan (ID)
                <textarea
                  rows={3}
                  value={cfg.opening_body_id}
                  onChange={(e) => setField("opening_body_id", e.target.value)}
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Opening Greeting (EN, opsional)
                <textarea
                  rows={3}
                  value={cfg.opening_body_en}
                  onChange={(e) => setField("opening_body_en", e.target.value)}
                  className="field-input mt-1"
                />
              </label>
            </div>

            <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--ink)]">
                  Kutipan Bhagavad Gita / Sloka Suci (opsional)
                </p>
                <span className="text-[11px] text-[var(--ink-faint)]">
                  Tampil di antara Perkenalan Mempelai &amp; Rangkaian Acara
                </span>
              </div>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                1. Sumber / Ayat
                <input
                  value={cfg.sloka_source}
                  onChange={(e) => setField("sloka_source", e.target.value)}
                  placeholder="cth: Bhagavad Gita 9.27"
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                2. Teks Sloka / Ayat Asli (Sanskrit)
                <textarea
                  rows={2}
                  value={cfg.sloka_sanskrit}
                  onChange={(e) => setField("sloka_sanskrit", e.target.value)}
                  placeholder="cth: Yat karosi yad asnasi yaj juhosi dadasi yat, Yat tapasyasi kaunteya tat kurusva mad-arpanam."
                  className="field-input mt-1"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  3. Terjemahan (ID)
                  <textarea
                    rows={3}
                    value={cfg.sloka_id}
                    onChange={(e) => setField("sloka_id", e.target.value)}
                    placeholder="Arti dalam Bahasa Indonesia (kosongkan semua kolom sloka jika tidak ingin ditampilkan)"
                    className="field-input mt-1"
                  />
                </label>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Translation (EN, opsional)
                  <textarea
                    rows={3}
                    value={cfg.sloka_en}
                    onChange={(e) => setField("sloka_en", e.target.value)}
                    placeholder="English translation"
                    className="field-input mt-1"
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Pesan Penutup (ID)
                <textarea
                  rows={2}
                  value={cfg.closing_message_id}
                  onChange={(e) => setField("closing_message_id", e.target.value)}
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Closing Message (EN, opsional)
                <textarea
                  rows={2}
                  value={cfg.closing_message_en}
                  onChange={(e) => setField("closing_message_en", e.target.value)}
                  className="field-input mt-1"
                />
              </label>
            </div>
          </section>
        </div>
      ) : null}

      {tab === "events" ? (
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div>
              <h2 className="text-sm font-semibold">Lokasi &amp; Waktu Utama (Fallback)</h2>
              <p className="text-xs text-[var(--ink-faint)]">
                Tanggal hari H diambil dari Pengaturan ({settings.wedding_date}). Bagian ini dipakai jika daftar Detail Acara di bawah kosong.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <EventTimePicker
                label="Jam Acara Utama"
                value={cfg.main_time_label}
                onChange={(next) => setField("main_time_label", next)}
              />
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Nama Tempat / Venue
                <input
                  value={cfg.main_venue_name}
                  onChange={(e) => setField("main_venue_name", e.target.value)}
                  placeholder="cth: Griya / Kediaman Mempelai"
                  className="field-input mt-1"
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Alamat Lengkap
              <textarea
                rows={2}
                value={cfg.main_venue_address}
                onChange={(e) => setField("main_venue_address", e.target.value)}
                className="field-input mt-1"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Link Google Maps (opsional)
                <input
                  type="url"
                  value={cfg.main_maps_url}
                  onChange={(e) => setField("main_maps_url", e.target.value)}
                  placeholder="https://maps.app.goo.gl/..."
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--ink-muted)]">
                Link Live Streaming (opsional)
                <input
                  type="url"
                  value={cfg.live_stream_url}
                  onChange={(e) => setField("live_stream_url", e.target.value)}
                  placeholder="https://youtube.com/live/..."
                  className="field-input mt-1"
                />
              </label>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Detail Acara (Upacara &amp; Resepsi)</h2>
                <p className="text-xs text-[var(--ink-faint)]">
                  Tambahkan rangkaian acara dengan jam berbeda (mis. Mekala-kalaan pagi, Resepsi malam).
                </p>
              </div>
              <button
                type="button"
                onClick={addEvent}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-subtle)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tambah Acara
              </button>
            </div>

            {cfg.events.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--ink-faint)]">
                Belum ada detail acara — undangan akan menggunakan Lokasi &amp; Waktu Utama di atas.
              </p>
            ) : (
              <div className="space-y-3">
                {cfg.events.map((ev, idx) => {
                  const updateEvent = (patch: Partial<InvitationEvent>) => {
                    const next = cfg.events.map((item, i) => (i === idx ? { ...item, ...patch } : item));
                    setField("events", next);
                  };
                  return (
                    <div key={ev.id} className="space-y-3 rounded-xl border border-[var(--border)] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--accent)]">Acara {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => setField("events", cfg.events.filter((_, i) => i !== idx))}
                          className="inline-flex items-center gap-1 text-xs text-[var(--danger-ink)] hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Nama Acara (ID)
                          <input
                            value={ev.title_id}
                            onChange={(e) => updateEvent({ title_id: e.target.value })}
                            placeholder="cth: Mekala-kalaan / Pawiwahan"
                            className="field-input mt-1"
                          />
                        </label>
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Event Name (EN, opsional)
                          <input
                            value={ev.title_en}
                            onChange={(e) => updateEvent({ title_en: e.target.value })}
                            placeholder="e.g. Balinese Blessing Ceremony"
                            className="field-input mt-1"
                          />
                        </label>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[var(--ink-muted)]">Tanggal Acara</span>
                            {ev.date_label ? (
                              <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                                {ev.date_label}
                              </span>
                            ) : null}
                          </div>
                          <input
                            type="date"
                            value={parseEventDateId(ev.date_label)}
                            onChange={(e) =>
                              updateEvent({
                                date_label: e.target.value ? formatEventDateId(e.target.value) : "",
                              })
                            }
                            className="field-input"
                          />
                        </div>
                        <EventTimePicker
                          label="Waktu Acara"
                          value={ev.time_label}
                          onChange={(next) => updateEvent({ time_label: next })}
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Nama Tempat
                          <input
                            value={ev.venue_name}
                            onChange={(e) => updateEvent({ venue_name: e.target.value })}
                            placeholder="cth: Kediaman Mempelai Pria"
                            className="field-input mt-1"
                          />
                        </label>
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Link Google Maps (opsional)
                          <input
                            type="url"
                            value={ev.maps_url}
                            onChange={(e) => updateEvent({ maps_url: e.target.value })}
                            placeholder="https://maps.app.goo.gl/..."
                            className="field-input mt-1"
                          />
                        </label>
                      </div>
                      <label className="block text-xs font-medium text-[var(--ink-muted)]">
                        Alamat (opsional)
                        <input
                          value={ev.address}
                          onChange={(e) => updateEvent({ address: e.target.value })}
                          className="field-input mt-1"
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {tab === "media" ? (
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold">Foto Cover &amp; Mempelai (Otomatis WebP)</h2>
            <ImageUploadField
              label="Foto Pasangan Cover & Hero"
              hint="Disarankan foto vertikal beresolusi baik. Otomatis dikecilkan & dikompres ke WebP."
              value={cfg.cover_image_url}
              folder="cover"
              aspect="portrait"
              onChange={(url) => setField("cover_image_url", url)}
            />
            <label className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-2.5 text-xs font-medium text-[var(--ink)]">
              <input
                type="checkbox"
                checked={cfg.randomize_cover}
                onChange={(e) => setField("randomize_cover", e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                Acak foto Cover &amp; Hero setiap dibuka (mengambil acak dari foto Cover + Galeri)
              </span>
            </label>
            <ImageUploadField
              label="Foto Bersama Mempelai (Perkenalan, opsional)"
              hint="Tampil di atas profil Mempelai A & B. Bagus jika hanya punya foto berdua dan tidak memakai foto satuan."
              value={cfg.couple_image_url}
              folder="couple"
              aspect="landscape"
              onChange={(url) => setField("couple_image_url", url)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <ImageUploadField
                label={`Foto Mempelai A (${settings.partner_a_name})`}
                hint="Kosongkan jika tidak ingin ditampilkan."
                value={cfg.partner_a_image_url}
                folder="couple"
                aspect="square"
                onChange={(url) => setField("partner_a_image_url", url)}
              />
              <ImageUploadField
                label={`Foto Mempelai B (${settings.partner_b_name})`}
                hint="Kosongkan jika tidak ingin ditampilkan."
                value={cfg.partner_b_image_url}
                folder="couple"
                aspect="square"
                onChange={(url) => setField("partner_b_image_url", url)}
              />
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Galeri Foto Prewedding (maks 10 foto)</h2>
                <p className="text-xs text-[var(--ink-faint)]">
                  Foto otomatis dikecilkan &amp; dikonversi ke WebP sebelum diunggah.
                </p>
              </div>
              <input
                ref={galleryInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleGalleryUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={Boolean(galleryBusy) || cfg.gallery_images.length >= 10}
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-subtle)] disabled:opacity-60"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {galleryBusy ?? `Tambah Foto (${cfg.gallery_images.length}/10)`}
              </button>
            </div>

            {cfg.gallery_images.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--ink-faint)]">
                Belum ada foto galeri. Bagian galeri akan disembunyikan jika kosong.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {cfg.gallery_images.map((item, idx) => (
                  <div key={`${item.url}-${idx}`} className="flex gap-2.5 rounded-xl border border-[var(--border)] p-3">
                    <img
                      src={item.url}
                      alt={item.caption_id || `Galeri ${idx + 1}`}
                      className="h-20 w-20 shrink-0 rounded-lg border border-[var(--border)] object-cover sm:h-24 sm:w-24"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        value={item.caption_id}
                        onChange={(e) =>
                          setField(
                            "gallery_images",
                            cfg.gallery_images.map((g, i) => (i === idx ? { ...g, caption_id: e.target.value } : g))
                          )
                        }
                        placeholder="Keterangan foto (ID, opsional)"
                        className="field-input"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveGalleryItem(idx, -1)}
                            aria-label="Geser naik"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === cfg.gallery_images.length - 1}
                            onClick={() => moveGalleryItem(idx, 1)}
                            aria-label="Geser turun"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setField(
                              "gallery_images",
                              cfg.gallery_images.filter((_, i) => i !== idx)
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--danger-ink)] hover:bg-[var(--danger-bg)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold">Video Prewedding &amp; Musik Undangan</h2>
            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Link Video Prewedding (YouTube / Vimeo / URL MP4 langsung, opsional)
              <input
                type="url"
                value={cfg.video_url}
                onChange={(e) => setField("video_url", e.target.value)}
                placeholder="cth: https://youtu.be/xxxx atau https://youtube.com/watch?v=xxxx"
                className="field-input mt-1"
              />
            </label>
            <AudioUploadField value={cfg.bgm_url} onChange={(url) => setField("bgm_url", url)} />
          </section>
        </div>
      ) : null}

      {tab === "gift" ? (
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Gift Digital (Amplop Digital)</h2>
                <p className="text-xs text-[var(--ink-faint)]">
                  Tambahkan satu atau beberapa rekening bank / e-wallet / QRIS. Kosongkan untuk menyembunyikan bagian ini.
                </p>
              </div>
              <button
                type="button"
                onClick={addGiftAccount}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-subtle)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tambah Rekening / E-Wallet
              </button>
            </div>

            {cfg.gift_accounts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--ink-faint)]">
                Belum ada rekening / e-wallet.
              </p>
            ) : (
              <div className="space-y-3">
                {cfg.gift_accounts.map((acc, idx) => {
                  const updateAcc = (patch: Partial<InvitationGiftAccount>) => {
                    setField(
                      "gift_accounts",
                      cfg.gift_accounts.map((item, i) => (i === idx ? { ...item, ...patch } : item))
                    );
                  };
                  return (
                    <div key={acc.id} className="space-y-3 rounded-xl border border-[var(--border)] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--accent)]">Rekening {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setField(
                              "gift_accounts",
                              cfg.gift_accounts.filter((_, i) => i !== idx)
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs text-[var(--danger-ink)] hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Jenis
                          <select
                            value={acc.kind}
                            onChange={(e) => updateAcc({ kind: e.target.value === "ewallet" ? "ewallet" : "bank" })}
                            className="field-input mt-1"
                          >
                            <option value="bank">Transfer Bank</option>
                            <option value="ewallet">E-Wallet / QRIS</option>
                          </select>
                        </label>
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Nama Bank / E-Wallet
                          <input
                            value={acc.provider_name}
                            onChange={(e) => updateAcc({ provider_name: e.target.value })}
                            placeholder="cth: BCA / Mandiri / GoPay / QRIS"
                            className="field-input mt-1"
                          />
                        </label>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Nomor Rekening / E-Wallet
                          <input
                            value={acc.account_number}
                            onChange={(e) => updateAcc({ account_number: e.target.value })}
                            placeholder="cth: 1234567890"
                            className="field-input tabular mt-1"
                          />
                        </label>
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Atas Nama
                          <input
                            value={acc.account_holder}
                            onChange={(e) => updateAcc({ account_holder: e.target.value })}
                            placeholder="cth: I Putu Bayu Brata"
                            className="field-input mt-1"
                          />
                        </label>
                      </div>
                      <ImageUploadField
                        label="Gambar QRIS (opsional)"
                        value={acc.qris_image_url}
                        folder="gift"
                        aspect="square"
                        onChange={(url) => updateAcc({ qris_image_url: url })}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <label className="block text-xs font-medium text-[var(--ink-muted)]">
              Alamat Kirim Kado Fisik (opsional)
              <textarea
                rows={2}
                value={cfg.gift_address}
                onChange={(e) => setField("gift_address", e.target.value)}
                placeholder="cth: Jl. Melati No. 10, Denpasar (untuk tamu yang ingin kirim hadiah fisik)"
                className="field-input mt-1"
              />
            </label>
          </section>

          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Heart className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                  Love Story (Perjalanan Cinta, opsional)
                </h2>
                <p className="text-xs text-[var(--ink-faint)]">
                  Tampil sebagai timeline manis di undangan. Kosongkan jika tidak ingin dipakai.
                </p>
              </div>
              <button
                type="button"
                onClick={addStory}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-subtle)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tambah Momen
              </button>
            </div>

            {cfg.stories.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--ink-faint)]">
                Belum ada momen Love Story.
              </p>
            ) : (
              <div className="space-y-3">
                {cfg.stories.map((st, idx) => {
                  const updateStory = (patch: Partial<InvitationStoryItem>) => {
                    setField(
                      "stories",
                      cfg.stories.map((item, i) => (i === idx ? { ...item, ...patch } : item))
                    );
                  };
                  return (
                    <div key={st.id} className="space-y-3 rounded-xl border border-[var(--border)] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--accent)]">Momen {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setField(
                              "stories",
                              cfg.stories.filter((_, i) => i !== idx)
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs text-[var(--danger-ink)] hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Tahun / Tanggal
                          <input
                            value={st.date_label}
                            onChange={(e) => updateStory({ date_label: e.target.value })}
                            placeholder="cth: 2021 / Juni 2024"
                            className="field-input mt-1"
                          />
                        </label>
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Judul (ID)
                          <input
                            value={st.title_id}
                            onChange={(e) => updateStory({ title_id: e.target.value })}
                            placeholder="cth: Pertama Bertemu"
                            className="field-input mt-1"
                          />
                        </label>
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Title (EN, opsional)
                          <input
                            value={st.title_en}
                            onChange={(e) => updateStory({ title_en: e.target.value })}
                            className="field-input mt-1"
                          />
                        </label>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Cerita (ID)
                          <textarea
                            rows={2}
                            value={st.body_id}
                            onChange={(e) => updateStory({ body_id: e.target.value })}
                            className="field-input mt-1"
                          />
                        </label>
                        <label className="block text-xs font-medium text-[var(--ink-muted)]">
                          Story (EN, opsional)
                          <textarea
                            rows={2}
                            value={st.body_en}
                            onChange={(e) => updateStory({ body_en: e.target.value })}
                            className="field-input mt-1"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {tab === "wishes" ? (
        <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div>
            <h2 className="text-sm font-semibold">Moderasi Ucapan &amp; Doa Tamu ({wishes.length})</h2>
            <p className="text-xs text-[var(--ink-faint)]">
              Ucapan baru tampil langsung di buku tamu undangan; Anda dapat menyembunyikan atau menghapus ucapan di sini.
            </p>
          </div>
          {wishes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--ink-faint)]">
              Belum ada ucapan dari tamu.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {wishes.map((w) => (
                <div key={w.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{w.sender_name}</span>
                      {w.attendance_snapshot ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            w.attendance_snapshot === "hadir"
                              ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
                              : "bg-[var(--danger-bg)] text-[var(--danger-ink)]"
                          }`}
                        >
                          {w.attendance_snapshot === "hadir" ? "Hadir" : "Tidak Hadir"}
                        </span>
                      ) : null}
                      {!w.is_visible ? (
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--ink-faint)]">
                          Disembunyikan
                        </span>
                      ) : null}
                      <span className="text-[11px] text-[var(--ink-faint)]">
                        {formatDateTimeId(w.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--ink-muted)]">{w.message}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          await toggleWishVisibility(w.id, !w.is_visible);
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                    >
                      {w.is_visible ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Sembunyikan
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Tampilkan
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setPendingDeleteWish(w)}
                      aria-label={`Hapus ucapan ${w.sender_name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {showStickyBar ? (
        <div className="no-print fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/95 p-2 shadow-lg backdrop-blur-md lg:hidden">
          {previewUrl ? (
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview</span>
            </a>
          ) : null}
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex flex-[1.5] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPending ? "Menyimpan…" : "Simpan & Publikasikan"}</span>
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={pendingDeleteWish !== null}
        title="Hapus Ucapan Tamu"
        message={
          pendingDeleteWish
            ? `Yakin ingin menghapus ucapan dari "${pendingDeleteWish.sender_name}"?`
            : ""
        }
        confirmLabel="Ya, Hapus"
        pending={isPending}
        onConfirm={() => {
          if (!pendingDeleteWish) return;
          const target = pendingDeleteWish;
          startTransition(async () => {
            await deleteWish(target.id);
            setPendingDeleteWish(null);
          });
        }}
        onClose={() => setPendingDeleteWish(null)}
      />
    </form>
  );
}
