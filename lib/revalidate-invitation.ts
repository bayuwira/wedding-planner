import { getInvitationConfig } from "./db";

/** Notify the public wedding-invitation app to clear its cached config & wishes. */
export async function triggerInvitationRevalidate(explicitBaseUrl?: string): Promise<void> {
  const secret = (process.env.REVALIDATE_SECRET ?? "").trim();
  if (!secret) return;

  let baseUrl = (explicitBaseUrl ?? "").trim();
  if (!baseUrl) {
    try {
      const cfg = await getInvitationConfig();
      baseUrl = cfg.invitation_base_url.trim();
    } catch {
      baseUrl = "";
    }
  }
  if (!baseUrl) baseUrl = (process.env.INVITATION_URL ?? "").trim();
  if (!baseUrl) return;

  const target = `${baseUrl.replace(/\/+$/, "")}/api/revalidate`;
  try {
    const res = await fetch(target, {
      method: "POST",
      headers: { "x-revalidate-secret": secret },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      console.warn(`Invitation revalidate returned ${res.status} from ${target}`);
    }
  } catch (err) {
    console.warn("Invitation revalidate webhook skipped/failed:", err);
  }
}
