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
      <div className="flex h-16 flex-1 items-stretch justify-between rounded-3xl bg-neutral-900 px-2 shadow-lg">
        {ITEMS.map((item) => {
          const active = item.href === activeHref;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors",
                active
                  ? "font-semibold text-white"
                  : "font-medium text-neutral-400 hover:text-neutral-200",
              )}
            >
              <span
                className={clsx(
                  "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                  active && "bg-white/15",
                )}
              >
                <Icon size={24} filled={active} />
              </span>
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
        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#FF00B7] to-[#FF0000] text-white shadow-lg transition-transform active:scale-95"
      >
        <PlusIcon size={30} />
      </Link>
    </nav>
  );
}
