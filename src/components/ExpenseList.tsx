"use client";

import { ExpenseCard } from "@/components/ExpenseCard";
import { formatDateShort } from "@/lib/format";
import type { Expense } from "@/types";

/**
 * Current (unsettled) expenses first, then settled ones grouped under a
 * "Settled · <date>" divider per settle-up, newest settle-up first.
 */
export function ExpenseList({ expenses }: { expenses: Expense[] }) {
  const active = expenses.filter((e) => !e.settledAt);
  const settled = expenses.filter((e) => e.settledAt);

  const byStamp = new Map<string, Expense[]>();
  for (const e of settled) {
    const key = e.settledAt as string;
    const group = byStamp.get(key);
    if (group) group.push(e);
    else byStamp.set(key, [e]);
  }
  const groups = [...byStamp.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));

  return (
    <div className="space-y-2">
      {active.length > 0 && (
        <ul className="space-y-2">
          {active.map((e) => (
            <li key={e.id}>
              <ExpenseCard expense={e} />
            </li>
          ))}
        </ul>
      )}
      {groups.map(([stamp, items]) => (
        <section key={stamp}>
          <div className="my-3 flex items-center gap-3">
            <span className="h-px flex-1 bg-neutral-200" aria-hidden />
            <span className="text-xs font-medium uppercase tracking-wide text-neutral-400">
              Settled · {formatDateShort(stamp)}
            </span>
            <span className="h-px flex-1 bg-neutral-200" aria-hidden />
          </div>
          <ul className="space-y-2">
            {items.map((e) => (
              <li key={e.id}>
                <ExpenseCard expense={e} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
