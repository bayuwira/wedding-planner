"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  backdropDismiss?: "confirm" | "instant";
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  backdropDismiss = "confirm",
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const downOnBackdrop = useRef(false);
  const titleId = useId();
  const [armedClose, setArmedClose] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) setArmedClose(false);
  }, [open]);

  useEffect(() => {
    if (!armedClose) return;
    const timer = setTimeout(() => setArmedClose(false), 3000);
    return () => clearTimeout(timer);
  }, [armedClose]);

  const handleBackdropAttempt = () => {
    if (backdropDismiss === "instant" || armedClose) {
      setArmedClose(false);
      onClose();
      return;
    }
    setArmedClose(true);
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (e.target === ref.current && downOnBackdrop.current) {
          handleBackdropAttempt();
        }
        downOnBackdrop.current = false;
      }}
      onCancel={(e) => {
        if (backdropDismiss === "confirm" && !armedClose) {
          e.preventDefault();
          setArmedClose(true);
        }
      }}
      onClose={(e) => {
        e.currentTarget.returnValue = "";
        setArmedClose(false);
        onClose();
      }}
    >
      {open ? (
        <>
          <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-5 py-4">
            <h2 id={titleId} className="text-base font-semibold tracking-tight">
              {title}
            </h2>
            <button
              type="button"
              onClick={() => {
                setArmedClose(false);
                onClose();
              }}
              aria-label="Tutup dialog"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {armedClose ? (
            <div
              role="status"
              className="border-b border-[var(--warn-ink)]/15 bg-[var(--warn-bg)] px-5 py-2 text-xs font-medium text-[var(--warn-ink)]"
            >
              Ketuk area luar sekali lagi untuk menutup dialog.
            </div>
          ) : null}
          <div className="p-5">{children}</div>
        </>
      ) : null}
    </dialog>
  );
}
