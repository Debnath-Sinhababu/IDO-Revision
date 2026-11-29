"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { APP_NAME, NAV_ITEMS } from "@/lib/domain/constants";
import { SearchBox } from "@/components/layout/search-box";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen md:grid md:grid-cols-[15.5rem_1fr]">
      <aside className="hidden bg-sidebar text-white md:flex md:min-h-screen md:flex-col md:p-4">
        <Brand />
        <Nav onNavigate={() => undefined} />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur">
          <button className="rounded-lg border border-line px-2 py-1 text-sm md:hidden" type="button" onClick={() => setOpen(true)} aria-label="Open navigation">
            Menu
          </button>
          <SearchBox />
        </header>
        {open ? (
          <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)}>
            <div className="h-full w-72 bg-sidebar p-4 text-white" onClick={(event) => event.stopPropagation()}>
              <Brand />
              <Nav onNavigate={() => setOpen(false)} />
            </div>
          </div>
        ) : null}
        <main className="px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" className="mb-6 block">
      <span className="text-sm font-semibold">{APP_NAME}</span>
      <span className="mt-1 block text-xs text-white/70" lang="bn">
        পড়ার খাতা
      </span>
    </Link>
  );
}

function Nav({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-1" aria-label="Main">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={`block rounded-lg px-3 py-2 ${active ? "bg-white/15" : "hover:bg-white/10"}`}
            aria-current={active ? "page" : undefined}
          >
            <span className="block text-sm">{item.label}</span>
            <span className="block text-xs text-white/60" lang="bn">
              {item.bn}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
