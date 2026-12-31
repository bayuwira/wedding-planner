import { NextResponse } from "next/server";
import { hasValidSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deleteOrphanedInvitationAssets, INVITATION_ASSETS_BUCKET } from "@/lib/storage";

const ALLOWED_FOLDERS = new Set(["cover", "couple", "gallery", "gift", "audio", "video"]);
const IMAGE_MIME_TYPES = new Map<string, string>([
  ["image/webp", "webp"],
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
]);
const AUDIO_MIME_TYPES = new Map<string, string>([
  ["audio/mpeg", "mp3"],
  ["audio/mp3", "mp3"],
  ["audio/ogg", "ogg"],
  ["audio/mp4", "m4a"],
  ["audio/x-m4a", "m4a"],
]);
const VIDEO_MIME_TYPES = new Map<string, string>([
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
  ["video/quicktime", "mov"],
]);

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export async function POST(req: Request) {
  if (!(await hasValidSession())) {
    return NextResponse.json({ error: "Sesi berakhir, silakan masukkan PIN lagi." }, { status: 401 });
  }

  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();

  // Signed direct-to-Supabase upload flow for videos (bypasses Vercel's 4.5 MB body limit)
  if (contentType.includes("application/json")) {
    const body = (await req.json().catch(() => null)) as {
      action?: string;
      mimeType?: string;
      size?: number;
    } | null;

    if (body?.action !== "sign-video-upload") {
      return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
    }

    const mime = String(body.mimeType ?? "").toLowerCase().trim();
    const ext = VIDEO_MIME_TYPES.get(mime);
    if (!ext) {
      return NextResponse.json(
        { error: "Format video harus MP4, WebM, atau MOV." },
        { status: 400 }
      );
    }

    const size = Number(body.size ?? 0);
    if (!Number.isFinite(size) || size <= 0 || size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { error: "Ukuran video maksimal 50 MB." },
        { status: 400 }
      );
    }

    const rand = Math.random().toString(36).slice(2, 8);
    const path = `video/${Date.now()}-${rand}.${ext}`;
    const db = getDb();

    const { data: signedData, error: signError } = await db.storage
      .from(INVITATION_ASSETS_BUCKET)
      .createSignedUploadUrl(path);

    if (signError || !signedData?.signedUrl) {
      return NextResponse.json(
        { error: signError?.message || "Gagal menyiapkan upload video." },
        { status: 500 }
      );
    }

    const { data: pubData } = db.storage.from(INVITATION_ASSETS_BUCKET).getPublicUrl(path);
    return NextResponse.json({
      signedUrl: signedData.signedUrl,
      publicUrl: pubData.publicUrl,
      path,
    });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  const folderRaw = String(formData.get("folder") ?? "gallery").trim();
  const previousUrl = String(formData.get("previousUrl") ?? "").trim();

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File tidak ditemukan." }, { status: 400 });
  }

  const folder = ALLOWED_FOLDERS.has(folderRaw) ? folderRaw : "gallery";
  const isAudio = folder === "audio";
  const isVideo = folder === "video";
  const mime = file.type.toLowerCase();
  const ext = isAudio
    ? AUDIO_MIME_TYPES.get(mime)
    : isVideo
      ? VIDEO_MIME_TYPES.get(mime)
      : IMAGE_MIME_TYPES.get(mime);

  if (!ext) {
    return NextResponse.json(
      {
        error: isAudio
          ? "Format musik harus MP3, M4A, atau OGG."
          : isVideo
            ? "Format video harus MP4, WebM, atau MOV."
            : "Format gambar harus WebP, JPG, atau PNG.",
      },
      { status: 400 }
    );
  }

  const maxBytes = isAudio ? MAX_AUDIO_BYTES : isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    return NextResponse.json(
      {
        error: isAudio
          ? "Ukuran musik maksimal 5 MB."
          : isVideo
            ? "Ukuran video maksimal 50 MB."
            : "Ukuran gambar maksimal 2 MB setelah kompresi.",
      },
      { status: 400 }
    );
  }

  const rand = Math.random().toString(36).slice(2, 8);
  const path = `${folder}/${Date.now()}-${rand}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const db = getDb();
  const { error: uploadError } = await db.storage.from(INVITATION_ASSETS_BUCKET).upload(path, buffer, {
    contentType: mime,
    cacheControl: "31536000",
    upsert: false,
  });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data } = db.storage.from(INVITATION_ASSETS_BUCKET).getPublicUrl(path);
  if (previousUrl) {
    await deleteOrphanedInvitationAssets([previousUrl]);
  }

  return NextResponse.json({ url: data.publicUrl });
}

export async function DELETE(req: Request) {
  if (!(await hasValidSession())) {
    return NextResponse.json({ error: "Sesi berakhir, silakan masukkan PIN lagi." }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { url?: string } | null;
  if (!body?.url) {
    return NextResponse.json({ error: "URL wajib diisi." }, { status: 400 });
  }
  await deleteOrphanedInvitationAssets([body.url]);
  return NextResponse.json({ ok: true });
}
