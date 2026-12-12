"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { HomeIcon, SettleIcon, SettingsIcon } from "./icons";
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
    <nav className="bottom-nav fixed z-40 mx-auto flex max-w-xl items-stretch justify-between rounded-3xl bg-neutral-900 px-2 shadow-lg">
      {ITEMS.map((item) => {
        const active = item.href === activeHref;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition-colors",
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
    </nav>
  );
}
