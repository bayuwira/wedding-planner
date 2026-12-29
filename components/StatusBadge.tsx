import { RSVP_LABELS, STATUS_LABELS } from "@/lib/format";
import type { PaymentStatus, RsvpStatus } from "@/lib/types";

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const styles: Record<PaymentStatus, string> = {
    lunas: "bg-[var(--ok-bg)] text-[var(--ok-ink)]",
    dp: "bg-[var(--warn-bg)] text-[var(--warn-ink)]",
    belum: "bg-[var(--surface-subtle)] text-[var(--ink-muted)]",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function RsvpBadge({ status }: { status: RsvpStatus }) {
  const styles: Record<RsvpStatus, string> = {
    hadir: "bg-[var(--ok-bg)] text-[var(--ok-ink)]",
    belum: "bg-[var(--warn-bg)] text-[var(--warn-ink)]",
    tidak: "bg-[var(--danger-bg)] text-[var(--danger-ink)]",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}>
      {RSVP_LABELS[status]}
    </span>
  );
}
