"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { openAddExpenseSheet } from "./AddExpenseSheet";
import { HomeIcon, PlusIcon, SettleIcon, SettingsIcon } from "./icons";
import type { ComponentType, SVGProps } from "react";

type NavIcon = ComponentType<
  SVGProps<SVGSVGElement> & { size?: number; filled?: boolean }
>;

const ITEMS: { href: string; label: string; icon: NavIcon }[] = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/settle", label: "Settle", icon: SettleIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

function matches(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function BottomNav() {
  const pathname = usePathname();
  if (pathname === "/onboarding" || pathname === "/households") return null;

  // Pick the longest matching href so /expenses/new wins over /expenses.
  const activeHref = ITEMS.reduce(
    (best, item) =>
      matches(item.href, pathname) && item.href.length > best.length
        ? item.href
        : best,
    "",
  );

  return (
    <nav
      aria-label="Main"
      className="bottom-nav fixed z-40 mx-auto flex max-w-xl items-center gap-2"
    >
      {/* Dark glass: see-through and blurred, so the page shows faintly as it
          scrolls underneath. Kept dark enough that the labels stay readable
          over a white page. */}
      <div className="flex h-16 flex-1 items-stretch gap-1 rounded-3xl bg-neutral-900/70 p-1.5 shadow-lg ring-1 ring-inset ring-white/10 backdrop-blur-lg backdrop-saturate-150">
        {ITEMS.map((item) => {
          const active = item.href === activeHref;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              // The whole tab — icon and label — lights up when selected.
              className={clsx(
                "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[11px] transition-colors",
                active
                  ? "bg-white/15 font-semibold text-white"
                  : "font-medium text-neutral-300 hover:text-white",
              )}
            >
              <Icon size={24} filled={active} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      <Link
        href="/expenses/new"
        aria-label="Add expense"
        aria-current={pathname === "/expenses/new" ? "page" : undefined}
        aria-haspopup="dialog"
        onClick={(e) => {
          // A plain tap slides the sheet up over the current page. Opening in
          // a new tab, or tapping while already on the full page, stays a link.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          if (pathname === "/expenses/new") return;
          e.preventDefault();
          openAddExpenseSheet();
        }}
        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-brand to-brand-dark text-white shadow-lg transition-transform active:scale-95"
      >
        <PlusIcon size={30} />
      </Link>
    </nav>
  );
}
