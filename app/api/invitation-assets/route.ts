import { NextResponse } from "next/server";
import { hasValidSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deleteOrphanedInvitationAssets, INVITATION_ASSETS_BUCKET } from "@/lib/storage";

const ALLOWED_FOLDERS = new Set(["cover", "couple", "gallery", "gift", "audio"]);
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

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

export async function POST(req: Request) {
  if (!(await hasValidSession())) {
    return NextResponse.json({ error: "Sesi berakhir, silakan masukkan PIN lagi." }, { status: 401 });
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
  const mime = file.type.toLowerCase();
  const ext = isAudio ? AUDIO_MIME_TYPES.get(mime) : IMAGE_MIME_TYPES.get(mime);

  if (!ext) {
    return NextResponse.json(
      { error: isAudio ? "Format musik harus MP3, M4A, atau OGG." : "Format gambar harus WebP, JPG, atau PNG." },
      { status: 400 }
    );
  }

  const maxBytes = isAudio ? MAX_AUDIO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: isAudio ? "Ukuran musik maksimal 5 MB." : "Ukuran gambar maksimal 2 MB setelah kompresi." },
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
