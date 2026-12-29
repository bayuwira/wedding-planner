"use client";

import { AlertTriangle } from "lucide-react";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  pendingLabel?: string;
  tone?: "danger" | "accent";
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title = "Konfirmasi Hapus",
  message,
  confirmLabel = "Ya, Hapus",
  pendingLabel = "Memproses…",
  tone = "danger",
  pending = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const isAccent = tone === "accent";
  return (
    <Modal open={open} onClose={onClose} title={title} backdropDismiss="instant">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
              isAccent
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "bg-[var(--danger-bg)] text-[var(--danger-ink)]"
            }`}
          >
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="pt-1 text-sm leading-relaxed text-[var(--ink-muted)]">{message}</p>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-60"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60 ${
              isAccent ? "bg-[var(--accent)] hover:bg-[var(--accent-hover)]" : "bg-[var(--danger-ink)]"
            }`}
          >
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
