"use client";

import { useRef, useState } from "react";
import { Film, ImagePlus, Music, Trash2, Upload } from "lucide-react";

export type AssetFolder = "cover" | "couple" | "gallery" | "gift" | "audio" | "video";

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Gagal membaca file gambar."));
    };
    img.src = objectUrl;
  });
}

/** Resize and compress any JPG/PNG/WebP in the browser into a lightweight WebP file. */
export async function compressImageToWebP(
  file: File,
  maxDimension = 1600,
  quality = 0.82
): Promise<{ file: File; originalKb: number; compressedKb: number }> {
  const originalKb = Math.max(1, Math.round(file.size / 1024));
  const img = await loadImageElement(file);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung kompresi canvas.");
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  if (!blob) throw new Error("Gagal mengonversi gambar ke WebP.");

  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  const webpFile = new File([blob], `${baseName}.webp`, { type: "image/webp" });
  const compressedKb = Math.max(1, Math.round(webpFile.size / 1024));
  return { file: webpFile, originalKb, compressedKb };
}

export async function uploadInvitationAsset(
  file: File,
  folder: AssetFolder,
  previousUrl?: string
): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("folder", folder);
  if (previousUrl) fd.append("previousUrl", previousUrl);

  const res = await fetch("/api/invitation-assets", { method: "POST", body: fd });
  const data = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!res.ok || !data?.url) {
    throw new Error(data?.error || "Gagal mengunggah file.");
  }
  return data.url;
}

export async function uploadInvitationVideo(
  file: File,
  previousUrl?: string
): Promise<string> {
  const mimeType = file.type || "video/mp4";
  const signRes = await fetch("/api/invitation-assets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "sign-video-upload",
      mimeType,
      size: file.size,
    }),
  });
  const signData = (await signRes.json().catch(() => null)) as {
    signedUrl?: string;
    publicUrl?: string;
    error?: string;
  } | null;

  if (!signRes.ok || !signData?.signedUrl || !signData?.publicUrl) {
    throw new Error(signData?.error || "Gagal menyiapkan upload video.");
  }

  try {
    const putRes = await fetch(signData.signedUrl, {
      method: "PUT",
      headers: { "Content-Type": mimeType },
      body: file,
    });
    if (!putRes.ok) {
      throw new Error(`Upload storage gagal (${putRes.status}).`);
    }
    if (previousUrl) {
      void fetch("/api/invitation-assets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: previousUrl }),
      }).catch(() => {});
    }
    return signData.publicUrl;
  } catch (err) {
    if (file.size <= 4 * 1024 * 1024) {
      return uploadInvitationAsset(file, "video", previousUrl);
    }
    throw err instanceof Error ? err : new Error("Gagal mengunggah video ke storage.");
  }
}

export function ImageUploadField({
  label,
  hint,
  value,
  folder,
  onChange,
  aspect = "landscape",
}: {
  label: string;
  hint?: string;
  value: string;
  folder: Exclude<AssetFolder, "audio" | "video">;
  onChange: (nextUrl: string) => void;
  aspect?: "portrait" | "landscape" | "square";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const { file: webpFile, originalKb, compressedKb } = await compressImageToWebP(file);
      const url = await uploadInvitationAsset(webpFile, folder, value || undefined);
      onChange(url);
      setStatus(`Teroptimasi WebP: ${originalKb} KB → ${compressedKb} KB`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses gambar.");
    } finally {
      setBusy(false);
    }
  };

  const thumbClass =
    aspect === "portrait"
      ? "h-28 w-20"
      : aspect === "square"
        ? "h-24 w-24"
        : "h-24 w-36";

  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--ink)]">{label}</p>
          {hint ? <p className="text-[11px] leading-relaxed text-[var(--ink-faint)]">{hint}</p> : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFile}
          className="hidden"
        />
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? "Mengompres…" : value ? "Ganti Foto" : "Pilih Foto"}
          </button>
          {value ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onChange("");
                setStatus(null);
              }}
              aria-label={`Hapus ${label}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {value ? (
        <div className="flex items-center gap-3">
          <img
            src={value}
            alt={label}
            className={`${thumbClass} rounded-lg border border-[var(--border)] object-cover`}
          />
          <p className="min-w-0 flex-1 truncate text-[11px] text-[var(--ink-faint)]">{value}</p>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-[var(--border)] px-3 py-2.5 text-xs text-[var(--ink-faint)]">
          <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Belum ada foto dipilih (otomatis dikompres ke WebP saat unggah).</span>
        </div>
      )}

      {status ? <p className="text-[11px] font-medium text-[var(--ok-ink)]">{status}</p> : null}
      {error ? <p className="text-[11px] text-[var(--danger-ink)]">{error}</p> : null}
    </div>
  );
}

export function AudioUploadField({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextUrl: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError("Ukuran file musik maksimal 5 MB.");
      return;
    }
    setBusy(true);
    try {
      const url = await uploadInvitationAsset(file, "audio", value || undefined);
      onChange(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunggah musik.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--ink)]">Musik Undangan (MP3 / M4A / OGG, maks 5 MB)</p>
          <p className="text-[11px] leading-relaxed text-[var(--ink-faint)]">
            Otomatis diputar saat tamu menekan &ldquo;Buka Undangan&rdquo;; dapat dimatikan/nyalakan lewat tombol suara.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="audio/mpeg,audio/mp3,audio/mp4,audio/ogg,.mp3,.m4a,.ogg"
          onChange={handleFile}
          className="hidden"
        />
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
          >
            <Music className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? "Mengunggah…" : value ? "Ganti Musik" : "Pilih File Musik"}
          </button>
          {value ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChange("")}
              aria-label="Hapus musik undangan"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {value ? (
        <audio controls src={value} className="h-9 w-full" preload="none" />
      ) : null}

      <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
        Atau tempel URL audio langsung (opsional)
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://..."
          className="field-input mt-1"
        />
      </label>

      {error ? <p className="text-[11px] text-[var(--danger-ink)]">{error}</p> : null}
    </div>
  );
}

function isDirectVideoFileUrl(raw: string): boolean {
  return /\.(mp4|webm|mov)(\?.*)?$/i.test(raw.trim());
}

export function VideoUploadField({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextUrl: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    if (file.size > 50 * 1024 * 1024) {
      setError("Ukuran file video maksimal 50 MB.");
      return;
    }
    setBusy(true);
    try {
      const url = await uploadInvitationVideo(file, value || undefined);
      onChange(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunggah video.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--ink)]">
            Video Prewedding (MP4 / WebM / MOV, maks 50 MB)
          </p>
          <p className="text-[11px] leading-relaxed text-[var(--ink-faint)]">
            Unggah langsung file video (disarankan MP4 720p &lt; 20 MB agar cepat dimuat tamu) atau tempel link YouTube/Vimeo di bawah.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
          onChange={handleFile}
          className="hidden"
        />
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? "Mengunggah…" : value ? "Ganti Video" : "Upload Video"}
          </button>
          {value ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChange("")}
              aria-label="Hapus video prewedding"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {value && isDirectVideoFileUrl(value) ? (
        <video
          controls
          playsInline
          preload="metadata"
          src={value}
          className="max-h-56 w-full rounded-lg bg-black object-contain"
        />
      ) : null}

      <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
        Atau tempel link YouTube / Vimeo / URL MP4 langsung (opsional)
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="cth: https://youtu.be/xxxx atau unggah video di atas"
          className="field-input mt-1"
        />
      </label>

      {error ? (
        <p role="alert" className="text-[11px] text-[var(--danger-ink)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
