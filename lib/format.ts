const MONTHS_LONG = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

export function formatIdr(value: number): string {
  const rounded = Math.round(value || 0);
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}Rp ${abs}`;
}

export function formatCompactIdr(value: number): string {
  const n = Math.abs(value || 0);
  const sign = value < 0 ? "-" : "";
  if (n >= 1_000_000_000) return `${sign}Rp ${(n / 1_000_000_000).toFixed(1)} M`;
  if (n >= 1_000_000) {
    const jt = n / 1_000_000;
    return `${sign}Rp ${Number.isInteger(jt) ? jt : jt.toFixed(1)} jt`;
  }
  return formatIdr(value);
}

const WEEKDAYS_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** Format YYYY-MM-DD to `"Kamis, 1 April 2027"`. */
export function formatEventDateId(isoDate: string): string {
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return isoDate;
  const dt = new Date(Date.UTC(year, month - 1, day));
  const weekday = WEEKDAYS_ID[dt.getUTCDay()];
  return `${weekday}, ${day} ${MONTHS_LONG[month - 1]} ${year}`;
}

/** Parse `"Kamis, 1 April 2027"` or `"1 April 2027"` back to `YYYY-MM-DD`. */
export function parseEventDateId(label: string): string {
  const trimmed = label.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const m = trimmed.match(/(?:[A-Za-z]+,\s*)?(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!m) return "";
  const day = Number(m[1]);
  const monthIdx = MONTHS_LONG.findIndex((name) => name.toLowerCase() === m[2].toLowerCase());
  const year = Number(m[3]);
  if (monthIdx === -1 || day < 1 || day > 31 || !year) return "";
  return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Format HH:MM start/end into `"10.00 - 14.00 WITA"` or `"10.00 WITA - Selesai"`. */
export function formatEventTimeRange(start: string, end: string, tz = "WITA"): string {
  const s = start.trim().replace(":", ".");
  if (!s) return "";
  const e = end.trim().replace(":", ".");
  const zone = tz.trim();
  if (e) {
    return zone ? `${s} - ${e} ${zone}` : `${s} - ${e}`;
  }
  return zone ? `${s} ${zone} - Selesai` : `${s} - Selesai`;
}

/** Extract start/end HH:MM and timezone from `"10.00 - 14.00 WITA"` or `"10.00 WITA - Selesai"`. */
export function parseEventTimeRange(label: string): { start: string; end: string; tz: string } {
  const matches = Array.from(label.matchAll(/(\d{1,2})[.:](\d{2})/g)).map(
    (m) => `${m[1].padStart(2, "0")}:${m[2]}`
  );
  const tzMatch = label.match(/\b(WITA|WIB|WIT)\b/i);
  return {
    start: matches[0] ?? "",
    end: matches[1] ?? "",
    tz: tzMatch ? tzMatch[1].toUpperCase() : "WITA",
  };
}

export function formatDateId(iso: string | null | undefined, short = false): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return iso;
  const monthName = (short ? MONTHS_SHORT : MONTHS_LONG)[m - 1];
  const dayStr = short ? String(d).padStart(2, "0") : String(d);
  return `${dayStr} ${monthName} ${y}`;
}

export function formatDateTimeId(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  // Fixed WIB (UTC+7) so SSR and client browser produce identical timestamps.
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const day = String(wib.getUTCDate()).padStart(2, "0");
  const month = MONTHS_SHORT[wib.getUTCMonth()];
  const year = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hh}.${mm}`;
}

export function waLink(rawPhone: string, message?: string): string | null {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 9) return null;
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  if (message && message.trim()) {
    return `https://wa.me/${normalized}?text=${encodeURIComponent(message.trim())}`;
  }
  return `https://wa.me/${normalized}`;
}

export const DEFAULT_WA_INVITE_TEMPLATE = [
  "Kepada Yth.",
  "*{nama}*",
  "",
  "Om Swastyastu",
  "",
  "Tanpa mengurangi rasa hormat, perkenankan kami mengundang Bapak/Ibu/Saudara/i, teman sekaligus sahabat, untuk menghadiri acara pernikahan kami ({pasangan}) pada {tanggal} di {lokasi}.",
  "",
  "Berikut link undangan kami untuk info lengkap dari acara bisa kunjungi :",
  "",
  "{link}",
  "",
  "Merupakan suatu kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan untuk hadir dan memberikan doa restu.",
  "",
  "Om Shanti, Shanti, Shanti, Om.",
].join("\n");

export function buildGuestInviteUrl(baseUrl: string | null | undefined, inviteCode: string | null | undefined): string {
  const cleanBase = (baseUrl ?? "").trim().replace(/\/+$/, "");
  const code = (inviteCode ?? "").trim();
  if (!cleanBase) return code ? `/?to=${encodeURIComponent(code)}` : "";
  return code ? `${cleanBase}/?to=${encodeURIComponent(code)}` : cleanBase;
}

export function slugifyInviteCode(name: string, randomSuffix?: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28)
    .replace(/-+$/g, "");
  const prefix = base || "tamu";
  const alphabet = "23456789abcdefghjkmnpqrstuvwxyz";
  let suffix = randomSuffix?.trim().toLowerCase().replace(/[^a-z0-9]/g, "") ?? "";
  if (!suffix) {
    for (let i = 0; i < 4; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `${prefix}-${suffix}`;
}

export function formatWaInviteMessage(
  template: string | null | undefined,
  vars: {
    name: string;
    coupleName: string;
    weddingDate: string;
    location: string;
    link?: string;
    code?: string | null;
  }
): string {
  const base = template && template.trim() ? template : DEFAULT_WA_INVITE_TEMPLATE;
  return base
    .replaceAll("{nama}", vars.name)
    .replaceAll("{pasangan}", vars.coupleName)
    .replaceAll("{tanggal}", formatDateId(vars.weddingDate))
    .replaceAll("{lokasi}", vars.location)
    .replaceAll("{link}", vars.link ?? "")
    .replaceAll("{kode}", vars.code ?? "");
}

export function igLink(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http")) return trimmed;
  if (trimmed.startsWith("@")) return `https://instagram.com/${trimmed.slice(1)}`;
  if (trimmed.includes(".")) return `https://${trimmed}`;
  return `https://instagram.com/${trimmed}`;
}

export const PHASE_LABELS = {
  prewedding: "Prewedding",
  adat: "Prosesi Adat",
  resepsi: "Resepsi & Pesta",
} as const;

export const STATUS_LABELS = {
  belum: "Belum",
  dp: "DP",
  lunas: "Lunas",
} as const;

export const RSVP_LABELS = {
  belum: "Menunggu",
  hadir: "Hadir",
  tidak: "Tidak",
} as const;
