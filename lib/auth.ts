import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const SESSION_COOKIE = "wp_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

let warnedMissingSessionSecret = false;

function getSecret(): string {
  const sessionSecret = (process.env.SESSION_SECRET || "").trim();
  if (sessionSecret) return `wp-v1:${sessionSecret}`;
  const pin = (process.env.APP_PIN || "").trim();
  if (!pin) throw new Error("Missing APP_PIN or SESSION_SECRET environment variable");
  if (process.env.NODE_ENV === "production" && !warnedMissingSessionSecret) {
    warnedMissingSessionSecret = true;
    console.warn("[wedding-planner] SESSION_SECRET is unset; falling back to APP_PIN for session HMAC.");
  }
  return `wp-v1:${pin}`;
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacHexWithKey(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return toHex(sig);
}

async function hmacHex(payload: string): Promise<string> {
  return hmacHexWithKey(getSecret(), payload);
}

/** Extracts the best non-spoofable client IP available on Vercel / proxies. */
export function getTrustedClientIp(hdrs: Headers): string {
  const vercelIp = hdrs.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;
  const cfIp = hdrs.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = hdrs.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = hdrs.get("x-forwarded-for")
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (forwarded && forwarded.length > 0) return forwarded[forwarded.length - 1];
  return "local";
}

/** Signs an expiring admin preview link for wedding-invitation (`?preview=1&previewName=...&exp=...&sig=...`). */
export async function buildSignedPreviewUrl(
  baseUrl: string,
  previewName: string,
  ttlMs = 2 * 60 * 60 * 1000
): Promise<string> {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  if (!cleanBase) return "";
  const secret = (process.env.INVITATION_PREVIEW_SECRET || process.env.REVALIDATE_SECRET || "").trim();
  const cleanName = previewName.trim().slice(0, 80);
  const params = new URLSearchParams({ preview: "1" });
  if (cleanName) params.set("previewName", cleanName);
  if (secret) {
    const exp = String(Date.now() + ttlMs);
    const sig = await hmacHexWithKey(`preview-v1:${secret}`, `${exp}:${cleanName}`);
    params.set("exp", exp);
    params.set("sig", sig);
  }
  return `${cleanBase}/?${params.toString()}`;
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPin(input: string): Promise<boolean> {
  const expected = (process.env.APP_PIN || "").trim();
  const actual = input.trim();
  if (!expected || !actual) return false;
  // Hash both sides so length isn't leaked via timing.
  const [h1, h2] = await Promise.all([hmacHex(`pin:${expected}`), hmacHex(`pin:${actual}`)]);
  return safeEqual(h1, h2);
}

export async function createSessionToken(): Promise<string> {
  const exp = Date.now() + SESSION_MAX_AGE * 1000;
  const payload = `${exp}`;
  const sig = await hmacHex(payload);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const exp = Number(payload);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expectedSig = await hmacHex(payload);
  return safeEqual(sig, expectedSig);
}

export async function setSessionCookie(): Promise<void> {
  const token = await createSessionToken();
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function hasValidSession(): Promise<boolean> {
  const jar = await cookies();
  return verifySessionToken(jar.get(SESSION_COOKIE)?.value);
}

export async function requireSession(): Promise<void> {
  if (!(await hasValidSession())) redirect("/login");
}

export async function assertSession(): Promise<void> {
  if (!(await hasValidSession())) throw new Error("Sesi berakhir, silakan masukkan PIN lagi.");
}
