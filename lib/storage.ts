import { getDb } from "./db";

export const INVITATION_ASSETS_BUCKET = "invitation-assets";

/** Extract the object path inside `invitation-assets` from a public Supabase Storage URL. */
export function extractAssetStoragePath(url: string | null | undefined): string | null {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return null;
  const supabaseBase = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  if (!supabaseBase || !trimmed.startsWith(supabaseBase)) return null;
  const marker = `/storage/v1/object/public/${INVITATION_ASSETS_BUCKET}/`;
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = trimmed.slice(idx + marker.length).split("?")[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

/** Remove orphaned files from Supabase Storage; logs and ignores missing-object errors. */
export async function deleteOrphanedInvitationAssets(urls: Array<string | null | undefined>): Promise<void> {
  const paths = Array.from(
    new Set(urls.map((u) => extractAssetStoragePath(u)).filter((p): p is string => Boolean(p)))
  );
  if (paths.length === 0) return;
  try {
    await getDb().storage.from(INVITATION_ASSETS_BUCKET).remove(paths);
  } catch (err) {
    console.warn("Failed to remove orphaned invitation assets:", err);
  }
}
