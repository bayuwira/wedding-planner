import { PinLoginForm } from "@/components/PinLoginForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-faint)]">
          Pawiwahan Bali
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-[var(--ink)]">
          Wedding Planner
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Ruang privat pasangan. Masukkan PIN untuk mengakses anggaran dan jadwal.
        </p>
        <PinLoginForm />
      </div>
    </main>
  );
}
