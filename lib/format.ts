const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatIdr(value: number): string {
  return idrFormatter.format(Math.round(value || 0));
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

export function formatDateId(iso: string | null | undefined, short = false): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(Date.UTC(y, m - 1, d));
  return (short ? shortDateFormatter : dateFormatter).format(date);
}

export function waLink(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 9) return null;
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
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
