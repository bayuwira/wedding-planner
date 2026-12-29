"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  CalendarClock,
  CheckSquare,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MailOpen,
  MoreHorizontal,
  PiggyBank,
  ReceiptText,
  Settings,
  StickyNote,
  Store,
  Users,
} from "lucide-react";
import { logout } from "@/lib/actions";
import { Modal } from "./Modal";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/anggaran", label: "Anggaran", short: "Anggaran", icon: ReceiptText },
  { href: "/pembayaran", label: "Pembayaran", short: "Bayar", icon: CreditCard },
  { href: "/tamu", label: "Daftar Tamu", short: "Tamu", icon: Users },
  { href: "/undangan", label: "Undangan", short: "Undangan", icon: MailOpen },
  { href: "/checklist", label: "Checklist", short: "Checklist", icon: CheckSquare },
  { href: "/tabungan", label: "Tabungan", short: "Tabungan", icon: PiggyBank },
  { href: "/rundown", label: "Rundown & PIC", short: "Rundown", icon: CalendarClock },
  { href: "/catatan", label: "Catatan", short: "Catatan", icon: StickyNote },
  { href: "/vendor", label: "Vendor Bali", short: "Vendor", icon: Store },
  { href: "/pengaturan", label: "Pengaturan", short: "Setelan", icon: Settings },
];

const MOBILE_PRIMARY_HREFS = new Set(["/", "/anggaran", "/pembayaran", "/catatan"]);
const MOBILE_PRIMARY = ["/", "/anggaran", "/pembayaran", "/catatan"]
  .map((href) => NAV_ITEMS.find((i) => i.href === href)!)
  .filter(Boolean);
const MOBILE_MORE = NAV_ITEMS.filter((i) => !MOBILE_PRIMARY_HREFS.has(i.href) && i.href !== "/pengaturan");

export function AppShell({ coupleName, children }: { coupleName: string; children: ReactNode }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const moreActive = MOBILE_MORE.some((i) => isActive(i.href));

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-56 flex-col border-r border-[var(--border)] bg-[var(--surface)] lg:flex">
        <div className="border-b border-[var(--border)] px-5 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-faint)]">
            Pawiwahan Bali
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold tracking-tight text-[var(--ink)]">
            {coupleName}
          </p>
        </div>
        <nav aria-label="Navigasi utama" className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--ink-faint)]">
          <span>Tersimpan di cloud</span>
          <form action={logout} suppressHydrationWarning>
            <button
              type="submit"
              title="Kunci sesi (keluar)"
              aria-label="Kunci sesi"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kunci</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 lg:hidden">
        <Link href="/" className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-faint)]">
            Pawiwahan Bali
          </p>
          <p className="truncate text-sm font-semibold leading-tight">{coupleName}</p>
        </Link>
        <Link
          href="/pengaturan"
          aria-label="Pengaturan"
          aria-current={isActive("/pengaturan") ? "page" : undefined}
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            isActive("/pengaturan")
              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--border)] text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
          }`}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </Link>
      </header>

      {/* Main content */}
      <div className="lg:pl-56">
        <main className="mx-auto w-full max-w-[1440px] px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Navigasi bawah"
        className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--border)] bg-[var(--surface)] px-1 pt-1 lg:hidden"
      >
        {MOBILE_PRIMARY.map(({ href, short, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                active ? "text-[var(--accent)]" : "text-[var(--ink-faint)]"
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
              <span>{short}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
            moreActive ? "text-[var(--accent)]" : "text-[var(--ink-faint)]"
          }`}
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          <span>Lainnya</span>
        </button>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Menu Lainnya" backdropDismiss="instant">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            {MOBILE_MORE.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-sm font-medium transition-colors last:odd:col-span-2 ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
            <Link
              href="/pengaturan"
              onClick={() => setMoreOpen(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pengaturan</span>
            </Link>
            <form action={logout}>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--danger-ink)] hover:bg-[var(--danger-bg)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kunci Sesi</span>
              </button>
            </form>
          </div>
        </div>
      </Modal>
    </div>
  );
}
