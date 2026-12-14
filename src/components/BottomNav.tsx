"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { openAddExpenseSheet } from "./AddExpenseSheet";
import { HomeIcon, PlusIcon, SettleIcon, SettingsIcon } from "./icons";
import { useEffect, useRef, useState } from "react";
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

/** The last tab index that was a real tab (not -1). */
function useLastIndex(index: number): number {
  const last = useRef(index === -1 ? 0 : index);
  if (index !== -1) last.current = index;
  return last.current;
}

export function BottomNav() {
  const pathname = usePathname();
  // The tab that was just tapped. The highlight slides to it straight away
  // instead of waiting for the next page to load.
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [pathname]);

  // Pick the longest matching href so /expenses/new wins over /expenses.
  const currentHref = ITEMS.reduce(
    (best, item) =>
      matches(item.href, pathname) && item.href.length > best.length
        ? item.href
        : best,
    "",
  );
  const shownHref = tapped ?? currentHref;
  const shownIndex = ITEMS.findIndex((item) => item.href === shownHref);
  // Stays under the last tab while fading out on pages no tab covers.
  const lastIndex = useLastIndex(shownIndex);

  if (pathname === "/onboarding" || pathname === "/households") return null;

  return (
    <nav
      aria-label="Main"
      className="bottom-nav fixed z-40 mx-auto flex max-w-xl items-center gap-2"
    >
      {/* Frosted glass: mostly see-through with a soft blur, so the page
          shows as it scrolls underneath. The light edge and inner highlight
          are what make it read as glass rather than a flat panel. */}
      <div className="glass-bar relative flex h-16 flex-1 items-stretch gap-1 rounded-3xl p-1.5">
        {/* One highlight shared by all tabs, so it can slide between them.
            Tabs are equal width: it is one tab wide and moves a whole tab
            (plus the 4px gap) at a time. */}
        <span
          aria-hidden
          data-testid="tab-highlight"
          className={clsx(
            "tab-highlight pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-[18px] bg-neutral-900/10",
            shownIndex === -1 ? "opacity-0" : "opacity-100",
          )}
          style={{
            width: `calc((100% - 0.75rem - ${(ITEMS.length - 1) * 0.25}rem) / ${ITEMS.length})`,
            transform: `translateX(calc(${lastIndex} * (100% + 0.25rem)))`,
          }}
        />
        {ITEMS.map((item) => {
          const shown = item.href === shownHref;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.href === currentHref ? "page" : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                if (item.href !== currentHref) setTapped(item.href);
              }}
              className={clsx(
                "relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[11px] transition-colors duration-200",
                shown
                  ? "font-semibold text-brand-dark"
                  : "font-medium text-neutral-700 hover:text-neutral-900",
              )}
            >
              <Icon size={24} filled={shown} />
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
