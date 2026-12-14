"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { useCurrentHouseholdId } from "@/lib/identity";
import { useDataVersion } from "@/lib/data-events";
import { BalanceSummary } from "@/components/BalanceSummary";
import { ExpenseList } from "@/components/ExpenseList";
import { ThisMonthsBills } from "@/components/ThisMonthsBills";
import type { Expense, Household } from "@/types";

export default function HomePage() {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [settledBanner, setSettledBanner] = useState<{
    count: number;
    /** True when the whole balance was settled, not just picked items. */
    everything: boolean;
  } | null>(null);
  const [householdId] = useCurrentHouseholdId();
  const dataVersion = useDataVersion();
  const [households, setHouseholds] = useState<Household[] | null>(null);

  useEffect(() => {
    api
      .get<Household[]>("/api/households")
      .then(setHouseholds)
      .catch(() => setHouseholds([]));
  }, []);

  // The household's name is the page title (set it in Settings, e.g. to the
  // address). Blank while loading so the title doesn't flash a placeholder.
  const title =
    households === null
      ? "\u00a0"
      : (households.find((h) => h.id === householdId)?.name ?? "Home");

  useEffect(() => {
    api
      .get<{ items: Expense[] }>("/api/expenses?limit=10")
      .then((r) => setExpenses(r.items))
      .catch(() => setExpenses([]));
  }, [dataVersion]);

  useEffect(() => {
    // One-time note after a settle-up redirects here: ?settled=N when the
    // whole balance was cleared, ?cleared=N when only picked items were.
    const params = new URLSearchParams(window.location.search);
    const everything = params.has("settled");
    const n = Number(params.get(everything ? "settled" : "cleared"));
    if (Number.isInteger(n) && n > 0) {
      setSettledBanner({ count: n, everything });
      window.history.replaceState(null, "", "/");
    }
  }, []);

  return (
    <main className="flex-1">
      <header className="bg-white px-4 pb-1 pt-4">
        <h1 className="truncate text-center text-xl font-semibold">{title}</h1>
      </header>

      <BalanceSummary />

      <div className="space-y-6 p-4">
        {settledBanner !== null && (
          <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {settledBanner.everything ? "🎉 All settled up — " : "✓ "}
            {settledBanner.count} expense{settledBanner.count === 1 ? "" : "s"} marked
            as paid.
          </div>
        )}

        <ThisMonthsBills />

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent</h2>
            <Link href="/expenses" className="text-sm text-brand-dark hover:underline">
              See all
            </Link>
          </div>
          {expenses === null ? (
            <p className="text-sm text-neutral-500">Loading…</p>
          ) : expenses.length === 0 ? (
            <p className="text-sm text-neutral-500">
              No expenses yet. Add one to get started.
            </p>
          ) : (
            <ExpenseList expenses={expenses} />
          )}
        </section>
      </div>
    </main>
  );
}
