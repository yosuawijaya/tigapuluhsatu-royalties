"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Menu, X } from "lucide-react";

interface NavItem {
  href: string;
  label: string;
}

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/royalties", label: "Royalties" },
  { href: "/admin/catalog", label: "Catalog" },
  { href: "/admin/artists", label: "Artists" },
  { href: "/admin/import", label: "Import" },
  { href: "/admin/payouts", label: "Payouts" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/settings", label: "Settings" },
];

const ARTIST_NAV: NavItem[] = [
  { href: "/artist", label: "Overview" },
  { href: "/artist/royalties", label: "Royalties" },
  { href: "/artist/music", label: "Catalog" },
  { href: "/artist/payouts", label: "Payouts" },
  { href: "/artist/reports", label: "Reports" },
  { href: "/artist/profile", label: "Profile" },
];

export interface AppShellUser {
  id: number;
  name: string;
  email: string;
  role: "super_admin" | "admin" | "artist";
  artist_id: number | null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function AppShell({
  user,
  title,
  subtitle,
  hidePageHeader = false,
  children,
}: {
  user: AppShellUser;
  title: string;
  subtitle?: string;
  hidePageHeader?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const navItems = user.role === "artist" ? ARTIST_NAV : ADMIN_NAV;
  const initials = getInitials(user.name);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const isActive = (href: string) => {
    if (href === "/admin" || href === "/artist") {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-[#F7F8F7] text-[#111613]">
      <header className="sticky top-0 z-40 border-b border-[#E2E6E3] bg-[#FFFFFF]">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-7">
          <div className="flex h-full items-center gap-7">
            <Link
              href={user.role === "artist" ? "/artist" : "/admin"}
              className="flex items-center py-1.5"
            >
              <img
                src="/logo-tigapuluhsatu.png"
                alt="TIGAPULUHSATU Records"
                width={1024}
                height={640}
                fetchPriority="high"
                className="h-9 w-auto object-contain"
              />
            </Link>

            <nav aria-label="Primary navigation" className="hidden h-full items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex h-full items-center px-3 text-xs transition-colors ${
                      active
                        ? "font-semibold text-[#111613]"
                        : "text-[#525C56] hover:text-[#111613]"
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#187A32]"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden rounded-full border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-[#525C56] sm:block">
              JUN - NOV 2026
            </div>

            <div aria-hidden="true" className="hidden h-4 w-px bg-[#E2E6E3] sm:block" />

            <div className="flex items-center gap-2.5">
              <div
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#D5DCD7] bg-[#F0F2F0] font-mono text-[10px] font-semibold text-[#111613]"
              >
                {initials}
              </div>
              <span className="hidden font-mono text-[11px] font-medium uppercase tracking-wider text-[#111613] sm:inline">
                {user.name}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign Out"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-[#525C56] transition-colors hover:border-[#E2E6E3] hover:bg-[#F7F8F7] hover:text-red-600"
            >
              <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-md border border-[#E2E6E3] bg-[#FFFFFF] text-[#525C56] md:hidden"
            >
              {mobileOpen ? (
                <X aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Menu aria-hidden="true" className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[#E2E6E3] bg-[#FFFFFF] px-4 py-3 md:hidden"
          >
            <div className="grid grid-cols-2 gap-1.5">
              {navItems.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center rounded-lg border px-3 text-xs ${
                      active
                        ? "border-[#187A32]/30 bg-[#187A32]/10 font-semibold text-[#187A32]"
                        : "border-transparent text-[#525C56] hover:bg-[#F7F8F7] hover:text-[#111613]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1360px] px-4 py-6 sm:px-7">
        {!hidePageHeader && (
          <div className="mb-6 flex flex-wrap items-end justify-between gap-2 border-b border-[#E2E6E3] pb-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[#111613]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-0.5 text-xs text-[#525C56]">{subtitle}</p>
              )}
            </div>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
