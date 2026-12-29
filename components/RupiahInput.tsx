"use client";

import { useRef, useState } from "react";

const rupiahDigitsFormatter = new Intl.NumberFormat("id-ID");

export function formatRupiahInput(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  return `Rp ${rupiahDigitsFormatter.format(Math.round(value))}`;
}

export function parseRupiahDigits(raw: string): number {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return 0;
  return Math.min(100_000_000_000, Number(digits));
}

interface RupiahInputProps {
  name: string;
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  disabled?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
}

export function RupiahInput({
  name,
  value,
  defaultValue = 0,
  onValueChange,
  disabled = false,
  required = false,
  autoFocus = false,
  placeholder = "Rp 0",
  className = "field-input tabular mt-1",
}: RupiahInputProps) {
  const isControlled = value !== undefined;
  const [internal, setInternal] = useState<number>(() => Math.max(0, Math.round(defaultValue || 0)));
  const current = isControlled ? Math.max(0, Math.round(value || 0)) : internal;
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const cursor = el.selectionStart ?? el.value.length;
    const digitsBeforeCursor = el.value.slice(0, cursor).replace(/\D/g, "").length;

    const next = parseRupiahDigits(el.value);
    if (!isControlled) setInternal(next);
    onValueChange?.(next);

    const formatted = formatRupiahInput(next);
    requestAnimationFrame(() => {
      const target = inputRef.current;
      if (!target || document.activeElement !== target) return;
      if (!formatted) {
        target.setSelectionRange(0, 0);
        return;
      }
      if (digitsBeforeCursor === 0) {
        const firstDigitIdx = formatted.search(/\d/);
        const pos = firstDigitIdx >= 0 ? firstDigitIdx : formatted.length;
        target.setSelectionRange(pos, pos);
        return;
      }
      let seen = 0;
      let nextPos = formatted.length;
      for (let i = 0; i < formatted.length; i += 1) {
        if (/\d/.test(formatted[i])) {
          seen += 1;
          if (seen === digitsBeforeCursor) {
            nextPos = i + 1;
            break;
          }
        }
      }
      target.setSelectionRange(nextPos, nextPos);
    });
  };

  return (
    <>
      <input type="hidden" name={name} value={current} />
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        value={formatRupiahInput(current)}
        onChange={handleChange}
        disabled={disabled}
        required={required && current === 0 ? false : required}
        autoFocus={autoFocus}
        placeholder={placeholder}
        className={className}
      />
    </>
  );
}
